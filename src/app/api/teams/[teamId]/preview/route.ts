import { errorResponse, HttpError, requireMember } from "@/lib/api-auth";
import { LOGO_BUCKET, removeLogos, uploadLogo } from "@/lib/logo-store";
import { supabaseAdmin } from "@/lib/supabase/admin";

// Stored in the public logos bucket, in a folder per project. The folder name carries the picture
// style version: pictures from an older style (v1 had no edge lines) are replaced on the next visit.
const PREVIEW_STYLE = "preview-v2-";
const folderOf = (teamId: string) => `${PREVIEW_STYLE}${teamId}`;

/**
 * A member's browser sends a small picture of the latest model after it loads, for the project cards.
 * Only once per model version, and it never calls Onshape.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/teams/[teamId]/preview">) {
  try {
    const { teamId } = await ctx.params;
    await requireMember(req, teamId);
    const { image, snapshot } = (await req.json()) as { image?: string; snapshot?: string };
    if (!snapshot || !/^[0-9a-f-]{36}$/i.test(snapshot)) throw new HttpError(400, "Missing model version");
    const db = supabaseAdmin();
    const [{ data: snap }, { data: team }] = await Promise.all([
      db.from("snapshots").select("id").eq("id", snapshot).eq("team_id", teamId).eq("status", "ready").maybeSingle(),
      db.from("teams").select("preview_snapshot, preview_url").eq("id", teamId).maybeSingle(),
    ]);
    if (!snap) throw new HttpError(404, "Model version not found");
    if (team?.preview_snapshot === snapshot && team.preview_url?.includes(PREVIEW_STYLE)) return Response.json({ skipped: true });
    const { path, url } = await uploadLogo(folderOf(teamId), image);
    const { error } = await db.from("teams").update({ preview_url: url, preview_snapshot: snapshot }).eq("id", teamId);
    if (error) {
      await db.storage.from(LOGO_BUCKET).remove([path]);
      throw new HttpError(500, error.message);
    }
    await removeLogos(folderOf(teamId), path).catch(() => {});
    await removeLogos(`preview-${teamId}`).catch(() => {}); // pictures in the old style
    return Response.json({ preview_url: url, preview_snapshot: snapshot });
  } catch (e) {
    return errorResponse(e);
  }
}
