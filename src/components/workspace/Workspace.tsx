"use client";
import { Ellipsis, Link2, MapPin, Pencil, RefreshCw, Settings, Upload } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiFetch, supabase } from "@/lib/supabase/browser";
import { startedText, timeAgo, type Assembly, type Note, type OnshapeLink, type Role, type Snapshot, type Team, type Vec3 } from "@/lib/types";
import type { ViewerHandle } from "./ModelViewer";
import { ShareDialog } from "./ShareDialog";
import { initialsOf } from "@/components/ProfileMenu";
import { LogoEditor, TeamLogo } from "@/components/TeamLogo";
import { ProjectSwitcher, TopBar } from "@/components/TopBar";
import { displayNameOf, useSession } from "@/lib/useSession";
import { NotesPanel } from "./NotesPanel";
import { OnshapeSettings } from "./OnshapeSettings";
import { usageOf } from "@/lib/quota-core";
import { Timeline } from "./Timeline";

const ModelViewer = dynamic(() => import("./ModelViewer"), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-neutral-500">Loading 3D viewer…</div>,
});

const AUTO_MIN = Number(process.env.NEXT_PUBLIC_AUTO_SYNC_MIN_MINUTES ?? 1440);

type Member = { user_id: string; display_name: string; role: Role; joined_at: string; last_seen_at?: string | null };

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
  const [role, setRole] = useState<Role | null>(null);
  const [link, setLink] = useState<OnshapeLink | null>(null);
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [error, setError] = useState<string | null>(null);
  // Members who have this project open right now (Supabase Realtime presence)
  const [online, setOnline] = useState<Set<string>>(new Set());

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
  const [pendingPart, setPendingPart] = useState<string | null>(null);
  const viewerRef = useRef<ViewerHandle | null>(null);
  const [showShare, setShowShare] = useState(false);
  const [memberMenu, setMemberMenu] = useState<string | null>(null);
  const [memberErr, setMemberErr] = useState<string | null>(null);
  const [editStart, setEditStart] = useState(false);
  const [zUp, setZUp] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  // Which assembly of the document is shown (null = the one linked in settings)
  const [pickedEl, setPickedEl] = useState<string | null>(null);
  const [refreshingList, setRefreshingList] = useState(false);
  // Durum metnindeki "x dk" sayaçları için yarım dakikada bir yenilenen saat
  const [now, setNow] = useState(() => Date.now());
  // Keyboard shortcuts: N new note, P pin to model, Esc cancel pinning
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return setPinMode(false);
      const t = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || t?.closest("input, textarea, select, [contenteditable=true]")) return;
      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        document.getElementById("new-note")?.focus();
      } else if (e.key === "p" || e.key === "P") {
        e.preventDefault();
        setPinMode((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Apply pending database updates (idempotent, once per browser session)
  useEffect(() => {
    if (sessionStorage.getItem("cadstream-setup-v5")) return;
    fetch("/api/setup").then((r) => r.json()).then((r) => { if (r.ok) sessionStorage.setItem("cadstream-setup-v5", "1"); }).catch(() => {});
  }, []);

  // Browser tab shows the project name
  useEffect(() => {
    if (team) document.title = `${team.name} · CADstream`;
  }, [team]);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  // Giriş yoksa ana sayfaya
  useEffect(() => {
    if (session === null) router.replace("/login");
  }, [session, router]);

  // İlk yükleme
  useEffect(() => {
    if (!session) return;
    const sb = supabase();
    (async () => {
      const { data: t } = await sb.from("teams").select("*").eq("slug", slug).maybeSingle();
      if (!t) return setError("Project not found, or you are not a member.");
      setTeam(t as Team);
      const [m, l, s, n] = await Promise.all([
        sb.from("team_members").select("user_id, display_name, role, joined_at, last_seen_at").eq("team_id", t.id).order("joined_at"),
        sb.from("onshape_links").select("*").eq("team_id", t.id).maybeSingle(),
        sb.from("snapshots").select("*").eq("team_id", t.id).order("created_at"),
        sb.from("notes").select("*").eq("team_id", t.id).order("created_at"),
      ]);
      const ms = (m.data as Member[]) ?? [];
      setMembers(ms);
      setRole(ms.find((x) => x.user_id === session.user.id)?.role ?? "member");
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
      .channel(`team:${team.id}`, { config: { presence: { key: session?.user.id ?? "anon" } } })
      .on("postgres_changes", { event: "*", schema: "public", table: "notes", filter }, (p) => {
        if (p.eventType === "DELETE") setNotes((x) => x.filter((n) => n.id !== (p.old as Note).id));
        else setNotes((x) => upsertById(x, p.new as Note));
      })
      // Filtered subscriptions never receive DELETE events, so listen to note deletes without a filter
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "notes" }, (p) => {
        const id = (p.old as Partial<Note>).id;
        if (id) setNotes((x) => x.filter((n) => n.id !== id && n.parent_id !== id));
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "snapshots", filter }, (p) => {
        if (p.eventType !== "DELETE") setSnapshots((x) => upsertById(x, p.new as Snapshot));
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "onshape_links", filter }, (p) => {
        setLink(p.eventType === "DELETE" ? null : (p.new as OnshapeLink));
      })
      .on("presence", { event: "sync" }, () => {
        const ids = new Set(Object.keys(ch.presenceState()));
        setOnline((prev) => {
          // Someone who just left was last seen now
          const left = [...prev].filter((id) => !ids.has(id));
          if (left.length) {
            const at = new Date().toISOString();
            setMembers((ms) => ms.map((m) => (left.includes(m.user_id) ? { ...m, last_seen_at: at } : m)));
          }
          return ids;
        });
      })
      .subscribe((st) => {
        if (st === "SUBSCRIBED") ch.track({ at: Date.now() });
      });
    return () => {
      sb.removeChannel(ch);
    };
  }, [team, session?.user.id]);

  // Record "last seen" while the page is open (every 2 minutes, only when the tab is visible)
  useEffect(() => {
    if (!team || !session) return;
    const sb = supabase();
    const touch = () => {
      if (document.visibilityState === "visible") sb.rpc("touch_team_presence", { p_team: team.id }).then(() => {});
    };
    touch();
    const id = setInterval(touch, 120_000);
    document.addEventListener("visibilitychange", touch);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", touch);
    };
  }, [team, session]);

  const mainEl = link?.element_id ?? null;
  const el = pickedEl ?? mainEl;
  const elOf = useCallback((s: Snapshot) => s.element_id ?? mainEl, [mainEl]);
  const elSnaps = useMemo(() => snapshots.filter((s) => elOf(s) === el), [snapshots, elOf, el]);
  // Old snapshots whose file was cleaned up have no storage_path and are left out
  const ready = useMemo(() => elSnaps.filter((s) => s.status === "ready" && s.storage_path), [elSnaps]);
  const assemblies: Assembly[] = useMemo(() => {
    const list = link?.assemblies ?? [];
    if (mainEl && !list.some((a) => a.id === mainEl)) {
      return [{ id: mainEl, name: link?.document_name?.split(" / ").at(-1) ?? "Main assembly" }, ...list];
    }
    return list;
  }, [link?.assemblies, link?.document_name, mainEl]);
  // Onshape'ten çeviri kimliği alamadan 15 dakikadan uzun bekleyen çekim yarıda kalmıştır, sayma
  const pending = snapshots.findLast(
    (s) => s.status === "pending" && (s.translation_id || now - Date.parse(s.created_at) < 900_000),
  );
  const elPending = pending && elOf(pending) === el ? pending : undefined;
  const latestFailed = elSnaps.length > 0 && elSnaps[elSnaps.length - 1].status === "failed"
    ? elSnaps[elSnaps.length - 1] : null;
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
      if (error || !data) throw new Error(error?.message ?? "could not get a signed URL");
      let url = data.signedUrl;
      if (path.endsWith(".gz")) {
        setModelStatus("Downloading model…");
        const res = await fetch(url);
        if (!res.ok || !res.body) throw new Error(`indirme ${res.status}`);
        const blob = await new Response(res.body.pipeThrough(new DecompressionStream("gzip"))).blob();
        url = URL.createObjectURL(new Blob([blob], { type: "model/gltf-binary" }));
      }
      urlCache.current.set(id, url);
      if (!cancelled) {
        setModelUrl(url);
        setModelStatus("Preparing model…");
      }
    })().catch((e) => {
      if (!cancelled) setModelStatus(`Could not download model: ${(e as Error).message}`);
    });
    return () => {
      cancelled = true;
    };
  }, [shownSnap?.id, shownSnap?.storage_path]);

  // Bekleyen değişiklikleri otomatik çek + webhook kaçarsa bekleyen çekimi kontrol et
  // Only the owner's page spends Onshape API calls (the owner decided this)
  useEffect(() => {
    if (!team || !link || role !== "owner") return;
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
  }, [team, link, pending, role]);

  // The assembly list is fetched once (1 API call) for links made before multi-assembly support
  const listAskedRef = useRef(false);
  const refreshAssemblies = useCallback(async () => {
    if (!team) return;
    setRefreshingList(true);
    try {
      const r = await apiFetch(`/api/teams/${team.id}/assemblies`, { method: "POST" });
      setLink((l) => (l ? { ...l, assemblies: r.assemblies as Assembly[] } : l));
    } catch (e) {
      setSyncMsg((e as Error).message);
    } finally {
      setRefreshingList(false);
    }
  }, [team]);
  useEffect(() => {
    if (!link || link.assemblies || listAskedRef.current || role !== "owner") return;
    listAskedRef.current = true;
    refreshAssemblies();
  }, [link, refreshAssemblies, role]);

  const manualSync = useCallback(async () => {
    if (!team) return;
    setSyncMsg(null);
    try {
      const r = await apiFetch(`/api/teams/${team.id}/sync`, { method: "POST", body: JSON.stringify({ mode: "manual", elementId: el }) });
      setSyncMsg(r.started ? "Requesting a new snapshot from Onshape…" : "An update is already running.");
    } catch (e) {
      setSyncMsg((e as Error).message);
    }
  }, [team, el]);

  const [uploading, setUploading] = useState(false);
  const uploadModel = useCallback(async (file: File) => {
    if (!team) return;
    if (!file.name.toLowerCase().endsWith(".glb")) { setSyncMsg("Pick a .glb file (Onshape: Export, format GLTF, .glb)."); return; }
    setUploading(true);
    setSyncMsg(null);
    try {
      const start = await apiFetch(`/api/teams/${team.id}/upload`, { method: "POST", body: JSON.stringify({ step: "start", size: file.size }) });
      const { error } = await supabase().storage.from("models").uploadToSignedUrl(start.path, start.token, file, { contentType: "model/gltf-binary" });
      if (error) throw error;
      await apiFetch(`/api/teams/${team.id}/upload`, { method: "POST", body: JSON.stringify({ step: "finish", path: start.path, elementId: el }) });
      setFollowLatest(true);
      setSyncMsg("Model uploaded. No Onshape API calls used.");
    } catch (e) {
      setSyncMsg((e as Error).message);
    } finally {
      setUploading(false);
    }
  }, [team, el]);

  // Pins only belong to the assembly whose snapshot they were placed on
  const snapEl = useMemo(() => new Map(snapshots.map((s) => [s.id, elOf(s)])), [snapshots, elOf]);
  const pinnedRoots = useMemo(
    () => notes.filter((n) => n.position && !n.parent_id && (n.snapshot_id ? snapEl.get(n.snapshot_id) ?? mainEl : mainEl) === el),
    [notes, snapEl, mainEl, el],
  );
  const pinIndex = useMemo(() => new Map(pinnedRoots.map((n, i) => [n.id, i + 1])), [pinnedRoots]);

  // Opening a note shows what its author saw: the saved camera and the part under the pin
  const openView = useCallback((n: Note) => {
    const v = viewerRef.current;
    if (!v) return;
    if (n.part_name) v.focusPart(n.part_name);
    if (n.camera) v.setView(n.camera);
  }, []);
  const selectNote = useCallback((id: string | null) => {
    setSelectedNoteId(id);
    const n = id ? notes.find((x) => x.id === id) : null;
    if (n && (n.camera || n.part_name)) openView(n);
  }, [notes, openView]);

  const changeRole = useCallback(async (userId: string, next: Role | "remove") => {
    if (!team) return;
    setMemberErr(null);
    setMemberMenu(null);
    const sb = supabase();
    const q = next === "remove"
      ? sb.from("team_members").delete({ count: "exact" }).eq("team_id", team.id).eq("user_id", userId)
      : sb.from("team_members").update({ role: next }, { count: "exact" }).eq("team_id", team.id).eq("user_id", userId);
    const { error, count } = await q;
    if (error || !count) return setMemberErr(error?.message ?? "That did not work. Try reloading the page.");
    setMembers((ms) => next === "remove" ? ms.filter((m) => m.user_id !== userId) : ms.map((m) => (m.user_id === userId ? { ...m, role: next } : m)));
  }, [team]);


  if (error) {
    return (
      <div className="min-h-full">
        <TopBar />
        <div className="mx-auto max-w-md px-6 py-20 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-xl text-red-600">!</div>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight">Can&apos;t open this project</h1>
          <p className="mt-2 text-neutral-600">{error}</p>
          <Link href="/projects" className="btn-primary mt-6 inline-flex">Back to my projects</Link>
        </div>
      </div>
    );
  }
  if (!session || !team) return <WorkspaceSkeleton />;

  const isOwner = role === "owner";
  const isViewer = role === "viewer";
  const onlineMembers = members.filter((m) => online.has(m.user_id));
  // Viewing now first, then most recently seen
  const sortedMembers = [...members].sort((a, b) =>
    Number(online.has(b.user_id)) - Number(online.has(a.user_id)) ||
    (b.last_seen_at ?? "").localeCompare(a.last_seen_at ?? ""));
  let status: string;
  if (!link) status = isOwner ? "Onshape not connected" : "Owner has not connected Onshape yet";
  else if (pending) status = "Getting a new snapshot from Onshape…";
  else if (link.has_pending_changes) {
    const since = link.last_export_at ? (now - Date.parse(link.last_export_at)) / 60000 : AUTO_MIN;
    const left = Math.max(0, Math.ceil(AUTO_MIN - since));
    status = left > 0 ? `New changes in Onshape, auto-update in ~${left >= 120 ? `${Math.round(left / 60)} h` : `${left} min`}. ${role === "owner" ? "Press Update now to refresh sooner." : "The owner can refresh sooner."}` : "Pulling new changes…";
  } else status = link.last_export_at ? `Up to date · ${timeAgo(link.last_export_at)}` : "Connected";
  const isError = link?.status === "error";
  const recentEdits = (link?.recent_edits ?? []).filter(
    (e, i, all) => e.user !== "System" && (i === 0 || e.user !== all[i - 1].user || e.what !== all[i - 1].what),
  );

  return (
    <div className="flex h-screen flex-col">
      <TopBar>
        <ProjectSwitcher current={{ name: team.name, slug: team.slug, logo_url: team.logo_url }} />
      </TopBar>

      <div className="flex min-h-0 flex-1 flex-col gap-3 p-3 xl:flex-row">
        {/* Sol panel: proje bilgisi, üyeler, son düzenlemeler */}
        <aside className="card flex w-full shrink-0 flex-col overflow-hidden xl:w-72">
          <div className="border-b-2 border-[var(--accent)] bg-neutral-900 p-4 text-white">
            <div className="flex items-start gap-3">
              {isOwner ? (
                <LogoEditor teamId={team.id} name={team.name} url={team.logo_url ?? null}
                  onChange={(logo_url) => setTeam((t) => (t ? { ...t, logo_url } : t))} />
              ) : (
                <TeamLogo name={team.name} url={team.logo_url} size={48} className="ring-1 ring-white/15" />
              )}
              <div className="min-w-0">
                <h1 className="text-xl font-semibold leading-tight tracking-tight">{team.name}</h1>
                {team.team_number && <div className="text-sm text-neutral-400">FRC Team #{team.team_number}</div>}
                {(() => {
                  const st = startedText(team);
                  if (!st) return null;
                  if (editStart && isOwner) {
                    return (
                      <input type="date" autoFocus defaultValue={st.day} max={new Date().toISOString().slice(0, 10)}
                        className="mt-1 rounded bg-white/10 px-1.5 py-0.5 text-xs text-white [color-scheme:dark]"
                        onBlur={() => setEditStart(false)}
                        onKeyDown={(e) => e.key === "Escape" && setEditStart(false)}
                        onChange={async (e) => {
                          const v = e.target.value;
                          if (!v) return;
                          const { error } = await supabase().from("teams").update({ started_on: v }).eq("id", team.id);
                          if (!error) setTeam((t) => (t ? { ...t, started_on: v } : t));
                          setEditStart(false);
                        }} />
                    );
                  }
                  return (
                    <div className="mt-0.5 flex items-center gap-1 text-xs text-neutral-400" title={`Started ${st.date}`}>
                      Started {st.date} · {st.ago}
                      {isOwner && (
                        <button className="rounded px-1 text-neutral-500 hover:bg-white/10 hover:text-white" onClick={() => setEditStart(true)} aria-label="Change start date"><Pencil className="h-3 w-3" strokeWidth={1.75} aria-hidden /></button>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>
            {link?.document_url && (
              <a href={link.document_url} target="_blank" rel="noreferrer" title={link.document_url}
                className="group mt-3 flex items-center gap-2.5 rounded-lg bg-white/10 px-2.5 py-2 transition hover:bg-white/15">
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-semibold text-white">Open in Onshape</span>
                  <span className="block truncate text-[11px] text-neutral-400 group-hover:text-neutral-300">
                    {link.document_name || link.document_url.replace(/^https?:\/\//, "")}
                  </span>
                </span>
                <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0 text-neutral-400 group-hover:text-white" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M6 3h7v7M13 3 4 12" />
                </svg>
              </a>
            )}
            <div className={`mt-3 flex items-start gap-2 rounded-lg px-2.5 py-2 text-xs ${isError ? "bg-red-50 text-red-700" : pending ? "bg-amber-50 text-amber-800" : "bg-white/10 text-neutral-200"}`}>
              <span className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${isError ? "bg-red-500" : pending ? "animate-pulse bg-amber-500" : "bg-emerald-500"}`} />
              <span className="break-words">{isError ? `Error: ${link?.last_error?.slice(0, 160)}` : status}</span>
            </div>
            {link && !isViewer && (() => {
              const u = usageOf(link);
              const pct = Math.min(100, Math.round((u.used / u.budget) * 100));
              return (
                <div className="mt-2 text-[11px] text-neutral-400" title={`Planned Onshape API budget for this project until ${u.windowEnd}. Automatic updates follow the pace of the year; Update now can use the rest. Uploading a .glb uses no calls.`}>
                  <div className="flex justify-between"><span>Onshape API this year</span><span className={pct >= 90 ? "text-red-400" : ""}>{u.used} / {u.budget}</span></div>
                  <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/10">
                    <div className={`h-full ${pct >= 90 ? "bg-red-500" : pct >= 70 ? "bg-amber-400" : "bg-[var(--accent)]"}`} style={{ width: `${pct}%` }} />
                  </div>
                  {!u.autoOk && <div className="mt-1 text-amber-300">Auto updates paused to save calls. Update now still works.</div>}
                </div>
              );
            })()}
            {isOwner && (
              <div className="mt-3 space-y-2">
                <div className="flex items-center justify-between rounded-lg border border-dashed border-white/25 px-2.5 py-1.5 text-xs" title="Teammates join with this code">
                  <span className="text-neutral-400">Invite code</span>
                  <code className="font-semibold text-white">{team.invite_code}</code>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button className="btn-ghost-dark px-2 py-1.5 text-xs" onClick={() => setShowSettings(true)}><Settings className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> Onshape</button>
                  <button className="btn-ghost-dark px-2 py-1.5 text-xs" onClick={() => setShowShare(true)} title="A read-only link for mentors, sponsors or judges">
                    <Link2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> {team.share_token ? "Shared" : "Share link"}
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            <section className="border-b border-neutral-200 p-4">
              <h2 className="mb-2 flex items-center border-l-2 border-[var(--accent)] pl-2 text-xs font-semibold uppercase tracking-wide text-neutral-600">
                Members · {members.length}
                <span className="ml-auto flex items-center gap-1 font-medium normal-case tracking-normal text-[var(--accent-ink)]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />{onlineMembers.length} viewing now
                </span>
              </h2>
              <ul className="space-y-2">
                {sortedMembers.map((m) => {
                  const isOn = online.has(m.user_id);
                  return (
                    <li key={m.user_id} className="flex items-center gap-2 text-sm">
                      <span className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-neutral-800 text-[11px] font-bold text-white">
                        {initialsOf(m.display_name) || "?"}
                        <span className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white ${isOn ? "bg-[var(--accent)]" : "bg-neutral-300"}`} />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate">{m.display_name}{m.user_id === session.user.id && <span className="text-neutral-400"> (you)</span>}</span>
                        <span className={`block text-[11px] ${isOn ? "font-medium text-[var(--accent-ink)]" : "text-neutral-400"}`}>
                          {isOn ? "Viewing now" : m.last_seen_at ? `Last seen ${timeAgo(m.last_seen_at)}` : "Not seen yet"}
                        </span>
                      </span>
                      {m.role === "owner" && <span className="chip ml-auto py-0 text-[10px]">Owner</span>}
                      {m.role === "viewer" && <span className="chip ml-auto py-0 text-[10px]" title="Can look and read notes, cannot write">View only</span>}
                      {isOwner && m.role !== "owner" && (
                        <span className={`relative ${m.role === "viewer" ? "" : "ml-auto"}`}>
                          <button className="rounded px-1.5 py-0.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-800" aria-label={`Manage ${m.display_name}`}
                            onClick={() => setMemberMenu(memberMenu === m.user_id ? null : m.user_id)}><Ellipsis className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /></button>
                          {memberMenu === m.user_id && (
                            <span className="absolute right-0 top-6 z-30 flex w-44 flex-col overflow-hidden rounded-lg border border-neutral-200 bg-white py-1 text-left text-xs shadow-xl">
                              {m.role === "viewer"
                                ? <button className="px-3 py-1.5 text-left hover:bg-neutral-100" onClick={() => changeRole(m.user_id, "member")}>Allow writing notes</button>
                                : <button className="px-3 py-1.5 text-left hover:bg-neutral-100" onClick={() => changeRole(m.user_id, "viewer")}>Make view only</button>}
                              <button className="px-3 py-1.5 text-left text-red-600 hover:bg-red-50" onClick={() => changeRole(m.user_id, "remove")}>Remove from project</button>
                            </span>
                          )}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
              {memberErr && <p className="mt-2 text-xs text-red-600">{memberErr}</p>}
            </section>
            <section className="p-4">
              <h2 className="mb-2 border-l-2 border-[var(--accent)] pl-2 text-xs font-semibold uppercase tracking-wide text-neutral-600">Recently edited in Onshape</h2>
              {recentEdits.length > 0 ? (
                <ul className="space-y-2.5">
                  {recentEdits.slice(0, 10).map((e, i) => (
                    <li key={i} className="text-sm">
                      <div className="flex items-baseline gap-2">
                        <span className="truncate font-medium">{e.user}</span>
                        <span className="ml-auto shrink-0 text-xs text-neutral-400">{timeAgo(e.at)}</span>
                      </div>
                      {e.what && <div className="truncate text-xs text-neutral-500" title={e.what}>{e.what}</div>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-neutral-400">Shown after the next update from Onshape.</p>
              )}
            </section>
          </div>
        </aside>

        {/* Orta: robot */}
        <section className="card flex min-h-[50vh] flex-1 flex-col overflow-hidden">
          {latestFailed && !pending && (
            <div className="border-b border-red-100 bg-red-50 px-4 py-1.5 text-xs text-red-700">Last update failed: {latestFailed.error}</div>
          )}
          <WorkBar notes={notes} userId={session.user.id} canWrite={!isViewer} pinMode={pinMode}
            onPin={() => setPinMode((v) => !v)} />
          <div className="relative min-h-0 flex-1">
            {modelStatus && (
              <div className="absolute left-1/2 top-3 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full bg-white/95 px-4 py-1.5 text-sm font-medium text-neutral-700 shadow-lg ring-1 ring-neutral-200">
                <span className="h-3 w-3 animate-spin rounded-full border-2 border-neutral-800 border-t-transparent" />
                {modelStatus}
              </div>
            )}
            {link && assemblies.length > 0 && (
              <div className="absolute left-3 top-3 z-10 flex items-center gap-1 rounded-md bg-black/50 py-1 pl-3 pr-1 text-xs text-white backdrop-blur">
                <span className="text-neutral-300">Assembly</span>
                <select
                  className="max-w-48 cursor-pointer rounded-full bg-transparent px-1 py-0.5 font-semibold text-white outline-none [&>option]:text-neutral-900"
                  value={el ?? ""}
                  onChange={(e) => {
                    setPickedEl(e.target.value === mainEl ? null : e.target.value);
                    setFollowLatest(true);
                    setSyncMsg(null);
                  }}>
                  {assemblies.map((a) => (
                    <option key={a.id} value={a.id}>{a.name}{a.id === mainEl ? " (main)" : ""}</option>
                  ))}
                </select>
                {isOwner && (
                  <button className="rounded-full px-2 py-0.5 text-neutral-300 hover:bg-white/15 hover:text-white disabled:opacity-50"
                    title="Refresh the assembly list from Onshape (1 API call)" onClick={refreshAssemblies} disabled={refreshingList}>
                    {refreshingList ? "…" : <RefreshCw className="h-3 w-3" strokeWidth={1.75} aria-hidden />}
                  </button>
                )}
              </div>
            )}
            {link && ready.length === 0 && !elPending && (
              <div className="absolute inset-0 z-10 flex items-center justify-center p-6">
                <div className="max-w-sm rounded-xl bg-white/95 p-5 text-center shadow-xl">
                  <h3 className="font-semibold text-neutral-900">This assembly is not loaded yet</h3>
                  <p className="mt-1 text-sm text-neutral-600">
                    Loading it asks Onshape for a 3D export. That uses about 3 API calls from your yearly quota.
                  </p>
                  {isOwner ? (
                    <button className="btn-solid mt-4" onClick={manualSync} disabled={!!pending}>
                      {pending ? "Another export is running…" : "Load this assembly"}
                    </button>
                  ) : (
                    <p className="mt-3 text-xs text-neutral-500">Only the project owner can load assemblies, since it uses the project&apos;s Onshape API budget. Members can still upload a .glb.</p>
                  )}
                  {syncMsg && <p className="mt-2 text-xs text-neutral-500">{syncMsg}</p>}
                </div>
              </div>
            )}
            <div className="absolute right-3 top-3 z-10 flex items-center gap-2">
              {syncMsg && <span className="rounded-md bg-white/95 px-2 py-1 text-xs text-neutral-600 shadow">{syncMsg}</span>}
              <label className="flex items-center gap-1 rounded-md bg-black/40 px-3 py-1.5 text-xs text-white backdrop-blur">
                <input type="checkbox" checked={zUp} onChange={(e) => setZUp(e.target.checked)} /> Z up
              </label>
              {!isViewer && (
                <label className="btn cursor-pointer bg-white/95 py-1.5" title="Add a model by hand, with no Onshape API call. In Onshape: right-click the assembly tab, Export, format GLTF, .glb">
                  {<Upload className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />}{uploading ? "Uploading…" : "Upload .glb"}
                  <input type="file" accept=".glb,model/gltf-binary" className="hidden" disabled={uploading}
                    onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) uploadModel(f); }} />
                </label>
              )}
              {link && isOwner && <button className="btn-solid py-1.5" onClick={manualSync} disabled={!!pending}><RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> Update now</button>}
            </div>
            <ModelViewer
              url={shownSnap ? modelUrl : null}
              pins={pinnedRoots}
              selectedNoteId={selectedNoteId}
              onSelectNote={selectNote}
              pinMode={pinMode}
              pendingPin={pendingPin}
              onPlacePin={(p, part) => {
                setPendingPin(p);
                setPendingPart(part);
                setPinMode(false);
              }}
              handleRef={viewerRef}
              zUp={zUp}
              onReady={clearModelStatus}
            />
          </div>
          <Timeline
            snapshots={ready}
            selectedId={shownSnapId}
            followLatest={followLatest}
            onSelect={(id) => {
              setFollowLatest(id === ready.at(-1)?.id);
              setSelectedSnapId(id);
            }}
            onFollowLatest={() => setFollowLatest(true)}
          />
        </section>

        {/* Sağ: notlar */}
        <aside className="card flex h-[60vh] w-full shrink-0 flex-col overflow-hidden xl:h-auto xl:w-96">
          <NotesPanel
            teamId={team.id}
            userId={session.user.id}
            userName={displayNameOf(session)}
            isOwner={isOwner}
            notes={notes}
            memberNames={members.map((m) => m.display_name)}
            people={members.filter((m) => m.role !== "viewer").map((m) => ({ id: m.user_id, name: m.display_name }))}
            readOnly={isViewer}
            getView={() => viewerRef.current?.getView() ?? null}
            pendingPart={pendingPart}
            onOpenView={openView}
            onDeleted={(id) => setNotes((x) => x.filter((n) => n.id !== id && n.parent_id !== id))}
            pinIndex={pinIndex}
            currentSnapshotId={shownSnapId}
            selectedNoteId={selectedNoteId}
            onSelectNote={selectNote}
            pinMode={pinMode}
            setPinMode={setPinMode}
            pendingPin={pendingPin}
            clearPendingPin={() => { setPendingPin(null); setPendingPart(null); }}
          />
        </aside>
      </div>

      {showSettings && <OnshapeSettings team={team} link={link} onClose={() => setShowSettings(false)} />}
      {showShare && (
        <ShareDialog teamId={team.id} token={team.share_token ?? null} onClose={() => setShowShare(false)}
          onChange={(share_token) => setTeam((t) => (t ? { ...t, share_token } : t))} />
      )}
    </div>
  );
}

/** Placeholder with the real layout while the project loads */
export function WorkspaceSkeleton({ staticBar = false }: { staticBar?: boolean }) {
  const bar = "animate-pulse rounded bg-neutral-200";
  return (
    <div className="flex h-screen flex-col">
      {staticBar ? <div className="h-14 border-b border-neutral-200 bg-white" /> : <TopBar />}
      <div className="flex min-h-0 flex-1 flex-col gap-3 p-3 xl:flex-row">
        <aside className="card hidden w-72 shrink-0 flex-col overflow-hidden xl:flex">
          <div className="space-y-3 border-b-2 border-[var(--accent)] bg-neutral-900 p-4">
            <div className="flex gap-3">
              <div className="h-12 w-12 animate-pulse rounded-lg bg-white/10" />
              <div className="flex-1 space-y-2 pt-1"><div className="h-4 w-3/4 animate-pulse rounded bg-white/15" /><div className="h-3 w-1/2 animate-pulse rounded bg-white/10" /></div>
            </div>
            <div className="h-9 animate-pulse rounded-lg bg-white/10" />
          </div>
          <div className="space-y-4 p-4">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center gap-3"><div className="h-8 w-8 animate-pulse rounded-full bg-neutral-200" /><div className="flex-1 space-y-1.5"><div className={`h-3 w-2/3 ${bar}`} /><div className={`h-2.5 w-1/3 ${bar}`} /></div></div>
            ))}
          </div>
        </aside>
        <section className="card relative flex min-h-[50vh] flex-1 items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_at_top,#62656b_0%,#3a3c41_50%,#1c1d20_100%)]">
          <div className="flex items-center gap-2 rounded-full bg-white/95 px-4 py-1.5 text-sm font-medium text-neutral-700 shadow-lg">
            <span className="h-3 w-3 animate-spin rounded-full border-2 border-neutral-800 border-t-transparent" />
            Opening project…
          </div>
        </section>
        <aside className="card hidden w-80 shrink-0 flex-col gap-3 p-3 xl:flex">
          <div className={`h-4 w-1/3 ${bar}`} />
          <div className="h-20 animate-pulse rounded-lg bg-neutral-100" />
          {[0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-lg bg-neutral-100" />)}
        </aside>
      </div>
    </div>
  );
}

/** Strip above the model: what still needs work, and a quick way to pin a new note */
function WorkBar({ notes, userId, canWrite, pinMode, onPin }: { notes: Note[]; userId: string; canWrite: boolean; pinMode: boolean; onPin: () => void }) {
  const open = notes.filter((n) => !n.parent_id && !n.resolved);
  const done = notes.filter((n) => !n.parent_id && n.resolved).length;
  const q = open.filter((n) => n.kind === "question").length;
  const sg = open.filter((n) => n.kind === "suggestion").length;
  const urgent = open.filter((n) => n.priority === "high" || n.priority === "critical").length;
  const mine = open.filter((n) => n.assignee_id === userId).length;
  const total = open.length + done;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-neutral-200 bg-neutral-50 px-3 py-2 text-xs">
      <span className="flex items-center gap-1.5 font-semibold text-neutral-900">
        <span className={`h-2 w-2 rounded-full ${open.length ? "bg-amber-500" : "bg-[var(--accent)]"}`} />
        {open.length ? `${open.length} open ${open.length === 1 ? "item" : "items"} to work on` : "Nothing open, all caught up"}
      </span>
      {q > 0 && <span className="text-neutral-600">{q} question{q > 1 ? "s" : ""}</span>}
      {sg > 0 && <span className="text-neutral-600">{sg} suggestion{sg > 1 ? "s" : ""}</span>}
      {urgent > 0 && <span className="font-medium text-red-600">{urgent} high priority</span>}
      {mine > 0 && <span className="rounded-full bg-[#4aff28]/40 px-2 py-0.5 font-medium text-neutral-900">{mine} assigned to you</span>}
      {total > 0 && (
        <span className="flex items-center gap-1.5 text-neutral-500">
          <span className="h-1.5 w-16 overflow-hidden rounded-full bg-neutral-200">
            <span className="block h-full bg-[var(--accent)]" style={{ width: `${Math.round((done / total) * 100)}%` }} />
          </span>
          {done}/{total} resolved
        </span>
      )}
      {canWrite && (
        <button onClick={onPin}
          className={`ml-auto inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-semibold transition ${pinMode ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 bg-white text-neutral-800 hover:border-neutral-400"}`}>
          {!pinMode && <MapPin className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />}{pinMode ? "Click the model… (cancel)" : "Mark something to fix"}
        </button>
      )}
    </div>
  );
}
