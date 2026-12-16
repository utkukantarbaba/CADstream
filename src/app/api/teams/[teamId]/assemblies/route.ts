import { errorResponse, HttpError, requireMember } from "@/lib/api-auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { callCounter, listAssemblies, loadKeys, loadLink } from "@/lib/sync";

/** Refreshes the list of assemblies in the linked Onshape document (1 API call). */
export async function POST(req: Request, ctx: RouteContext<"/api/teams/[teamId]/assemblies">) {
  try {
    const { teamId } = await ctx.params;
    await requireMember(req, teamId);
    const link = await loadLink(teamId);
    if (!link) throw new HttpError(400, "Connect Onshape first");
    const keys = await loadKeys(teamId);
    const counter = callCounter(teamId);
    try {
      const assemblies = await listAssemblies(keys, link.document_id, link.workspace_id, counter.onCall);
      await supabaseAdmin().from("onshape_links").update({ assemblies }).eq("team_id", teamId);
      return Response.json({ assemblies });
    } finally {
      await counter.flush();
    }
  } catch (e) {
    return errorResponse(e);
  }
}
