import { errorResponse, HttpError } from "@/lib/api-auth";
import { findTeamInvite } from "@/lib/site-team";
import { supabaseAdmin } from "@/lib/supabase/admin";

const recent = new Map<string, number[]>();

/** Very small per-IP limit so the endpoint can't be used to mass-create accounts */
function limit(ip: string) {
  const now = Date.now();
  const hits = (recent.get(ip) ?? []).filter((t) => now - t < 60 * 60_000);
  if (hits.length >= 20) throw new HttpError(429, "Too many sign-ups from this network. Try again later.");
  hits.push(now);
  recent.set(ip, hits);
}

/**
 * Creates an account that can sign in right away, only for people with the team's invite code. The built-in Supabase mailer only reaches the
 * project's own team, so confirmation emails would never arrive for other people.
 */
export async function POST(req: Request) {
  try {
    const { email, password, name, code } = (await req.json()) as { email?: string; password?: string; name?: string; code?: string };
    const e = (email ?? "").trim().toLowerCase();
    const n = (name ?? "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new HttpError(400, "Enter a valid email address");
    if (!password || password.length < 6) throw new HttpError(400, "Password must be at least 6 characters");
    if (n.length < 2 || n.length > 60) throw new HttpError(400, "Enter your name (2 to 60 characters)");
    limit(req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown");
    const invite = await findTeamInvite(String(code ?? ""));
    if (!invite) throw new HttpError(403, "That invite code did not work. Ask your team for the current code.");
    const { data, error } = await supabaseAdmin().auth.admin.createUser({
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
    // If this fails the account still exists, and the site asks for the code again after signing in
    const { table, ...target } = invite;
    const joined = await supabaseAdmin().from(table).insert({ ...target, user_id: data.user.id, role: "member", display_name: n });
    if (joined.error) console.error("signup join", joined.error);
    return Response.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
