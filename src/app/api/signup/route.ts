import { errorResponse, HttpError } from "@/lib/api-auth";
import { supabaseAdmin } from "@/lib/supabase/admin";

const recent = new Map<string, number[]>();

/** Very small per-IP limit so the endpoint can't be used to mass-create accounts */
function limit(ip: string) {
  const now = Date.now();
  const hits = (recent.get(ip) ?? []).filter((t) => now - t < 60 * 60_000);
  if (hits.length >= 5) throw new HttpError(429, "Too many sign-ups from this network. Try again later.");
  hits.push(now);
  recent.set(ip, hits);
}

/**
 * Creates an account that can sign in right away. The built-in Supabase mailer only reaches the
 * project's own team, so confirmation emails would never arrive for other people.
 */
export async function POST(req: Request) {
  try {
    const { email, password, name } = (await req.json()) as { email?: string; password?: string; name?: string };
    const e = (email ?? "").trim().toLowerCase();
    const n = (name ?? "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new HttpError(400, "Enter a valid email address");
    if (!password || password.length < 6) throw new HttpError(400, "Password must be at least 6 characters");
    if (n.length < 2 || n.length > 60) throw new HttpError(400, "Enter your name (2 to 60 characters)");
    limit(req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown");
    const { error } = await supabaseAdmin().auth.admin.createUser({
      email: e,
      password,
      email_confirm: true,
      user_metadata: { display_name: n },
    });
    if (error) {
      if (/already|registered|exists/i.test(error.message)) {
        throw new HttpError(409, "An account with this email already exists. Sign in or reset your password.");
      }
      throw new HttpError(400, error.message);
    }
    return Response.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
