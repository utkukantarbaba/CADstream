import { supabaseAdmin } from "@/lib/supabase/admin";

const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse/i;

/**
 * Counts a page view for the admin page. Stores the path, a random visitor id kept in the
 * browser, the signed-in user (if any) and the country Vercel reports. No IP address is stored.
 */
export async function POST(req: Request) {
  try {
    if (BOT.test(req.headers.get("user-agent") ?? "")) return new Response(null, { status: 204 });
    const body = (await req.json().catch(() => ({}))) as { path?: string; visitor?: string; referrer?: string };
    const path = String(body.path ?? "").slice(0, 200);
    const visitor = String(body.visitor ?? "");
    if (!path.startsWith("/") || !/^[a-z0-9-]{8,40}$/i.test(visitor)) return new Response(null, { status: 204 });
    const db = supabaseAdmin();
    let userId: string | null = null;
    const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    if (token) userId = (await db.auth.getUser(token)).data.user?.id ?? null;
    let referrer: string | null = null;
    try {
      const host = body.referrer ? new URL(body.referrer).hostname : null;
      referrer = host && host !== new URL(req.url).hostname ? host.slice(0, 100) : null;
    } catch {}
    await db.from("page_views").insert({
      path,
      visitor,
      user_id: userId,
      country: req.headers.get("x-vercel-ip-country")?.slice(0, 2) ?? null,
      referrer,
    });
  } catch (e) {
    console.warn("track", e);
  }
  return new Response(null, { status: 204 });
}
