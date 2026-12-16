import { errorResponse, HttpError, requireMember } from "@/lib/api-auth";
import {
  isAutoSyncDue,
  loadLink,
  MANUAL_SYNC_MIN_MINUTES,
  minutesSince,
  startExport,
} from "@/lib/sync";

export const maxDuration = 30;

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
      const r = await startExport(teamId, "manual", "Elle güncelleme");
      return Response.json({ started: !!r });
    }
    if (!isAutoSyncDue(link)) return Response.json({ started: false });
    const r = await startExport(teamId, "change");
    return Response.json({ started: !!r });
  } catch (e) {
    return errorResponse(e);
  }
}
