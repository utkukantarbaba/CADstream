import { ensureSchema } from "@/lib/migrate";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { EXPORT_COST, MANUAL_PER_DAY, type Usage, type UsageRow, usageOf } from "@/lib/quota-core";

export * from "@/lib/quota-core";

export async function loadUsage(teamId: string): Promise<Usage> {
  await ensureSchema().catch(() => false);
  const { data } = await supabaseAdmin()
    .from("onshape_links").select("*").eq("team_id", teamId).maybeSingle();
  return usageOf((data ?? {}) as UsageRow);
}

export class QuotaError extends Error {}

/** Throws QuotaError when this kind of Onshape work would go over the plan */
export async function assertBudget(teamId: string, kind: "auto" | "manual" | "small", cost = EXPORT_COST) {
  const u = await loadUsage(teamId);
  if (u.used + cost > u.budget) {
    throw new QuotaError(
      `This project used its Onshape API budget for the year (${u.used}/${u.budget}). Updates start again on ${u.windowEnd}. You can still upload a model file by hand.`,
    );
  }
  if (kind === "auto" && u.used + cost > u.paced) {
    throw new QuotaError("Automatic updates are paused to keep the yearly Onshape budget from running out. Update now still works.");
  }
  if (kind === "manual") {
    const since = new Date(Date.now() - 86_400_000).toISOString();
    const { count } = await supabaseAdmin()
      .from("snapshots").select("id", { count: "exact", head: true })
      .eq("team_id", teamId).eq("trigger", "manual").neq("label", "Uploaded file").gt("created_at", since);
    if ((count ?? 0) >= MANUAL_PER_DAY) {
      throw new QuotaError(`Update now can be used ${MANUAL_PER_DAY} times a day per project, to protect the yearly Onshape budget. Try again tomorrow.`);
    }
  }
  return u;
}
