import { decrypt } from "@/lib/crypto";
import { OnshapeError, onshapeFetch, onshapeJson, type OnshapeKeys } from "@/lib/onshape/client";
import { normalizeModelFile, type ModelFile } from "@/lib/model-file";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type SnapshotTrigger = "initial" | "change" | "version" | "manual";

/** Otomatik çekimler arasındaki en kısa süre (dakika). Yıllık API kotasını korur. */
export const AUTO_SYNC_MIN_MINUTES = Number(process.env.AUTO_SYNC_MIN_MINUTES ?? 10);
/** Elle "Şimdi güncelle" için en kısa aralık (dakika). */
export const MANUAL_SYNC_MIN_MINUTES = Number(process.env.MANUAL_SYNC_MIN_MINUTES ?? 2);
const EXPORT_LOCK_SECONDS = 180;
/** Supabase ücretsiz planında tek dosya sınırı 50 MB. */
const MAX_STORAGE_BYTES = 49 * 1024 * 1024;
/** Onshape çeviri kimliği almadan bu kadar bekleyen çekim yarıda kalmış sayılır. */
export const STALE_PENDING_MS = 3 * 60_000;

export type LinkRow = {
  team_id: string;
  document_id: string;
  workspace_id: string;
  element_id: string;
  has_pending_changes: boolean;
  last_change_at: string | null;
  last_export_at: string | null;
  export_lock_until: string | null;
};

export async function loadKeys(teamId: string): Promise<OnshapeKeys> {
  const { data, error } = await supabaseAdmin()
    .from("onshape_credentials")
    .select("access_key_enc, secret_key_enc")
    .eq("team_id", teamId)
    .single();
  if (error || !data) throw new Error("Onshape anahtarları bulunamadı");
  return { accessKey: decrypt(data.access_key_enc), secretKey: decrypt(data.secret_key_enc) };
}

export async function loadLink(teamId: string): Promise<LinkRow | null> {
  const { data } = await supabaseAdmin()
    .from("onshape_links")
    .select("*")
    .eq("team_id", teamId)
    .maybeSingle();
  return data as LinkRow | null;
}

export function callCounter(teamId: string) {
  let n = 0;
  return {
    onCall: () => {
      n++;
    },
    flush: async () => {
      if (n > 0) await supabaseAdmin().rpc("add_api_calls", { p_team: teamId, p_n: n });
      n = 0;
    },
  };
}

/** Son çekimden bu yana yeterli süre geçti mi? */
export function minutesSince(iso: string | null, now = Date.now()): number {
  if (!iso) return Infinity;
  return (now - new Date(iso).getTime()) / 60000;
}

export function isAutoSyncDue(link: LinkRow, now = Date.now()): boolean {
  const locked = link.export_lock_until && new Date(link.export_lock_until).getTime() > now;
  return (
    link.has_pending_changes &&
    !locked &&
    minutesSince(link.last_export_at, now) >= AUTO_SYNC_MIN_MINUTES
  );
}

/**
 * Assembly'nin glTF dışa aktarımını başlatır (1 API çağrısı).
 * Onshape işi bitirince `onshape.model.translation.complete` webhook'u gelir.
 * Başka bir çekim sürüyorsa null döner.
 */
