import { errorResponse, HttpError, requireMember } from "@/lib/api-auth";
import { ensureSchema } from "@/lib/migrate";
import { assertBudget, QuotaError } from "@/lib/quota";
import { callCounter, fetchKinematics, loadKeys, loadLink } from "@/lib/sync";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { JointSetting, JointSettings } from "@/lib/joint-pose";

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

function cleanRange(r: unknown, max: number): [number, number] | undefined {
  if (!Array.isArray(r) || r.length !== 2) return undefined;
  const [a, b] = r.map(Number);
  if (!Number.isFinite(a) || !Number.isFinite(b)) throw new HttpError(400, "Invalid limit");
  const lo = Math.max(-max, Math.min(a, b, 0));
  const hi = Math.min(max, Math.max(a, b, 0));
  return [Math.round(lo * 1e5) / 1e5, Math.round(hi * 1e5) / 1e5];
}

/**
 * Saves the owner's name and limits for one joint (no Onshape calls). Everyone on the project
 * then sees the joint under that name and can only move it inside the limits.
 * Body: { id, setting } where setting is { label?, a?: [lo, hi] radians, d?: [lo, hi] metres } or null to reset.
 */
export async function PATCH(req: Request, ctx: RouteContext<"/api/teams/[teamId]/joints">) {
  const { teamId } = await ctx.params;
  try {
    await requireMember(req, teamId, true);
    await ensureSchema().catch(() => false);
    const { id, setting } = (await req.json().catch(() => ({}))) as { id?: unknown; setting?: JointSetting | null };
    if (typeof id !== "string" || !id || id.length > 80) throw new HttpError(400, "Unknown joint");
    const db = supabaseAdmin();
    const { data: team, error } = await db.from("teams").select("joint_settings").eq("id", teamId).maybeSingle();
    if (error) throw new HttpError(503, "The database is being updated. Try again in a moment.");
    const all: JointSettings = { ...((team?.joint_settings as JointSettings | null) ?? {}) };
    if (!setting) delete all[id];
    else {
      const label = typeof setting.label === "string" ? setting.label.trim().slice(0, 60) : "";
      const a = cleanRange(setting.a, 2 * Math.PI);
      const d = cleanRange(setting.d, 5);
      const next: JointSetting = { ...(label ? { label } : {}), ...(a ? { a } : {}), ...(d ? { d } : {}) };
      if (Object.keys(next).length === 0) delete all[id];
      else all[id] = next;
    }
    if (Object.keys(all).length > 400) throw new HttpError(400, "Too many joint settings");
    const { error: upErr } = await db.from("teams").update({ joint_settings: all }).eq("id", teamId);
    if (upErr) throw new HttpError(500, "Could not save the joint");
    return Response.json({ joint_settings: all });
  } catch (e) {
    return errorResponse(e);
  }
}
