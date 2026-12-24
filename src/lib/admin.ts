import type { User } from "@supabase/supabase-js";
import { HttpError } from "@/lib/api-auth";
import { SITE_TEAM_SLUG } from "@/lib/site";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * The site admin: anyone listed in ADMIN_EMAILS (comma separated), otherwise the account
 * that created the team's main project (the site owner).
 */
export async function requireAdmin(req: Request): Promise<User> {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) throw new HttpError(401, "You need to sign in");
  const db = supabaseAdmin();
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, "Session is invalid");
  const user = data.user;
  const listed = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (listed.length) {
    if (user.email && listed.includes(user.email.toLowerCase())) return user;
    throw new HttpError(403, "Admins only");
  }
  const { data: main } = await db.from("teams").select("created_by").eq("slug", SITE_TEAM_SLUG).maybeSingle();
  if (main?.created_by === user.id) return user;
  throw new HttpError(403, "Admins only");
}