export async function startExport(
  teamId: string,
  trigger: SnapshotTrigger,
  label?: string,
): Promise<{ snapshotId: string } | null> {
  const db = supabaseAdmin();
  const { data: locked } = await db.rpc("try_lock_export", {
    p_team: teamId,
    p_seconds: EXPORT_LOCK_SECONDS,
  });
  if (!locked) {
    // Sürmekte olan bir çekim var; değişiklik kaybolmasın diye işaretle.
    await db.from("onshape_links").update({ has_pending_changes: true }).eq("team_id", teamId);
    return null;
  }
  const link = await loadLink(teamId);
  if (!link) throw new Error("Takımın Onshape bağlantısı yok");
  const keys = await loadKeys(teamId);
  const counter = callCounter(teamId);

  // Yarıda kalmış (Onshape'e hiç ulaşamamış) eski çekimleri kapat
  await db
    .from("snapshots")
    .update({ status: "failed", error: "Dışa aktarım başlatılamadı (zaman aşımı)" })
    .eq("team_id", teamId)
    .eq("status", "pending")
    .is("translation_id", null)
    .lt("created_at", new Date(Date.now() - STALE_PENDING_MS).toISOString());

  const { data: snap, error } = await db
    .from("snapshots")
    .insert({ team_id: teamId, trigger, label: label ?? null })
    .select("id")
    .single();
  if (error || !snap) throw error ?? new Error("Snapshot oluşturulamadı");

  try {
    // grouping: true assembly'yi parçalar yerinde olacak şekilde tek dosya verir
    // (export/gltf uç noktasında her parça ayrı ve konumsuz geliyordu).
    const body = {
      elementId: link.element_id,
      formatName: "GLTF",
      storeInDocument: false,
      notifyUser: false,
      triggerAutoDownload: false,
      grouping: true,
      flattenAssemblies: false,
      yAxisIsUp: true,
      excludeHiddenEntities: true,
      resolution: (process.env.ONSHAPE_MESH_RESOLUTION ?? "coarse").toLowerCase(),
    };
    type TrReq = { id?: string; translationId?: string; requestId?: string };
    let res: TrReq;
    try {
      // Onshape arayüzündeki "Export" ile aynı uç nokta
      res = await onshapeJson<TrReq>(
        keys,
        "POST",
        `/documents/d/${link.document_id}/w/${link.workspace_id}/translate`,
        { body, onCall: counter.onCall },
      );
    } catch (e) {
      // 4xx yanıtlar kotadan düşmez; uç nokta yoksa assembly çeviri uç noktasını dene
      if (!(e instanceof OnshapeError) || (e.status !== 404 && e.status !== 405)) throw e;
      const { elementId: _unused, ...rest } = body;
      void _unused;
      res = await onshapeJson<TrReq>(
        keys,
        "POST",
        `/assemblies/d/${link.document_id}/w/${link.workspace_id}/e/${link.element_id}/translations`,
        { body: rest, onCall: counter.onCall },
      );
    }
    const tid = res.id ?? res.translationId ?? res.requestId ?? null;
    const { error: upErr } = await db
      .from("snapshots")
      .update({
        translation_id: tid,
        meta: { translateResponse: JSON.stringify(res).slice(0, 2000) },
      })
      .eq("id", snap.id);
    if (upErr) console.error("snapshot translation_id kaydedilemedi", upErr);
    if (!tid) console.error("Onshape çeviri yanıtında id yok", res);
    await db
      .from("onshape_links")
      .update({
        has_pending_changes: false,
        last_export_at: new Date().toISOString(),
        status: "exporting",
        last_error: null,
      })
      .eq("team_id", teamId);
    return { snapshotId: snap.id };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await db.from("snapshots").update({ status: "failed", error: msg }).eq("id", snap.id);
    await db
      .from("onshape_links")
      .update({ status: "error", last_error: msg, export_lock_until: null })
      .eq("team_id", teamId);
    throw e;
  } finally {
    await counter.flush();
  }
}

/**
 * Kimliksiz kalmış bekleyen çekim için belgenin son çevirilerini listeler (1 API çağrısı)
 * ve henüz hiçbir çekime ait olmayan en yeni çeviriyi bu çekime bağlar.
 */
export async function adoptOrphanTranslation(teamId: string, snapshotId: string): Promise<string | null> {
  const db = supabaseAdmin();
  const link = await loadLink(teamId);
  if (!link) return null;
  const keys = await loadKeys(teamId);
  const counter = callCounter(teamId);
  try {
    const list = await onshapeJson<{ items?: { id: string }[] }>(
      keys,
      "GET",
      `/translations/d/${link.document_id}?offset=0&limit=5`,
      { onCall: counter.onCall },
    );
    const ids = (list.items ?? []).map((t) => t.id);
    if (ids.length === 0) return null;
    const { data: used } = await db.from("snapshots").select("translation_id").in("translation_id", ids);
    const usedSet = new Set((used ?? []).map((u) => u.translation_id));
    const tid = ids.find((x) => !usedSet.has(x)) ?? null;
    if (tid) await db.from("snapshots").update({ translation_id: tid }).eq("id", snapshotId);
    return tid;
  } finally {
    await counter.flush();
  }
}

type Translation = {
  id: string;
  requestState: "ACTIVE" | "DONE" | "FAILED";
  failureReason?: string;
  resultExternalDataIds?: string[];
  documentId?: string;
};

