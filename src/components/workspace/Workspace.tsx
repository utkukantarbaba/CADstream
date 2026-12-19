"use client";
import { ArrowUpRight, ChevronLeft, ChevronRight, Link2, MessageSquarePlus, Plug, RefreshCw, Settings, Upload } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ensureSchema } from "@/lib/ensure-schema";
import { makePreview } from "@/lib/preview-image";
import { apiFetch, supabase } from "@/lib/supabase/browser";
import { timeAgo, type Assembly, type Note, type OnshapeLink, type Role, type Snapshot, type Team, type Vec3 } from "@/lib/types";
import type { ViewerHandle } from "./ModelViewer";
import { ShareDialog } from "./ShareDialog";
import { ActivityTab, TeamTab, type PanelMember } from "./SideTabs";
import { TeamLogo } from "@/components/TeamLogo";
import { LogoMark } from "@/components/Logo";
import { ProfileMenu, UserAvatar } from "@/components/ProfileMenu";
import { usageOf } from "@/lib/quota-core";
import { ProjectSwitcher, TopBar } from "@/components/TopBar";
import { displayNameOf, useSession } from "@/lib/useSession";
import { NotesPanel } from "./NotesPanel";
import { OnshapeSettings } from "./OnshapeSettings";
import { Timeline } from "./Timeline";

const ModelViewer = dynamic(() => import("./ModelViewer"), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-neutral-500">Loading 3D viewer…</div>,
});

const AUTO_MIN = Number(process.env.NEXT_PUBLIC_AUTO_SYNC_MIN_MINUTES ?? 1440);

