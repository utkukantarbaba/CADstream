import { errorResponse, HttpError, requireMember } from "@/lib/api-auth";
import { ensureSchema } from "@/lib/migrate";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { adoptOrphanTranslation, completeTranslation } from "@/lib/sync";

export const maxDuration = 120;

/** Webhook gelmezse diye yedek kontrol: bekleyen çekimin durumunu Onshape'e sorar. */
export async function POST(req: Request, ctx: RouteContext<"/api/snapshots/[id]/check">) {
  try {
    const { id } = await ctx.params;
    await ensureSchema().catch(() => false);
    const { data: snap } = await supabaseAdmin()
      .from("snapshots")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (!snap) throw new HttpError(404, "Not found");
    await requireMember(req, snap.team_id, true);
    if (snap.status !== "pending") return Response.json({ status: snap.status });
    // Every check costs API calls: wait for the webhook first, then ask at most every 2 minutes, 4 times in all
    const checkedAgo = snap.checked_at ? Date.now() - Date.parse(snap.checked_at) : Infinity;
    if (Date.now() - new Date(snap.created_at).getTime() < 90_000 || checkedAgo < 110_000 || (snap.check_count ?? 0) >= 4) {
      return Response.json({ status: "pending" });
    }
    await supabaseAdmin().from("snapshots")
      .update({ check_count: (snap.check_count ?? 0) + 1, checked_at: new Date().toISOString() }).eq("id", id);
    // Çeviri kimliği kaydedilememişse Onshape'teki son çeviriyi bul (1 çağrı)
    const tid = snap.translation_id ?? (await adoptOrphanTranslation(snap.team_id, id));
    if (!tid) return Response.json({ status: "pending" });
    const status = await completeTranslation(tid);
    return Response.json({ status });
  } catch (e) {
    return errorResponse(e);
  }
}
