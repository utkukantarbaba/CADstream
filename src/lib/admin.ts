import type { User } from "@supabase/supabase-js";
import { HttpError } from "@/lib/api-auth";
import { supabaseAdmin } from "@/lib/supabase/admin";

const DEMO_SLUG = process.env.DEMO_TEAM_SLUG ?? "6838-x-sharc";

/**
 * The site admin: anyone listed in ADMIN_EMAILS (comma separated), otherwise the account
 * that created the demo project (the site owner).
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
  const { data: demo } = await db.from("teams").select("created_by").eq("slug", DEMO_SLUG).maybeSingle();
  if (demo?.created_by === user.id) return user;
  throw new HttpError(403, "Admins only");
}
