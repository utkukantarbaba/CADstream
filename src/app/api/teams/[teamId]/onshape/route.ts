import { after } from "next/server";
import { errorResponse, HttpError, requireMember } from "@/lib/api-auth";
import { encrypt } from "@/lib/crypto";
import { onshapeFetch, onshapeJson, type OnshapeKeys } from "@/lib/onshape/client";
import { parseOnshapeUrl } from "@/lib/onshape/url";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { callCounter, listAssemblies, loadKeys, startExport, type AssemblyInfo } from "@/lib/sync";
import { loadUserKeys, saveUserKeys } from "@/lib/user-keys";

export const maxDuration = 120;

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
    const { user } = await requireMember(req, teamId, true);
    const body = (await req.json()) as {
      url?: string;
      accessKey?: string;
      secretKey?: string;
      /** Use the keys saved on the owner's CadOn account */
      useSavedKeys?: boolean;
      /** Also save newly entered keys on the account for future projects (default true) */
      saveToAccount?: boolean;
    };
    const target = parseOnshapeUrl(body.url ?? "");
    if (!target) {
      throw new HttpError(
        400,
        "Onshape URL not recognized. Open the assembly tab and paste the link from the address bar (…/documents/…/w/…/e/…).",
      );
    }
    const db = supabaseAdmin();
    const { data: oldLink } = await db
      .from("onshape_links")
      .select("webhook_id")
      .eq("team_id", teamId)
      .maybeSingle();

    // Anahtar sırası: yeni girilen > hesaba kayıtlı (istenirse) > projede kayıtlı olan
    let keys: OnshapeKeys;
    const newKeys = !!(body.accessKey?.trim() && body.secretKey?.trim());
    let fromAccount = false;
    if (newKeys) {
      keys = { accessKey: body.accessKey!.trim(), secretKey: body.secretKey!.trim() };
    } else if (body.useSavedKeys) {
      const saved = await loadUserKeys(user.id);
      if (!saved) throw new HttpError(400, "No Onshape keys are saved on your account. Enter your keys.");
      keys = saved;
      fromAccount = true;
    } else {
      keys = await loadKeys(teamId).catch(() => {
        throw new HttpError(400, "Enter your Onshape API keys");
      });
    }
    const counter = callCounter(teamId);

    // 1) Doküman ve sekmeyi doğrula (2 çağrı)
    let docName: string | undefined;
    let assemblies: AssemblyInfo[] = [];
    try {
      const doc = await onshapeJson<{ name: string }>(keys, "GET", `/documents/${target.documentId}`, {
        onCall: counter.onCall,
      });
      docName = doc.name;
      // Bütün assembly sekmeleri tek çağrıda; seçilen sekme de bunların arasında olmalı
      assemblies = await listAssemblies(keys, target.documentId, target.workspaceId, counter.onCall);
      const el = assemblies.find((e) => e.id === target.elementId);
      if (!el) throw new HttpError(400, "The selected tab is not an assembly in this document. Open an assembly tab.");
      docName = `${doc.name} / ${el.name}`;
    } catch (e) {
      if (e instanceof HttpError) throw e;
      const status = (e as { status?: number }).status;
      if (status === 401 || status === 403) {
        throw new HttpError(400, "Onshape keys were rejected or have no access to the document");
      }
      throw e;
    }

    // 2) Bilgileri kaydet
    const credUpdate: Record<string, string> = { team_id: teamId };
    // The project keeps its own encrypted copy, so it keeps working if the account keys change later
    if (newKeys || fromAccount) {
      credUpdate.access_key_enc = encrypt(keys.accessKey);
      credUpdate.secret_key_enc = encrypt(keys.secretKey);
      const { error } = await db.from("onshape_credentials").upsert(credUpdate);
      if (error) throw error;
    }
    // Keys worked against Onshape: remember them on the account for the next project
    if (newKeys && body.saveToAccount !== false) {
      await saveUserKeys(user.id, keys).catch((e) => console.warn("Anahtar hesaba kaydedilemedi", e));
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
      assemblies,
      document_name: docName,
      webhook_id: null,
      status: "connected",
      last_error: null,
      updated_at: new Date().toISOString(),
    });
    if (linkErr) throw linkErr;

    // 3) Webhook kaydı (Onshape'in siteye ulaşabilmesi için herkese açık HTTPS gerekir)
    await unregisterWebhook(keys, oldLink?.webhook_id ?? null);
    const base = appUrl(req);
    let webhookWarning: string | null = null;
    if (!base.startsWith("https://") || base.includes("localhost")) {
      webhookWarning =
        "Live notifications could not be set up because the site is not on a public HTTPS address. Save the connection again after deploying.";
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
      startExport(teamId, "initial", "First connection").catch((e) => console.error("İlk çekim", e)),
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
