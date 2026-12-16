"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiFetch, supabase } from "@/lib/supabase/browser";
import { timeAgo, type Note, type OnshapeLink, type Snapshot, type Team, type Vec3 } from "@/lib/types";
import { displayNameOf, useSession } from "@/lib/useSession";
import { NotesPanel } from "./NotesPanel";
import { OnshapeSettings } from "./OnshapeSettings";
import { Timeline } from "./Timeline";

const ModelViewer = dynamic(() => import("./ModelViewer"), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-slate-400">3D görüntüleyici yükleniyor…</div>,
});

const AUTO_MIN = Number(process.env.NEXT_PUBLIC_AUTO_SYNC_MIN_MINUTES ?? 10);

type Row = { id: string };
function upsertById<T extends Row>(list: T[], row: T) {
  const i = list.findIndex((x) => x.id === row.id);
  if (i === -1) return [...list, row];
  const copy = list.slice();
  copy[i] = row;
  return copy;
}

export function Workspace() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const session = useSession();
  const [team, setTeam] = useState<Team | null>(null);
  const [role, setRole] = useState<"owner" | "member" | null>(null);
  const [link, setLink] = useState<OnshapeLink | null>(null);
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [selectedSnapId, setSelectedSnapId] = useState<string | null>(null);
  const [followLatest, setFollowLatest] = useState(true);
  const [modelUrl, setModelUrl] = useState<string | null>(null);
  const [modelStatus, setModelStatus] = useState<string | null>(null);
  const clearModelStatus = useCallback(() => setModelStatus(null), []);
  const urlCache = useRef(new Map<string, string>());
  const lastCheckRef = useRef(0);

  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [pinMode, setPinMode] = useState(false);
  const [pendingPin, setPendingPin] = useState<Vec3 | null>(null);
  const [zUp, setZUp] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  // Durum metnindeki "x dk" sayaçları için yarım dakikada bir yenilenen saat
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  // Giriş yoksa ana sayfaya
  useEffect(() => {
    if (session === null) router.replace("/");
  }, [session, router]);

  // İlk yükleme
  useEffect(() => {
    if (!session) return;
    const sb = supabase();
    (async () => {
      const { data: t } = await sb.from("teams").select("*").eq("slug", slug).maybeSingle();
      if (!t) return setError("Takım bulunamadı ya da üyesi değilsin.");
      setTeam(t as Team);
      const [m, l, s, n] = await Promise.all([
        sb.from("team_members").select("role").eq("team_id", t.id).eq("user_id", session.user.id).single(),
        sb.from("onshape_links").select("*").eq("team_id", t.id).maybeSingle(),
        sb.from("snapshots").select("*").eq("team_id", t.id).order("created_at"),
        sb.from("notes").select("*").eq("team_id", t.id).order("created_at"),
      ]);
      setRole((m.data?.role as "owner" | "member") ?? "member");
      setLink(l.data as OnshapeLink | null);
      setSnapshots((s.data as Snapshot[]) ?? []);
      setNotes((n.data as Note[]) ?? []);
    })();
  }, [session, slug]);

  // Canlı güncellemeler (Supabase Realtime)
  useEffect(() => {
    if (!team) return;
    const sb = supabase();
    const filter = `team_id=eq.${team.id}`;
    const ch = sb
      .channel(`team:${team.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "notes", filter }, (p) => {
        if (p.eventType === "DELETE") setNotes((x) => x.filter((n) => n.id !== (p.old as Note).id));
        else setNotes((x) => upsertById(x, p.new as Note));
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "snapshots", filter }, (p) => {
        if (p.eventType !== "DELETE") setSnapshots((x) => upsertById(x, p.new as Snapshot));
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "onshape_links", filter }, (p) => {
        setLink(p.eventType === "DELETE" ? null : (p.new as OnshapeLink));
      })
      .subscribe();
    return () => {
      sb.removeChannel(ch);
    };
  }, [team]);

  const ready = useMemo(() => snapshots.filter((s) => s.status === "ready"), [snapshots]);
  // Onshape'ten çeviri kimliği alamadan 15 dakikadan uzun bekleyen çekim yarıda kalmıştır, sayma
  const pending = snapshots.findLast(
    (s) => s.status === "pending" && (s.translation_id || now - Date.parse(s.created_at) < 900_000),
  );
  const latestFailed = snapshots.length > 0 && snapshots[snapshots.length - 1].status === "failed"
    ? snapshots[snapshots.length - 1] : null;
  const shownSnapId = followLatest ? (ready.at(-1)?.id ?? null) : selectedSnapId;
  const shownSnap = ready.find((s) => s.id === shownSnapId) ?? null;

  // Seçili görüntüyü indir. Sıkıştırılmış (.gz) dosyalar tarayıcıda açılıp yerel bir adrese konur.
  useEffect(() => {
    if (!shownSnap?.storage_path) return;
    const cached = urlCache.current.get(shownSnap.id);
    if (cached) {
      setModelUrl(cached);
      return;
    }
    let cancelled = false;
    const path = shownSnap.storage_path;
    const id = shownSnap.id;
    (async () => {
      const { data, error } = await supabase().storage.from("models").createSignedUrl(path, 60 * 60 * 6);
      if (error || !data) throw new Error(error?.message ?? "imzalı adres alınamadı");
      let url = data.signedUrl;
      if (path.endsWith(".gz")) {
        setModelStatus("Model indiriliyor…");
        const res = await fetch(url);
        if (!res.ok || !res.body) throw new Error(`indirme ${res.status}`);
        const blob = await new Response(res.body.pipeThrough(new DecompressionStream("gzip"))).blob();
        url = URL.createObjectURL(new Blob([blob], { type: "model/gltf-binary" }));
      }
      urlCache.current.set(id, url);
      if (!cancelled) {
        setModelUrl(url);
        setModelStatus("Model hazırlanıyor…");
      }
    })().catch((e) => {
      if (!cancelled) setModelStatus(`Model indirilemedi: ${(e as Error).message}`);
    });
    return () => {
      cancelled = true;
    };
  }, [shownSnap?.id, shownSnap?.storage_path]);

  // Bekleyen değişiklikleri otomatik çek + webhook kaçarsa bekleyen çekimi kontrol et
  useEffect(() => {
    if (!team || !link) return;
    const tick = async () => {
      try {
        const since = link.last_export_at ? (Date.now() - Date.parse(link.last_export_at)) / 60000 : Infinity;
        if (link.has_pending_changes && since >= AUTO_MIN && !pending) {
          await apiFetch(`/api/teams/${team.id}/sync`, { method: "POST", body: JSON.stringify({ mode: "auto" }) });
        }
        // Yedek kontrol her çağrıda kotadan yer; webhook gecikirse diye 2 dakikada bir sor
        if (
          pending &&
          Date.now() - Date.parse(pending.created_at) > 90_000 &&
          Date.now() - lastCheckRef.current > 120_000
        ) {
          lastCheckRef.current = Date.now();
          await apiFetch(`/api/snapshots/${pending.id}/check`, { method: "POST" });
        }
      } catch (e) {
        console.warn(e);
      }
    };
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, [team, link, pending]);

  const manualSync = useCallback(async () => {
    if (!team) return;
    setSyncMsg(null);
    try {
      const r = await apiFetch(`/api/teams/${team.id}/sync`, { method: "POST", body: JSON.stringify({ mode: "manual" }) });
      setSyncMsg(r.started ? "Onshape'ten yeni görüntü isteniyor…" : "Zaten bir güncelleme sürüyor.");
    } catch (e) {
      setSyncMsg((e as Error).message);
    }
  }, [team]);

  const pinnedRoots = useMemo(() => notes.filter((n) => n.position && !n.parent_id), [notes]);
  const pinIndex = useMemo(() => new Map(pinnedRoots.map((n, i) => [n.id, i + 1])), [pinnedRoots]);

  if (error) {
    return (
      <div className="p-6">
        <p className="text-red-400">{error}</p>
        <Link href="/" className="underline">Ana sayfaya dön</Link>
      </div>
    );
  }
  if (!session || !team) return <p className="p-6 text-slate-400">Yükleniyor…</p>;

  const isOwner = role === "owner";
  let status: string;
  if (!link) status = isOwner ? "Onshape bağlı değil" : "Takım sahibi henüz Onshape bağlamadı";
  else if (pending) status = "Onshape'ten yeni görüntü alınıyor…";
  else if (link.has_pending_changes) {
    const since = link.last_export_at ? (now - Date.parse(link.last_export_at)) / 60000 : AUTO_MIN;
    const left = Math.max(0, Math.ceil(AUTO_MIN - since));
    status = left > 0 ? `Onshape'te yeni değişiklikler var, ~${left} dk içinde güncellenecek` : "Yeni değişiklikler çekiliyor…";
  } else status = link.last_export_at ? `Güncel · son çekim ${timeAgo(link.last_export_at)}` : "Bağlandı";

  return (
    <div className="flex h-screen flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b border-slate-800 px-4 py-2">
        <Link href="/" className="text-slate-400 hover:text-white">←</Link>
        <div>
          <h1 className="font-semibold leading-tight">
            {team.name} {team.team_number && <span className="text-slate-400">#{team.team_number}</span>}
          </h1>
          {link?.document_name && (
            <a href={link.document_url} target="_blank" rel="noreferrer" className="text-xs text-slate-400 hover:underline">
              {link.document_name}
            </a>
          )}
        </div>
        <span className={`rounded-full px-2 py-0.5 text-xs ${link?.status === "error" ? "bg-red-900 text-red-200" : "bg-slate-800 text-slate-300"}`}>
          {link?.status === "error" ? `Hata: ${link.last_error?.slice(0, 120)}` : status}
        </span>
        <div className="ml-auto flex items-center gap-2">
          {syncMsg && <span className="text-xs text-amber-300">{syncMsg}</span>}
          <label className="flex items-center gap-1 text-xs text-slate-400">
            <input type="checkbox" checked={zUp} onChange={(e) => setZUp(e.target.checked)} /> Z yukarı
          </label>
          {link && <button className="btn" onClick={manualSync} disabled={!!pending}>Şimdi güncelle</button>}
          {isOwner && (
            <>
              <span className="text-xs text-slate-400" title="Takım arkadaşların bu kodla katılır">
                Davet kodu: <code className="text-slate-200">{team.invite_code}</code>
              </span>
              <button className="btn" onClick={() => setShowSettings(true)}>Onshape ayarları</button>
            </>
          )}
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <section className="flex min-h-[50vh] flex-1 flex-col">
          {latestFailed && !pending && (
            <div className="bg-red-950 px-4 py-1 text-xs text-red-300">Son güncelleme başarısız: {latestFailed.error}</div>
          )}
          <div className="relative min-h-0 flex-1">
            {modelStatus && (
              <div className="absolute left-1/2 top-3 z-10 -translate-x-1/2 rounded bg-slate-800 px-3 py-1 text-sm text-slate-200">
                {modelStatus}
              </div>
            )}
            <ModelViewer
              url={shownSnap ? modelUrl : null}
              pins={pinnedRoots}
              selectedNoteId={selectedNoteId}
              onSelectNote={setSelectedNoteId}
              pinMode={pinMode}
              onPlacePin={(p) => {
                setPendingPin(p);
                setPinMode(false);
              }}
              zUp={zUp}
              onReady={clearModelStatus}
            />
          </div>
          <Timeline
            snapshots={snapshots}
            selectedId={shownSnapId}
            followLatest={followLatest}
            onSelect={(id) => {
              setFollowLatest(id === ready.at(-1)?.id);
              setSelectedSnapId(id);
            }}
            onFollowLatest={() => setFollowLatest(true)}
          />
        </section>
        <aside className="flex h-[50vh] w-full flex-col border-slate-800 lg:h-auto lg:w-96 lg:border-l">
          <NotesPanel
            teamId={team.id}
            userId={session.user.id}
            userName={displayNameOf(session)}
            isOwner={isOwner}
            notes={notes}
            pinIndex={pinIndex}
            currentSnapshotId={shownSnapId}
            selectedNoteId={selectedNoteId}
            onSelectNote={setSelectedNoteId}
            pinMode={pinMode}
            setPinMode={setPinMode}
            pendingPin={pendingPin}
            clearPendingPin={() => setPendingPin(null)}
          />
        </aside>
      </div>

      {showSettings && <OnshapeSettings team={team} link={link} onClose={() => setShowSettings(false)} />}
    </div>
  );
}
