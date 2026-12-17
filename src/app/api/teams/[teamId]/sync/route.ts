import { after } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { errorResponse, HttpError, requireMember } from "@/lib/api-auth";
import { assertBudget, QuotaError } from "@/lib/quota";
import {
  isAutoSyncDue,
  loadLink,
  MANUAL_SYNC_MIN_MINUTES,
  minutesSince,
  startExport,
} from "@/lib/sync";

export const maxDuration = 120;

/**
 * mode=auto: sayfası açık olan bir üye, bekleyen değişiklik varsa ve son çekimden
 *   yeterli süre geçtiyse çekimi tetikler (webhook'tan gelen değişiklikler kaybolmasın diye).
 * mode=manual: "Şimdi güncelle" butonu.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/teams/[teamId]/sync">) {
  try {
    const { teamId } = await ctx.params;
    await requireMember(req, teamId, true);
    const { mode, elementId } = (await req.json().catch(() => ({}))) as { mode?: string; elementId?: string };
    const link = await loadLink(teamId);
    if (!link) throw new HttpError(400, "Connect Onshape first");

    if (mode === "manual") {
      const element = elementId || link.element_id;
      const { data: row } = await supabaseAdmin()
        .from("onshape_links").select("assemblies").eq("team_id", teamId).single();
      const known = ((row?.assemblies ?? []) as { id: string }[]).some((a) => a.id === element);
      if (element !== link.element_id && !known) throw new HttpError(400, "Unknown assembly");
      // Aynı assembly'yi kısa sürede tekrar çekmeyi engelle
      const { data: last } = await supabaseAdmin()
        .from("snapshots").select("created_at, element_id")
        .eq("team_id", teamId).neq("status", "failed")
        .order("created_at", { ascending: false }).limit(20);
      const lastForEl = (last ?? []).find((s) => (s.element_id ?? link.element_id) === element);
      const since = minutesSince(lastForEl?.created_at ?? null);
      if (since < MANUAL_SYNC_MIN_MINUTES) {
        const wait = Math.ceil(MANUAL_SYNC_MIN_MINUTES - since);
        throw new HttpError(429, `Updated just now. Try again in ${wait} min.`);
      }
      try {
        await assertBudget(teamId, "manual");
      } catch (e) {
        if (e instanceof QuotaError) throw new HttpError(429, e.message);
        throw e;
      }
      // Onshape'in dışa aktarım isteği 30 sn'yi bulabiliyor; yanıtı bekletmeden arka planda başlat
      after(() => startExport(teamId, "manual", "Manual update", element).catch((e) => console.error(e)));
      return Response.json({ started: true });
    }
    if (!isAutoSyncDue(link)) return Response.json({ started: false });
    after(() => startExport(teamId, "change").catch((e) => console.error(e)));
    return Response.json({ started: true });
  } catch (e) {
    return errorResponse(e);
  }
}
