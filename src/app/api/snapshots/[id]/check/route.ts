import { errorResponse, HttpError, requireMember } from "@/lib/api-auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { completeTranslation } from "@/lib/sync";

export const maxDuration = 120;

/** Webhook gelmezse diye yedek kontrol: bekleyen çekimin durumunu Onshape'e sorar. */
export async function POST(req: Request, ctx: RouteContext<"/api/snapshots/[id]/check">) {
  try {
    const { id } = await ctx.params;
    const { data: snap } = await supabaseAdmin()
      .from("snapshots")
      .select("team_id, status, translation_id, created_at")
      .eq("id", id)
      .maybeSingle();
    if (!snap) throw new HttpError(404, "Bulunamadı");
    await requireMember(req, snap.team_id);
    if (snap.status !== "pending" || !snap.translation_id) {
      return Response.json({ status: snap.status });
    }
    if (Date.now() - new Date(snap.created_at).getTime() < 45_000) {
      return Response.json({ status: "pending" });
    }
    const status = await completeTranslation(snap.translation_id);
    return Response.json({ status });
  } catch (e) {
    return errorResponse(e);
  }
}
