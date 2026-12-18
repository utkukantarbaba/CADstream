import { errorResponse, HttpError, requireUser } from "@/lib/api-auth";
import { LOGO_BUCKET, removeLogos, uploadLogo } from "@/lib/logo-store";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** Only the community's owner and admins can change its photo */
async function requireCommunityAdmin(req: Request, communityId: string) {
  const user = await requireUser(req);
  const { data } = await supabaseAdmin()
    .from("community_members")
    .select("role")
    .eq("community_id", communityId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!data) throw new HttpError(403, "You are not a member of this community");
  if (data.role !== "owner" && data.role !== "admin") throw new HttpError(403, "Only community admins can change the photo");
  return user;
}

// Stored next to project logos, in a folder of its own so the two never collide
const folderOf = (id: string) => `community-${id}`;

/** Admin uploads the community photo (a small square image the browser already resized to WebP or PNG) */
export async function POST(req: Request, ctx: RouteContext<"/api/communities/[communityId]/logo">) {
  try {
    const { communityId } = await ctx.params;
    await requireCommunityAdmin(req, communityId);
    const { image } = (await req.json()) as { image?: string };
    const { path, url } = await uploadLogo(folderOf(communityId), image);
    const db = supabaseAdmin();
    const { error } = await db.from("communities").update({ logo_url: url }).eq("id", communityId);
    if (error) {
      await db.storage.from(LOGO_BUCKET).remove([path]);
      throw new HttpError(500, error.message);
    }
    await removeLogos(folderOf(communityId), path);
    return Response.json({ logo_url: url });
  } catch (e) {
    return errorResponse(e);
  }
}

/** Admin removes the photo */
export async function DELETE(req: Request, ctx: RouteContext<"/api/communities/[communityId]/logo">) {
  try {
    const { communityId } = await ctx.params;
    await requireCommunityAdmin(req, communityId);
    const { error } = await supabaseAdmin().from("communities").update({ logo_url: null }).eq("id", communityId);
    if (error) throw new HttpError(500, error.message);
    await removeLogos(folderOf(communityId)).catch(() => {});
    return Response.json({ logo_url: null });
  } catch (e) {
    return errorResponse(e);
  }
}