/**
 * Dışa aktarım bittiyse dosyayı indirip Supabase Storage'a koyar (2 API çağrısı).
 * Webhook'tan ya da istemcinin yedek kontrolünden çağrılır.
 */
export async function completeTranslation(
  translationId: string,
  teamId?: string,
): Promise<string> {
  const db = supabaseAdmin();
  let { data: snap } = await db
    .from("snapshots")
    .select("id, team_id, status")
    .eq("translation_id", translationId)
    .maybeSingle();
  if (!snap && teamId) {
    // Çeviri kimliği kaydedilememişse, takımın kimliksiz bekleyen son çekimini sahiplen
    const { data: orphan } = await db
      .from("snapshots")
      .select("id, team_id, status")
      .eq("team_id", teamId)
      .eq("status", "pending")
      .is("translation_id", null)
      .gt("created_at", new Date(Date.now() - 30 * 60_000).toISOString())
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (orphan) {
      await db.from("snapshots").update({ translation_id: translationId }).eq("id", orphan.id);
      snap = orphan;
    }
  }
  if (!snap) return "unknown-translation";
  if (snap.status !== "pending") return snap.status;

  const link = await loadLink(snap.team_id);
  if (!link) return "no-link";
  const keys = await loadKeys(snap.team_id);
  const counter = callCounter(snap.team_id);

  const fail = async (msg: string) => {
    await db.from("snapshots").update({ status: "failed", error: msg }).eq("id", snap.id);
    await db
      .from("onshape_links")
      .update({ status: "error", last_error: msg, export_lock_until: null })
      .eq("team_id", snap.team_id);
    return "failed";
  };

  try {
    const tr = await onshapeJson<Translation>(keys, "GET", `/translations/${translationId}`, {
      onCall: counter.onCall,
    });
    if (tr.requestState === "ACTIVE") return "pending";
    if (tr.requestState === "FAILED") return await fail(tr.failureReason ?? "Onshape dışa aktarımı başarısız");

    const fileId = tr.resultExternalDataIds?.[0];
    if (!fileId) return await fail("Onshape sonuç dosyası döndürmedi");
    const fileRes = await onshapeFetch(
      keys,
      "GET",
      `/documents/d/${link.document_id}/externaldata/${fileId}`,
      { accept: "application/octet-stream", onCall: counter.onCall },
    );
    let fmt: ModelFile;
    try {
      fmt = normalizeModelFile(new Uint8Array(await fileRes.arrayBuffer()));
    } catch (e) {
      return await fail(e instanceof Error ? e.message : String(e));
    }
    await db.from("snapshots").update({ meta: fmt.meta }).eq("id", snap.id);
    if (fmt.bytes.length > MAX_STORAGE_BYTES) {
      const mb = (fmt.bytes.length / 1e6).toFixed(1);
      return await fail(
        `Model sıkıştırıldıktan sonra bile ${mb} MB, depolama sınırı 50 MB. ONSHAPE_MESH_RESOLUTION=COARSE deneyin.`,
      );
    }
    const bytes = fmt.bytes;

    const path = `${snap.team_id}/${snap.id}.${fmt.ext}`;
    const up = await db.storage
      .from("models")
      .upload(path, bytes, { contentType: fmt.mime, upsert: true });
    if (up.error) return await fail(`Depolama hatası: ${up.error.message}`);

    await db
      .from("snapshots")
      .update({
        status: "ready",
        storage_path: path,
        ready_at: new Date().toISOString(),
      })
      .eq("id", snap.id);
    // Bu çekimden önce başlayıp hâlâ bekleyenler artık gereksiz
    const { data: self } = await db.from("snapshots").select("created_at").eq("id", snap.id).single();
    if (self) {
      await db
        .from("snapshots")
        .update({ status: "failed", error: "Yerini daha yeni bir görüntü aldı" })
        .eq("team_id", snap.team_id)
        .eq("status", "pending")
        .lt("created_at", self.created_at);
    }
    await db
      .from("onshape_links")
      .update({ status: "connected", last_error: null, export_lock_until: null })
      .eq("team_id", snap.team_id);
    return "ready";
  } catch (e) {
    return await fail(e instanceof Error ? e.message : String(e));
  } finally {
    await counter.flush();
  }
}
