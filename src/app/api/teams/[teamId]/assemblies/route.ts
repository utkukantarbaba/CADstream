import { errorResponse, HttpError, requireMember } from "@/lib/api-auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { assertBudget, QuotaError } from "@/lib/quota";
import { callCounter, listAssemblies, loadKeys, loadLink } from "@/lib/sync";

/** Refreshes the list of assemblies in the linked Onshape document (1 API call). */
export async function POST(req: Request, ctx: RouteContext<"/api/teams/[teamId]/assemblies">) {
  try {
    const { teamId } = await ctx.params;
    await requireMember(req, teamId, true);
    const link = await loadLink(teamId);
    if (!link) throw new HttpError(400, "Connect Onshape first");
    const { data: row } = await supabaseAdmin().from("onshape_links").select("*").eq("team_id", teamId).single();
    if (row?.assemblies_at && Date.now() - Date.parse(row.assemblies_at) < 10 * 60_000) {
      return Response.json({ assemblies: row.assemblies ?? [] });
    }
    try {
      await assertBudget(teamId, "small", 1);
    } catch (e) {
      if (e instanceof QuotaError) throw new HttpError(429, e.message);
      throw e;
    }
    const keys = await loadKeys(teamId);
    const counter = callCounter(teamId);
    try {
      const assemblies = await listAssemblies(keys, link.document_id, link.workspace_id, counter.onCall);
      await supabaseAdmin().from("onshape_links").update({ assemblies, assemblies_at: new Date().toISOString() }).eq("team_id", teamId);
      return Response.json({ assemblies });
    } finally {
      await counter.flush();
    }
  } catch (e) {
    return errorResponse(e);
  }
}
