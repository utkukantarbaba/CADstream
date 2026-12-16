import { after } from "next/server";
import { errorResponse, HttpError, requireMember } from "@/lib/api-auth";
import { encrypt } from "@/lib/crypto";
import { onshapeFetch, onshapeJson, type OnshapeKeys } from "@/lib/onshape/client";
import { parseOnshapeUrl } from "@/lib/onshape/url";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { callCounter, loadKeys, startExport } from "@/lib/sync";

export const maxDuration = 60;

const WEBHOOK_EVENTS = [
  "onshape.model.lifecycle.changed",
  "onshape.model.lifecycle.createversion",
  "onshape.model.translation.complete",
];

function appUrl(req: Request) {
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const base = process.env.APP_URL || (vercel ? `https://${vercel}` : new URL(req.url).origin);
  return base.replace(/\/$/, "");
}

async function unregisterWebhook(keys: OnshapeKeys, webhookId: string | null) {
  if (!webhookId) return;
  await onshapeFetch(keys, "DELETE", `/webhooks/${webhookId}`).catch((e) =>
    console.warn("Webhook silinemedi", e),
  );
}

/** Takımı bir Onshape assembly'sine bağlar (sadece takım sahibi). */
export async function POST(req: Request, ctx: RouteContext<"/api/teams/[teamId]/onshape">) {
  try {
    const { teamId } = await ctx.params;
    await requireMember(req, teamId, true);
    const body = (await req.json()) as { url?: string; accessKey?: string; secretKey?: string };
    const target = parseOnshapeUrl(body.url ?? "");
    if (!target) {
      throw new HttpError(
        400,
        "Onshape adresi tanınmadı. Assembly sekmesi açıkken adres çubuğundaki bağlantıyı yapıştır (…/documents/…/w/…/e/…).",
      );
    }
    const db = supabaseAdmin();
    const { data: oldLink } = await db
      .from("onshape_links")
      .select("webhook_id")
      .eq("team_id", teamId)
      .maybeSingle();

    // Yeni anahtar verilmediyse kayıtlı olanı kullan
    let keys: OnshapeKeys;
    if (body.accessKey && body.secretKey) {
      keys = { accessKey: body.accessKey.trim(), secretKey: body.secretKey.trim() };
    } else {
      keys = await loadKeys(teamId).catch(() => {
        throw new HttpError(400, "Onshape API anahtarlarını gir");
      });
    }
    const counter = callCounter(teamId);

    // 1) Doküman ve sekmeyi doğrula (2 çağrı)
    let docName: string | undefined;
    try {
      const doc = await onshapeJson<{ name: string }>(keys, "GET", `/documents/${target.documentId}`, {
        onCall: counter.onCall,
      });
      docName = doc.name;
      const elements = await onshapeJson<{ id: string; elementType: string; name: string }[]>(
        keys,
        "GET",
        `/documents/d/${target.documentId}/w/${target.workspaceId}/elements?elementId=${target.elementId}`,
        { onCall: counter.onCall },
      );
      const el = elements.find((e) => e.id === target.elementId);
      if (!el) throw new HttpError(400, "Bu sekme dokümanda bulunamadı");
      if (el.elementType !== "ASSEMBLY") {
        throw new HttpError(400, `Seçilen sekme bir assembly değil (${el.elementType}). Assembly sekmesini aç.`);
      }
      docName = `${doc.name} / ${el.name}`;
    } catch (e) {
      if (e instanceof HttpError) throw e;
      const status = (e as { status?: number }).status;
      if (status === 401 || status === 403) {
        throw new HttpError(400, "Onshape anahtarları kabul edilmedi ya da dokümana erişim yok");
      }
      throw e;
    }

    // 2) Bilgileri kaydet
    const credUpdate: Record<string, string> = { team_id: teamId };
    if (body.accessKey && body.secretKey) {
      credUpdate.access_key_enc = encrypt(keys.accessKey);
      credUpdate.secret_key_enc = encrypt(keys.secretKey);
      const { error } = await db.from("onshape_credentials").upsert(credUpdate);
      if (error) throw error;
    }
    const { data: cred } = await db
      .from("onshape_credentials")
      .select("webhook_secret")
      .eq("team_id", teamId)
      .single();

    const { error: linkErr } = await db.from("onshape_links").upsert({
      team_id: teamId,
      document_url: body.url!.trim(),
      document_id: target.documentId,
      workspace_id: target.workspaceId,
      element_id: target.elementId,
      document_name: docName,
      webhook_id: null,
      status: "connected",
      last_error: null,
      export_lock_until: null,
      updated_at: new Date().toISOString(),
    });
    if (linkErr) throw linkErr;

    // 3) Webhook kaydı (Onshape'in siteye ulaşabilmesi için herkese açık HTTPS gerekir)
    await unregisterWebhook(keys, oldLink?.webhook_id ?? null);
    const base = appUrl(req);
    let webhookWarning: string | null = null;
    if (!base.startsWith("https://") || base.includes("localhost")) {
      webhookWarning =
        "Site herkese açık bir HTTPS adresinde olmadığı için canlı bildirim kurulamadı. Vercel'e yükleyince bağlantıyı tekrar kaydet.";
    } else {
      try {
        const hook = await onshapeJson<{ id: string }>(keys, "POST", "/webhooks", {
          body: {
            events: WEBHOOK_EVENTS,
            url: `${base}/api/onshape/webhook?team=${teamId}&key=${cred!.webhook_secret}`,
            documentId: target.documentId,
            options: { collapseEvents: true },
            isTransient: false,
          },
          onCall: counter.onCall,
        });
        await db.from("onshape_links").update({ webhook_id: hook.id }).eq("team_id", teamId);
      } catch (e) {
        webhookWarning = `Webhook kaydedilemedi: ${e instanceof Error ? e.message : e}`;
      }
    }
    await counter.flush();

    // 4) İlk görüntüyü çek
    after(() =>
      startExport(teamId, "initial", "İlk bağlantı").catch((e) => console.error("İlk çekim", e)),
    );
    return Response.json({ ok: true, documentName: docName, webhookWarning });
  } catch (e) {
    return errorResponse(e);
  }
}

/** Bağlantıyı kaldırır ve webhook'u siler. */
export async function DELETE(req: Request, ctx: RouteContext<"/api/teams/[teamId]/onshape">) {
  try {
    const { teamId } = await ctx.params;
    await requireMember(req, teamId, true);
    const db = supabaseAdmin();
    const { data: link } = await db
      .from("onshape_links")
      .select("webhook_id")
      .eq("team_id", teamId)
      .maybeSingle();
    const keys = await loadKeys(teamId).catch(() => null);
    if (keys) await unregisterWebhook(keys, link?.webhook_id ?? null);
    await db.from("onshape_links").delete().eq("team_id", teamId);
    await db.from("onshape_credentials").delete().eq("team_id", teamId);
    return Response.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
