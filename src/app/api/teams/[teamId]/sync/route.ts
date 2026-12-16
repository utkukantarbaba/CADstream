import { after } from "next/server";
import { errorResponse, HttpError, requireMember } from "@/lib/api-auth";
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
    await requireMember(req, teamId);
    const { mode } = (await req.json().catch(() => ({}))) as { mode?: string };
    const link = await loadLink(teamId);
    if (!link) throw new HttpError(400, "Önce Onshape bağlantısı kurulmalı");

    if (mode === "manual") {
      const since = minutesSince(link.last_export_at);
      if (since < MANUAL_SYNC_MIN_MINUTES) {
        const wait = Math.ceil(MANUAL_SYNC_MIN_MINUTES - since);
        throw new HttpError(429, `Az önce güncellendi. ${wait} dk sonra tekrar dene.`);
      }
      // Onshape'in dışa aktarım isteği 30 sn'yi bulabiliyor; yanıtı bekletmeden arka planda başlat
      after(() => startExport(teamId, "manual", "Elle güncelleme").catch((e) => console.error(e)));
      return Response.json({ started: true });
    }
    if (!isAutoSyncDue(link)) return Response.json({ started: false });
    after(() => startExport(teamId, "change").catch((e) => console.error(e)));
    return Response.json({ started: true });
  } catch (e) {
    return errorResponse(e);
  }
}