type Member = PanelMember;
type SideTab = "notes" | "activity" | "team";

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
  // The community the project belongs to, shown before the project name
  const [community, setCommunity] = useState<{ name: string; slug: string; logo_url: string | null } | null>(null);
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
  const [tab, setTab] = useState<SideTab>("notes");
  const [memberErr, setMemberErr] = useState<string | null>(null);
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
    void ensureSchema();
  }, []);
  useEffect(() => {
    if (!team?.community_id) return;
    supabase().from("communities").select("name, slug, logo_url").eq("id", team.community_id).maybeSingle()
      .then(({ data }) => setCommunity(data ?? null));
  }, [team?.community_id]);

  // Browser tab shows the project name
  useEffect(() => {
    if (team) document.title = `${team.name} · CadOn`;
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
        sb.from("team_members").select("*").eq("team_id", t.id).order("joined_at"),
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

  // The first time someone opens the newest model, save a small picture of it for the project cards.
  // It is made in the browser from the 3D view, so it costs no Onshape API calls.
  const previewTried = useRef<string | null>(null);
  const latestId = ready.at(-1)?.id ?? null;
  const onViewerReady = useCallback(() => {
    clearModelStatus();
    const t = team;
    const snapId = shownSnap?.id;
    if (!t || !snapId || snapId !== latestId || role === "viewer") return;
    // "preview-v2-": pictures with edge lines; older ones are made again
    if ((t.preview_snapshot === snapId && t.preview_url?.includes("preview-v2-")) || previewTried.current === snapId) return;
    previewTried.current = snapId;
    // Let the camera finish framing the model first
    setTimeout(async () => {
      try {
        const png = await viewerRef.current?.capturePreview();
        const image = png ? await makePreview(png) : null;
        if (!image) return;
        const r = await apiFetch(`/api/teams/${t.id}/preview`, { method: "POST", body: JSON.stringify({ image, snapshot: snapId }) });
        if (r?.preview_url) setTeam((cur) => (cur ? { ...cur, preview_url: r.preview_url, preview_snapshot: snapId } : cur));
      } catch {
        // Not important: the cards keep the old picture
      }
    }, 1800);
  }, [clearModelStatus, team, shownSnap?.id, latestId, role]);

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
    const snapTeam = shownSnap.team_id;
    (async () => {
      // The server signs the link (the file may be on Cloudflare R2 or in Supabase Storage)
      const signed = await apiFetch(`/api/teams/${snapTeam}/model?snap=${encodeURIComponent(id)}`);
      let url: string = signed.url;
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
  }, [shownSnap?.id, shownSnap?.storage_path, shownSnap?.team_id]);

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
      if (start.url) {
        // Straight to Cloudflare R2
        const put = await fetch(start.url, { method: "PUT", body: file, headers: { "Content-Type": "model/gltf-binary" } });
        if (!put.ok) throw new Error(`Upload failed (${put.status})`);
      } else {
        const { error } = await supabase().storage.from("models").uploadToSignedUrl(start.path, start.token, file, { contentType: "model/gltf-binary" });
        if (error) throw error;
      }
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
    if (id) setTab("notes");
    const n = id ? notes.find((x) => x.id === id) : null;
    if (n && (n.camera || n.part_name)) openView(n);
  }, [notes, openView]);

  const changeRole = useCallback(async (userId: string, next: Role | "remove") => {
    if (!team) return;
    setMemberErr(null);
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

  const upToDate = !!link && !isError && !pending && !link.has_pending_changes;
  const modelShort = !link ? "Not connected" : isError ? "Error" : pending ? "Updating…" : link.has_pending_changes ? "Changes waiting" : link.last_export_at ? `Up to date · ${timeAgo(link.last_export_at)}` : "Connected";
  const modelTone = isError ? "text-red-600" : upToDate ? "text-[var(--accent-ink)]" : link ? "text-amber-700" : "text-neutral-500";
  const modelDot = isError ? "bg-red-500" : pending ? "animate-pulse bg-amber-500" : link?.has_pending_changes ? "bg-amber-500" : link ? "bg-[var(--accent)]" : "bg-neutral-300";
  const longStatus = isError ? `Onshape error: ${link?.last_error?.slice(0, 140)}` : !upToDate && link ? status : null;
  const sortedMembers = [...members].sort((a, b) => Number(online.has(b.user_id)) - Number(online.has(a.user_id)));
  const onlineCount = members.filter((m) => online.has(m.user_id)).length;
  // Open notes in list order, for the ‹ › stepper on the model
  const openRoots = notes.filter((n) => !n.parent_id && !n.resolved).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const stepIdx = openRoots.findIndex((n) => n.id === selectedNoteId);
  const step = (d: number) => {
    if (!openRoots.length) return;
    const next = stepIdx < 0 ? (d > 0 ? 0 : openRoots.length - 1) : (stepIdx + d + openRoots.length) % openRoots.length;
    selectNote(openRoots[next].id);
  };
  const api = link && !isViewer ? usageOf(link) : null;
  const apiPct = api ? Math.min(100, Math.round((api.used / api.budget) * 100)) : 0;
  const kv = "text-[10.5px] leading-tight text-neutral-500";
  const tabBtn = (t: SideTab, label: string) => (
    <button key={t} onClick={() => setTab(t)}
      className={`-mb-px border-b-2 px-2.5 py-2.5 text-[13px] font-semibold transition ${tab === t ? "border-neutral-900 text-neutral-900" : "border-transparent text-neutral-500 hover:text-neutral-800"}`}>
      {label}
    </button>
  );

  return (
    <div className="ws flex h-screen flex-col">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-neutral-200 bg-white px-3 sm:px-4">
        <Link href="/" className="flex shrink-0 items-center gap-2" title="Home">
          <LogoMark size={28} />
          <span className="hidden font-display text-base font-semibold tracking-tight text-neutral-900 2xl:inline">Cad<span className="text-[var(--accent-ink)]">On</span></span>
        </Link>
        {community && team.community_id && (
          <>
            <Link href={`/c/${community.slug}`} title="Open the community" className="hidden min-w-0 max-w-40 shrink-0 items-center gap-1.5 text-[13px] font-medium text-neutral-500 hover:text-neutral-900 md:flex">
              {community.logo_url && <TeamLogo name={community.name} url={community.logo_url} size={20} className="rounded" />}
              <span className="truncate">{community.name}</span>
            </Link>
            <span className="hidden text-neutral-300 md:block">/</span>
          </>
        )}
        <ProjectSwitcher current={{ name: team.name, slug: team.slug, logo_url: team.logo_url }} />
        <span className="hidden h-7 w-px shrink-0 bg-neutral-200 lg:block" />
        <div className="hidden min-w-0 items-center gap-5 lg:flex">
          {link?.document_url && (
            <a href={link.document_url} target="_blank" rel="noreferrer" title="Open the document in Onshape" className="group min-w-0 max-w-48">
              <div className={kv}>Onshape</div>
              <div className="flex items-center gap-1 truncate text-[13px] font-semibold text-neutral-900 group-hover:underline">
                <span className="truncate">{link.document_name?.split(" / ")[0] || "Open document"}</span>
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-neutral-500" strokeWidth={1.75} aria-hidden />
              </div>
            </a>
          )}
          {link && assemblies.length > 0 && (
            <div className="min-w-0">
              <div className={kv}>Assembly</div>
              <div className="flex items-center gap-1">
                <select className="max-w-44 cursor-pointer truncate bg-transparent text-[13px] font-semibold text-neutral-900 outline-none [&>option]:bg-white [&>option]:text-neutral-900"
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
                  <button className="rounded p-0.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-800 disabled:opacity-50"
                    title="Refresh the assembly list from Onshape (1 API call)" onClick={refreshAssemblies} disabled={refreshingList} aria-label="Refresh assembly list">
                    <RefreshCw className={`h-3 w-3 ${refreshingList ? "animate-spin" : ""}`} strokeWidth={1.75} aria-hidden />
                  </button>
                )}
              </div>
            </div>
          )}
          <div className="min-w-0" title={isError ? link?.last_error ?? "" : status}>
            <div className={kv}>Model</div>
            <div className={`flex items-center gap-1.5 whitespace-nowrap text-[13px] font-semibold ${modelTone}`}>
              <span className={`h-2 w-2 shrink-0 rounded-full ${modelDot}`} />{modelShort}
            </div>
          </div>
          {api && (
            <div className="hidden w-28 xl:block" title={`Planned Onshape API budget for this project until ${api.windowEnd}. Automatic updates follow the pace of the year; Update now can use the rest. Uploading a .glb uses no calls.`}>
              <div className={kv}>API this year</div>
              <div className={`text-[13px] font-semibold tabular-nums ${apiPct >= 90 ? "text-red-600" : "text-neutral-900"}`}>{api.used} / {api.budget}</div>
              <div className="mt-0.5 h-[3px] overflow-hidden rounded-full bg-neutral-200">
                <div className={`h-full ${apiPct >= 90 ? "bg-red-500" : apiPct >= 70 ? "bg-amber-400" : "bg-[var(--accent-ink)]"}`} style={{ width: `${Math.max(apiPct, 2)}%` }} />
              </div>
            </div>
          )}
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-2">
          <button className="hidden items-center gap-2 rounded-md px-1.5 py-1 hover:bg-neutral-100 md:flex" onClick={() => setTab("team")} title="Who is in this project">
            <span className="flex pl-1.5">
              {sortedMembers.slice(0, 4).map((m) => (
                <span key={m.user_id} title={m.display_name} className={`-ml-1.5 rounded-full border-2 border-white ${online.has(m.user_id) ? "" : "opacity-50"}`}>
                  <UserAvatar name={m.display_name} url={m.avatar_url} size={24} />
                </span>
              ))}
            </span>
            <span className="text-xs text-neutral-500">{onlineCount} online</span>
          </button>
          {isOwner && (
            <button className="btn hidden py-1.5 text-xs md:inline-flex" onClick={() => setShowShare(true)} title="A read-only link for mentors, sponsors or judges">
              <Link2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> Share
            </button>
          )}
          {!isViewer && (
            <label className="btn hidden cursor-pointer py-1.5 text-xs sm:inline-flex" title="Add a model by hand, with no Onshape API call. In Onshape: right-click the assembly tab, Export, format GLTF, .glb">
              <Upload className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />{uploading ? "Uploading…" : "Upload .glb"}
              <input type="file" accept=".glb,model/gltf-binary" className="hidden" disabled={uploading}
                onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) uploadModel(f); }} />
            </label>
          )}
          {link && isOwner && (
            <button className="btn-solid py-1.5 text-xs" onClick={manualSync} disabled={!!pending} title="Ask Onshape for the latest model now (about 4 API calls)">
              <RefreshCw className={`h-3.5 w-3.5 ${pending ? "animate-spin" : ""}`} strokeWidth={1.75} aria-hidden /> {pending ? "Updating…" : "Update now"}
            </button>
          )}
          {isOwner && !link && (
            <button className="btn-primary py-1.5 text-xs" onClick={() => setShowSettings(true)} title="Link this project to your Onshape document">
              <Plug className="h-3.5 w-3.5" strokeWidth={2} aria-hidden /> Connect Onshape
            </button>
          )}
          {isOwner && link && (
            <button className="btn py-1.5 text-xs" onClick={() => setShowSettings(true)} title="Onshape settings: document, API keys, assemblies">
              <Settings className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> Onshape
            </button>
          )}
          <span className="mx-0.5 hidden h-6 w-px bg-neutral-200 sm:block" />
          <ProfileMenu session={session} />
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col xl:flex-row">
        {/* Model */}
        <section className="flex min-h-[60vh] min-w-0 flex-1 flex-col">
          <div className="ws-keep relative min-h-0 flex-1">
            {latestFailed && !pending && (
              <div className="absolute inset-x-0 top-0 z-20 bg-red-50 px-4 py-1.5 text-xs text-red-700">Last update failed: {latestFailed.error}</div>
            )}
            {modelStatus && (
              <div className="absolute left-1/2 top-3 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full bg-white/95 px-4 py-1.5 text-sm font-medium text-neutral-700 shadow-lg ring-1 ring-neutral-200">
                <span className="h-3 w-3 animate-spin rounded-full border-2 border-neutral-800 border-t-transparent" />
                {modelStatus}
              </div>
            )}
            {openRoots.length > 0 && (
              <div className="absolute left-3 top-3 z-10 flex items-center gap-1 rounded-lg bg-neutral-950/75 py-1 pl-3 pr-1 text-xs text-neutral-300 shadow-lg ring-1 ring-white/10 backdrop-blur-md">
                <span className="mr-1 whitespace-nowrap">Note <b className="text-white">{stepIdx >= 0 ? stepIdx + 1 : "–"}</b> of {openRoots.length}</span>
                <button className="flex h-7 w-7 items-center justify-center rounded-md bg-white/10 text-white hover:bg-white/20" onClick={() => step(-1)} aria-label="Previous note" title="Previous open note"><ChevronLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden /></button>
                <button className="flex h-7 w-7 items-center justify-center rounded-md bg-white/10 text-white hover:bg-white/20" onClick={() => step(1)} aria-label="Next note" title="Next open note"><ChevronRight className="h-4 w-4" strokeWidth={1.75} aria-hidden /></button>
              </div>
            )}
            {!link && !shownSnap && (
              <div className="absolute inset-0 z-10 flex items-center justify-center p-6">
                <div className="max-w-md rounded-xl bg-white/95 p-6 text-center shadow-xl">
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-fg)]">
                    <Plug className="h-5 w-5" strokeWidth={2} aria-hidden />
                  </div>
                  <h3 className="mt-3 text-lg font-semibold text-neutral-900">
                    {isOwner ? "Connect Onshape to see your robot" : "Onshape is not connected yet"}
                  </h3>
                  <p className="mt-1 text-sm text-neutral-600">
                    {isOwner
                      ? "Link your Onshape document and the assembly shows up here in 3D, and updates as your team adds parts."
                      : "The robot will appear here once the project owner connects Onshape."}
                  </p>
                  {isOwner ? (
                    <button className="btn-primary mt-4" onClick={() => setShowSettings(true)}>
                      <Plug className="h-4 w-4" strokeWidth={2} aria-hidden /> Connect Onshape
                    </button>
                  ) : null}
                  {!isViewer && (
                    <p className="mt-3 text-xs text-neutral-500">No Onshape access? You can also use Upload .glb at the top.</p>
                  )}
                </div>
              </div>
            )}
            {link && ready.length === 0 && !elPending && (
              <div className="absolute inset-0 z-10 flex items-center justify-center p-6">
                <div className="max-w-sm rounded-xl bg-white/95 p-5 text-center shadow-xl">
                  <h3 className="font-semibold text-neutral-900">This assembly is not loaded yet</h3>
                  <p className="mt-1 text-sm text-neutral-600">
                    Loading it asks Onshape for a 3D export. That uses about 4 API calls from your yearly quota.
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
            <div className="absolute right-3 top-3 z-10 flex max-w-[60%] items-center gap-2">
              {(syncMsg || longStatus) && (
                <span className={`truncate rounded-md px-2.5 py-1.5 text-xs shadow ${isError ? "bg-red-50 text-red-700" : "bg-white/95 text-neutral-700"}`} title={syncMsg ?? longStatus ?? ""}>
                  {syncMsg ?? longStatus}
                </span>
              )}
              <label className="flex shrink-0 items-center gap-1 rounded-md bg-black/40 px-2.5 py-1.5 text-xs text-white backdrop-blur" title="Turn on if the model lies on its side">
                <input type="checkbox" checked={zUp} onChange={(e) => setZUp(e.target.checked)} /> Z up
              </label>
            </div>
            <ModelViewer
              url={shownSnap ? modelUrl : null}
              emptyText={!link ? null : undefined}
              pins={pinnedRoots}
              selectedNoteId={selectedNoteId}
              onSelectNote={selectNote}
              pinMode={pinMode}
              pendingPin={pendingPin}
              onPlacePin={(p, part) => {
                setPendingPin(p);
                setPendingPart(part);
                setPinMode(false);
                setTab("notes");
                setSelectedNoteId(null);
                setTimeout(() => document.getElementById("new-note")?.focus(), 50);
              }}
              handleRef={viewerRef}
              zUp={zUp}
              onReady={onViewerReady}
              kinematics={shownSnap?.kinematics ?? null}
              onLoadJoints={isOwner && link && shownSnap && !shownSnap.kinematics && shownSnap.label !== "Uploaded file" ? async () => {
                const snapId = shownSnap.id;
                const r = await apiFetch(`/api/teams/${team.id}/joints`, { method: "POST", body: JSON.stringify({ snap: snapId }) });
                if (r?.kinematics) setSnapshots((x) => x.map((s) => (s.id === snapId ? { ...s, kinematics: r.kinematics } : s)));
              } : undefined}
              jointSettings={team.joint_settings ?? null}
              onSaveJointSetting={isOwner ? async (id, setting) => {
                const r = await apiFetch(`/api/teams/${team.id}/joints`, { method: "PATCH", body: JSON.stringify({ id, setting }) });
                setTeam((t) => (t ? { ...t, joint_settings: r.joint_settings } : t));
              } : undefined}
              toolbarStart={!isViewer ? (
                <button onClick={() => setPinMode((v) => !v)} title="Click a spot on the model and write a note about it (P)"
                  className={`flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition ${pinMode ? "bg-white text-neutral-950" : "bg-[var(--accent)] text-neutral-950 hover:bg-[var(--accent-hover)]"}`}>
                  <MessageSquarePlus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />{pinMode ? "Cancel" : "Comment"}
                </button>
              ) : null}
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

        {/* Side panel: notes, Onshape activity, team */}
        <aside className="flex h-[75vh] w-full shrink-0 flex-col border-t border-neutral-200 bg-white xl:h-auto xl:w-[23rem] xl:border-l xl:border-t-0">
          <nav className="flex shrink-0 items-center gap-1 border-b border-neutral-200 px-2">
            {tabBtn("notes", `Notes${openRoots.length ? ` · ${openRoots.length}` : ""}`)}
            {tabBtn("activity", "Activity")}
            {tabBtn("team", `Team · ${members.length}`)}
          </nav>
          <div className={`min-h-0 flex-1 ${tab === "notes" ? "flex flex-col" : "hidden"}`}>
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
              onDeleted={(id) => { setNotes((x) => x.filter((n) => n.id !== id && n.parent_id !== id)); if (id === selectedNoteId) setSelectedNoteId(null); }}
              pinIndex={pinIndex}
              currentSnapshotId={shownSnapId}
              selectedNoteId={selectedNoteId}
              onSelectNote={selectNote}
              pinMode={pinMode}
              setPinMode={setPinMode}
              pendingPin={pendingPin}
              clearPendingPin={() => { setPendingPin(null); setPendingPart(null); }}
            />
          </div>
          {tab === "activity" && <div className="min-h-0 flex-1 overflow-y-auto"><ActivityTab edits={recentEdits} /></div>}
          {tab === "team" && (
            <div className="min-h-0 flex-1 overflow-y-auto">
              <TeamTab team={team} setTeam={setTeam} isOwner={isOwner} userId={session.user.id} members={members} online={online}
                memberErr={memberErr} changeRole={changeRole} onSettings={() => setShowSettings(true)} onShare={() => setShowShare(true)} />
            </div>
          )}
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
    <div className="ws flex h-screen flex-col">
      <div className="flex h-14 shrink-0 items-center gap-4 border-b border-neutral-200 bg-white px-4">
        <div className="h-7 w-7 animate-pulse rounded-md bg-neutral-200" />
        {!staticBar && <><div className={`h-4 w-32 ${bar}`} /><div className={`hidden h-4 w-24 lg:block ${bar}`} /><div className={`hidden h-4 w-24 lg:block ${bar}`} /></>}
      </div>
      <div className="flex min-h-0 flex-1 flex-col xl:flex-row">
        <section className="relative flex min-h-[60vh] flex-1 items-center justify-center bg-[radial-gradient(ellipse_at_top,#62656b_0%,#3a3c41_50%,#1c1d20_100%)]">
          <div className="flex items-center gap-2 rounded-full bg-white/95 px-4 py-1.5 text-sm font-medium text-neutral-700 shadow-lg">
            <span className="h-3 w-3 animate-spin rounded-full border-2 border-neutral-800 border-t-transparent" />
            Opening project…
          </div>
        </section>
        <aside className="hidden w-[23rem] shrink-0 flex-col gap-3 border-l border-neutral-200 bg-white p-4 xl:flex">
          <div className={`h-5 w-1/2 ${bar}`} />
          {[0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-lg bg-neutral-100" />)}
        </aside>
      </div>
    </div>
  );
}
