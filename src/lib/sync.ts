import { decrypt } from "@/lib/crypto";
import { onshapeFetch, onshapeJson, type OnshapeKeys } from "@/lib/onshape/client";
import { normalizeModelFile, type ModelFile } from "@/lib/model-file";
import { putModel, removeModels } from "@/lib/model-store";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { assertBudget, QuotaError } from "@/lib/quota";
import { buildKinematics, type Kinematics } from "@/lib/kinematics";

/** Reading the moving joints costs 1 call per update; JOINTS=off turns it off */
export const JOINTS_ON = (process.env.ONSHAPE_JOINTS ?? "on") !== "off";

/**
 * Moving joints (revolute, slider, cylindrical mates) of an assembly: 1 API call to the assembly definition.
 * Returns null when there are none.
 */
export async function fetchKinematics(
  keys: OnshapeKeys,
  documentId: string,
  workspaceId: string,
  elementId: string,
  onCall?: () => void,
): Promise<Kinematics | null> {
  const def = await onshapeJson<Record<string, unknown>>(
    keys,
    "GET",
    `/assemblies/d/${documentId}/w/${workspaceId}/e/${elementId}?includeMateFeatures=true&includeMateConnectors=false&includeNonSolids=false&excludeSuppressed=true`,
    { onCall },
  );
  return buildKinematics(def);
}

export type RecentEdit = { user: string; at: string; what: string };

/** Art arda gelen aynı kişi + aynı işlem kayıtlarını tek satıra indirir */
export function dedupeEdits(list: RecentEdit[]): RecentEdit[] {
  return list.filter((e, i) => i === 0 || e.user !== list[i - 1].user || e.what !== list[i - 1].what);
}

export type AssemblyInfo = { id: string; name: string };

/** Dokümandaki bütün assembly sekmeleri (1 API çağrısı) */
export async function listAssemblies(
  keys: OnshapeKeys,
  documentId: string,
  workspaceId: string,
  onCall?: () => void,
): Promise<AssemblyInfo[]> {
  const els = await onshapeJson<{ id: string; elementType: string; name: string }[]>(
    keys,
    "GET",
    `/documents/d/${documentId}/w/${workspaceId}/elements?elementType=ASSEMBLY`,
    { onCall },
  );
  return els.filter((e) => e.elementType === "ASSEMBLY").map((e) => ({ id: e.id, name: e.name }));
}

export type SnapshotTrigger = "initial" | "change" | "version" | "manual";

/** Otomatik çekimler arasındaki en kısa süre (dakika). Yıllık API kotasını korur. */
export const AUTO_SYNC_MIN_MINUTES = Number(process.env.AUTO_SYNC_MIN_MINUTES ?? 1440);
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
  recent_edits_at?: string | null;
};

