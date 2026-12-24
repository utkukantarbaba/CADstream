import { timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { isSiteUser } from "@/lib/site-team";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { completeTranslation, isAutoSyncDue, loadLink, startExport } from "@/lib/sync";

export const maxDuration = 120;

type WebhookPayload = {
  event?: string;
  documentId?: string;
  workspaceId?: string;
  versionId?: string;
  translationId?: string;
};

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Onshape'ten gelen bildirimler. Onshape hızlı 200 bekler; ağır iş `after` ile yapılır. */
export async function POST(req: Request) {
  const url = new URL(req.url);
  const teamId = url.searchParams.get("team") ?? "";
  const key = url.searchParams.get("key") ?? "";
  const db = supabaseAdmin();
  const { data: cred } = await db
    .from("onshape_credentials")
    .select("webhook_secret")
    .eq("team_id", teamId)
    .maybeSingle();
  if (!cred || !safeEqual(cred.webhook_secret, key)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const payload = (await req.json().catch(() => ({}))) as WebhookPayload;
  const event = payload.event ?? "";
  // Projects from when the site was open to everyone: stay connected, but no longer export
  // (that would spend their owner's Onshape calls on models nobody can open)
  if (event.startsWith("onshape.model.lifecycle")) {
    const { data: team } = await db.from("teams").select("created_by").eq("id", teamId).maybeSingle();
    if (!team || !(await isSiteUser(team.created_by))) return Response.json({ ok: true });
  }

  switch (event) {
    case "webhook.register":
    case "webhook.ping":
    case "webhook.unregister":
      break;

    case "onshape.model.lifecycle.changed": {
      const link = await loadLink(teamId);
      if (!link || (payload.workspaceId && payload.workspaceId !== link.workspace_id)) break;
      await db
        .from("onshape_links")
        .update({ has_pending_changes: true, last_change_at: new Date().toISOString() })
        .eq("team_id", teamId);
      const fresh = { ...link, has_pending_changes: true };
      if (isAutoSyncDue(fresh)) {
        after(() => startExport(teamId, "change").catch((e) => console.error(e)));
      }
      break;
    }

    case "onshape.model.lifecycle.createversion":
      after(() =>
        startExport(teamId, "version", "Onshape version").catch((e) => console.error(e)),
      );
      break;

    case "onshape.model.translation.complete":
      if (payload.translationId) {
        const tid = payload.translationId;
        after(() => completeTranslation(tid, teamId).catch((e) => console.error(e)));
      }
      break;
  }
  return Response.json({ ok: true });
}
