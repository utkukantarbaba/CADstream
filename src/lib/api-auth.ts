import { isSiteUser } from "@/lib/site-team";
import { supabaseAdmin } from "@/lib/supabase/admin";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function requireSiteUser(userId: string) {
  if (!(await isSiteUser(userId))) throw new HttpError(403, "This site is only for team members");
}

/** The signed-in team member from the Authorization: Bearer header */
export async function requireUser(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) throw new HttpError(401, "You need to sign in");
  const { data, error } = await supabaseAdmin().auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, "Session is invalid");
  await requireSiteUser(data.user.id);
  return data.user;
}

/** Authorization: Bearer <supabase access token> başlığından kullanıcıyı ve takım rolünü bulur. */
export async function requireMember(req: Request, teamId: string, ownerOnly = false, allowViewer = false) {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) throw new HttpError(401, "You need to sign in");
  const db = supabaseAdmin();
  const { data: userData, error } = await db.auth.getUser(token);
  if (error || !userData.user) throw new HttpError(401, "Session is invalid");
  await requireSiteUser(userData.user.id);
  const { data: member } = await db
    .from("team_members")
    .select("role")
    .eq("team_id", teamId)
    .eq("user_id", userData.user.id)
    .maybeSingle();
  if (!member) throw new HttpError(403, "You are not a member of this project");
  if (ownerOnly && member.role !== "owner") {
    throw new HttpError(403, "Only the project owner can do this");
  }
  // View-only members can look but not trigger anything (most actions spend Onshape API calls)
  if (member.role === "viewer" && !allowViewer) throw new HttpError(403, "You have view-only access to this project");
  return { user: userData.user, role: member.role as "owner" | "member" | "viewer" };
}

export function errorResponse(e: unknown) {
  const status = e instanceof HttpError ? e.status : 500;
  const message = e instanceof Error ? e.message : "Bilinmeyen hata";
  if (status === 500) console.error(e);
  return Response.json({ error: message }, { status });
}