export async function loadKeys(teamId: string): Promise<OnshapeKeys> {
  const { data, error } = await supabaseAdmin()
    .from("onshape_credentials")
    .select("access_key_enc, secret_key_enc")
    .eq("team_id", teamId)
    .single();
  if (error || !data) throw new Error("Onshape keys not found");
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
  elementId?: string,
): Promise<{ snapshotId: string } | null> {
  const db = supabaseAdmin();
  // Yearly Onshape budget: automatic updates follow the pace, manual ones may use the rest
  const kind = trigger === "manual" ? "manual" : trigger === "initial" ? "small" : "auto";
  try {
    await assertBudget(teamId, kind);
  } catch (e) {
    if (e instanceof QuotaError && kind === "auto") {
      await db.from("onshape_links").update({ has_pending_changes: true }).eq("team_id", teamId);
      return null;
    }
    throw e;
  }
  if (trigger === "version") {
    // Several versions in a row would each cost a full export; one per half hour is enough
    const l0 = await loadLink(teamId);
    if (l0 && minutesSince(l0.last_export_at) < 30) {
      await db.from("onshape_links").update({ has_pending_changes: true }).eq("team_id", teamId);
      return null;
    }
  }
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
  if (!link) throw new Error("This project has no Onshape connection");
  const keys = await loadKeys(teamId);
  const counter = callCounter(teamId);
  const element = elementId ?? link.element_id;
  const isMain = element === link.element_id;

  // Yarıda kalmış (Onshape'e hiç ulaşamamış) eski çekimleri kapat
  await db
    .from("snapshots")
    .update({ status: "failed", error: "Export could not be started (timed out)" })
    .eq("team_id", teamId)
    .eq("status", "pending")
    .is("translation_id", null)
    .lt("created_at", new Date(Date.now() - STALE_PENDING_MS).toISOString());

  const { data: snap, error } = await db
    .from("snapshots")
    .insert({ team_id: teamId, trigger, label: label ?? null, element_id: element })
    .select("id")
    .single();
  if (error || !snap) throw error ?? new Error("Could not create snapshot");

  try {
    // Onshape API şemasına göre (assemblies export/gltf): grouping=true tüm assembly'yi
    // parçalar yerinde olacak şekilde tek dosya verir; false iken her parça ayrı ve konumsuz
    // dosya olarak .zip içinde geliyordu. Gizli öğeler (eskizler dahil) dışarıda bırakılır.
    const body = {
      grouping: true,
      excludeHiddenEntities: true,
      isYAxisUp: true,
      storeInDocument: false,
      notifyUser: false,
      triggerAutoDownload: false,
      meshParams: {
        resolution: (process.env.ONSHAPE_MESH_RESOLUTION ?? "COARSE").toUpperCase(),
        unit: "METER",
      },
    };
    type TrReq = { id?: string };
    const res = await onshapeJson<TrReq>(
      keys,
      "POST",
      `/assemblies/d/${link.document_id}/w/${link.workspace_id}/e/${element}/export/gltf`,
      { body, onCall: counter.onCall },
    );
    const tid = res.id ?? null;
    const { error: upErr } = await db
      .from("snapshots")
      .update({
        translation_id: tid,
        meta: { translateResponse: JSON.stringify(res).slice(0, 2000) },
      })
      .eq("id", snap.id);
    if (upErr) console.error("snapshot translation_id kaydedilemedi", upErr);
    if (!tid) console.error("Onshape translation response has no id", res);
    // Moving joints, read at the same moment as the export so they fit this model (errors don't stop the update)
    if (JOINTS_ON) try {
      const kin = await fetchKinematics(keys, link.document_id, link.workspace_id, element, counter.onCall);
      await db.from("snapshots").update({ kinematics: kin ?? { v: 1, instances: [], joints: [] } }).eq("id", snap.id);
    } catch (e) {
      console.error("assembly definition", e);
    }
    // Çizimi en son kimlerin düzenlediği (1 API çağrısı; hata olursa önemsiz)
    let recentEdits: RecentEdit[] | undefined;
    // Sadece ana assembly'de ve en fazla 6 saatte bir: kotadan yemesin
    if (isMain && minutesSince(link.recent_edits_at ?? null) >= 360) try {
      const hist = await onshapeJson<{ username?: string; date?: string; description?: string }[]>(
        keys,
        "GET",
        `/documents/d/${link.document_id}/w/${link.workspace_id}/documenthistory`,
        { onCall: counter.onCall },
      );
      recentEdits = dedupeEdits(
        hist
          .filter((h) => h.username && h.date && h.username !== "System")
          .sort((x, y) => Date.parse(y.date!) - Date.parse(x.date!))
          .map((h) => ({ user: h.username!, at: h.date!, what: (h.description ?? "").slice(0, 120) })),
      ).slice(0, 20);
    } catch (e) {
      console.error("documenthistory", e);
    }
    await db
      .from("onshape_links")
      .update({
        ...(recentEdits ? { recent_edits: recentEdits, recent_edits_at: new Date().toISOString() } : {}),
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
    const { data: snap } = await db.from("snapshots").select("created_at").eq("id", snapshotId).single();
    const since = snap ? Math.floor(Date.parse(snap.created_at) / 1000) - 60 : 0;
    // Onshape kimliklerinin ilk 8 hanesi oluşturulma zamanıdır; çekimden eski çevirileri alma
    const ids = (list.items ?? [])
      .map((t) => t.id)
      .filter((x) => parseInt(x.slice(0, 8), 16) >= since);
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

/** How many model files to keep per assembly; older files are deleted to stay inside the free storage tier */
export const MODELS_KEPT = Math.max(1, Number(process.env.MODELS_KEPT ?? 5));

/**
 * Keeps only the newest MODELS_KEPT model files for each assembly of a team. Older snapshot rows
 * stay (notes keep their link to the assembly) but lose their file, so they leave the timeline.
 */
export async function pruneOldModels(teamId: string, mainElementId: string) {
  const db = supabaseAdmin();
  const { data } = await db
    .from("snapshots")
    .select("id, element_id, storage_path, created_at")
    .eq("team_id", teamId)
    .eq("status", "ready")
    .not("storage_path", "is", null)
    .order("created_at", { ascending: false });
  const seen = new Map<string, number>();
  const old: { id: string; storage_path: string }[] = [];
  for (const s of data ?? []) {
    const el = s.element_id ?? mainElementId;
    const n = (seen.get(el) ?? 0) + 1;
    seen.set(el, n);
    if (n > MODELS_KEPT) old.push(s as { id: string; storage_path: string });
  }
  if (old.length === 0) return 0;
  await removeModels(old.map((s) => s.storage_path));
  await db.from("snapshots").update({ storage_path: null }).in("id", old.map((s) => s.id));
  return old.length;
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
    .select("id, team_id, status, element_id")
    .eq("translation_id", translationId)
    .maybeSingle();
  if (!snap && teamId) {
    // Çeviri kimliği kaydedilememişse, takımın kimliksiz bekleyen son çekimini sahiplen
    const { data: orphan } = await db
      .from("snapshots")
      .select("id, team_id, status, element_id")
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
    if (tr.requestState === "FAILED") return await fail(tr.failureReason ?? "Onshape export failed");

    const fileId = tr.resultExternalDataIds?.[0];
    if (!fileId) return await fail("Onshape returned no result file");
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
        `Model is ${mb} MB even after compression; the storage limit is 50 MB. Try ONSHAPE_MESH_RESOLUTION=COARSE.`,
      );
    }
    const bytes = fmt.bytes;

    let path: string;
    try {
      path = await putModel(`${snap.team_id}/${snap.id}.${fmt.ext}`, bytes, fmt.mime);
    } catch (e) {
      return await fail(e instanceof Error ? e.message : String(e));
    }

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
        .update({ status: "failed", error: "Replaced by a newer snapshot" })
        .eq("team_id", snap.team_id)
        .eq("status", "pending")
        .eq("element_id", snap.element_id ?? link.element_id)
        .lt("created_at", self.created_at);
    }
    await db
      .from("onshape_links")
      .update({ status: "connected", last_error: null, export_lock_until: null })
      .eq("team_id", snap.team_id);
    await pruneOldModels(snap.team_id, link.element_id).catch((e) => console.warn("Prune failed", e));
    return "ready";
  } catch (e) {
    return await fail(e instanceof Error ? e.message : String(e));
  } finally {
    await counter.flush();
  }
}
