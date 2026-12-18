import { connection } from "next/server";
import { errorResponse, HttpError, requireMember } from "@/lib/api-auth";
import { modelUrl } from "@/lib/model-store";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** A time-limited download link for one snapshot's model file, for members of the project */
export async function GET(req: Request, ctx: RouteContext<"/api/teams/[teamId]/model">) {
  await connection();
  try {
    const { teamId } = await ctx.params;
    await requireMember(req, teamId, false, true); // view-only members may look at the model
    const snap = new URL(req.url).searchParams.get("snap") ?? "";
    const { data } = await supabaseAdmin().from("snapshots").select("storage_path").eq("id", snap).eq("team_id", teamId).maybeSingle();
    if (!data?.storage_path) throw new HttpError(404, "This model file is no longer stored");
    return Response.json({ url: await modelUrl(data.storage_path, 6 * 60 * 60) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    return errorResponse(e);
  }
}
