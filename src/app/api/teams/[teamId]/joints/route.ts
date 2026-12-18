import { errorResponse, HttpError, requireMember } from "@/lib/api-auth";
import { ensureSchema } from "@/lib/migrate";
import { assertBudget, QuotaError } from "@/lib/quota";
import { callCounter, fetchKinematics, loadKeys, loadLink } from "@/lib/sync";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const maxDuration = 60;

/**
 * Reads the moving joints for a model that was saved before joints were read with each update
 * (1 Onshape call, owner only). Newer updates bring their joints along, so this is needed once.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/teams/[teamId]/joints">) {
  const { teamId } = await ctx.params;
  const counter = callCounter(teamId);
  try {
    await requireMember(req, teamId, true);
    await ensureSchema().catch(() => false);
    const { snap } = (await req.json().catch(() => ({}))) as { snap?: string };
    const db = supabaseAdmin();
    const { data: row } = await db
      .from("snapshots").select("id, element_id, kinematics, label").eq("id", snap ?? "").eq("team_id", teamId).maybeSingle();
    if (!row) throw new HttpError(404, "Model not found");
    if (row.kinematics) return Response.json({ kinematics: row.kinematics });
    if (row.label === "Uploaded file") throw new HttpError(400, "Joints come from Onshape; uploaded files don't have them");
    const link = await loadLink(teamId);
    if (!link) throw new HttpError(400, "Connect Onshape first");
    try {
      await assertBudget(teamId, "small", 1);
    } catch (e) {
      if (e instanceof QuotaError) throw new HttpError(429, e.message);
      throw e;
    }
    const keys = await loadKeys(teamId);
    const kin = (await fetchKinematics(keys, link.document_id, link.workspace_id, row.element_id ?? link.element_id, counter.onCall))
      ?? { v: 1, instances: [], joints: [] };
    await db.from("snapshots").update({ kinematics: kin }).eq("id", row.id);
    return Response.json({ kinematics: kin });
  } catch (e) {
    return errorResponse(e);
  } finally {
    await counter.flush().catch(() => {});
  }
}
