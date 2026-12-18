"use client";
import { Cog, MapPin, MessageSquare } from "lucide-react";
import type { JointSettings } from "@/lib/joint-pose";
import type { Kinematics } from "@/lib/kinematics";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TeamLogo } from "@/components/TeamLogo";
import { TopBar } from "@/components/TopBar";
import type { ViewerHandle } from "@/components/workspace/ModelViewer";
import { KIND_COLOR, KIND_LABEL, PRIORITY_LABEL, PRIORITY_STYLE, timeAgo, type Note } from "@/lib/types";

const ModelViewer = dynamic(() => import("@/components/workspace/ModelViewer"), { ssr: false });

type Shared = {
  team: { name: string; number: number | null; logo_url: string | null };
  kinematics?: Kinematics | null;
  jointSettings?: JointSettings | null;
  document: string | null;
  updatedAt: string | null;
  url: string | null;
  gz: boolean;
  notes: Note[];
};

/** Public, read-only view of a project opened with the owner's share link */
export function SharedView() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<Shared | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>("Loading the project…");
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [showResolved, setShowResolved] = useState(false);
  const viewer = useRef<ViewerHandle | null>(null);

  useEffect(() => {
    let revoke: string | null = null;
    (async () => {
      const res = await fetch(`/api/view/${token}`);
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? "This link does not work");
      setData(d);
      if (d.team?.name) document.title = `${d.team.name} · CadOn`;
      if (!d.url) return setStatus(null);
      let u: string = d.url;
      if (d.gz) {
        setStatus("Downloading the model…");
        const r = await fetch(u);
        if (!r.ok || !r.body) throw new Error(`Download failed (${r.status})`);
        const blob = await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).blob();
        u = revoke = URL.createObjectURL(new Blob([blob], { type: "model/gltf-binary" }));
      }
      setStatus("Preparing 3D view…");
      setUrl(u);
    })().catch((e) => {
      setStatus(null);
      setError((e as Error).message);
    });
    return () => {
      if (revoke) URL.revokeObjectURL(revoke);
    };
  }, [token]);
  const onReady = useCallback(() => setStatus(null), []);

  const roots = useMemo(() => (data?.notes ?? []).filter((n) => !n.parent_id), [data]);
  const replies = useMemo(() => {
    const m = new Map<string, Note[]>();
    for (const n of data?.notes ?? []) if (n.parent_id) m.set(n.parent_id, [...(m.get(n.parent_id) ?? []), n]);
    return m;
  }, [data]);
  const pins = useMemo(() => roots.filter((n) => n.position), [roots]);
  const shown = roots.filter((n) => showResolved || !n.resolved).reverse();

  const select = useCallback((id: string | null) => {
    setSelected(id);
    const n = roots.find((x) => x.id === id);
    if (n?.part_name) viewer.current?.focusPart(n.part_name);
    if (n?.camera) viewer.current?.setView(n.camera);
  }, [roots]);

  if (error) {
    return (
      <div className="min-h-full">
        <TopBar />
        <div className="mx-auto max-w-md px-6 py-20 text-center">
          <h1 className="text-2xl font-semibold tracking-tight">Can&apos;t open this link</h1>
          <p className="mt-2 text-neutral-600">{error}</p>
          <Link href="/" className="btn-primary mt-6 inline-flex">Go to CadOn</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-neutral-100">
      <TopBar />
      <div className="flex items-center gap-3 border-b border-neutral-800 bg-neutral-900 px-4 py-2 text-sm text-neutral-300">
        {data && <TeamLogo name={data.team.name} url={data.team.logo_url} size={28} />}
        <span className="truncate">
          {data ? <><b className="text-white">{data.team.name}</b>{data.team.number ? ` · Team #${data.team.number}` : ""}{data.document ? ` · ${data.document}` : ""}</> : "Shared project"}
        </span>
        <span className="ml-auto shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-xs">Read-only</span>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 p-3 lg:flex-row">
        <section className="card relative min-h-[55vh] flex-1 overflow-hidden">
          {status && (
            <div className="absolute left-1/2 top-3 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full bg-white/95 px-4 py-1.5 text-sm font-medium text-neutral-700 shadow-lg ring-1 ring-neutral-200">
              <span className="h-3 w-3 animate-spin rounded-full border-2 border-neutral-800 border-t-transparent" />
              {status}
            </div>
          )}
          <ModelViewer url={url} pins={pins} selectedNoteId={selected} onSelectNote={select} pinMode={false}
            onPlacePin={() => {}} zUp={false} onReady={onReady} handleRef={viewer} kinematics={data?.kinematics} jointSettings={data?.jointSettings}
            emptyText={data && !data.url ? "This project has no 3D model yet." : null} />
          {data?.updatedAt && (
            <div className="absolute left-3 top-3 z-10 rounded-full bg-black/50 px-3 py-1 text-xs text-white backdrop-blur">
              Updated {timeAgo(data.updatedAt)}
            </div>
          )}
        </section>
        <aside className="card flex h-[50vh] w-full shrink-0 flex-col overflow-hidden lg:h-auto lg:w-80">
          <div className="flex items-center justify-between border-b border-neutral-200 bg-neutral-50 p-3">
            <h2 className="text-[13px] font-semibold tracking-tight text-neutral-900">Team notes</h2>
            <label className="flex items-center gap-1 text-xs text-neutral-500">
              <input type="checkbox" checked={showResolved} onChange={(e) => setShowResolved(e.target.checked)} /> Show resolved
            </label>
          </div>
          <ul className="flex-1 space-y-2 overflow-y-auto p-3">
            {shown.length === 0 && <li className="p-5 text-center text-sm text-neutral-400">No open notes.</li>}
            {shown.map((n) => {
              const color = KIND_COLOR[n.kind];
              const pinNo = pins.findIndex((x) => x.id === n.id) + 1;
              return (
                <li key={n.id} onClick={() => select(selected === n.id ? null : n.id)}
                  className={`cursor-pointer rounded-xl border bg-white p-3 text-sm shadow-sm ${selected === n.id ? "border-[var(--accent-ink)] ring-4 ring-[#4aff28]/20" : "border-neutral-200"}`}
                  style={{ borderLeft: `4px solid ${color}` }}>
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="font-semibold text-neutral-900">{n.author_name}</span>
                    <span className="text-neutral-400">· {timeAgo(n.created_at)}</span>
                    <span className="ml-auto rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ background: `${color}22`, color }}>{KIND_LABEL[n.kind]}</span>
                  </div>
                  <p className={`mt-1.5 whitespace-pre-wrap break-words ${n.resolved ? "text-neutral-400 line-through" : "text-neutral-800"}`}>{n.body}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                    {pinNo > 0 && <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-neutral-600"><span className="inline-flex items-center gap-1 align-middle"><MapPin className="h-3 w-3" strokeWidth={1.75} aria-hidden />Pin {pinNo}</span></span>}
                    {n.part_name && <span className="max-w-full truncate rounded-full bg-neutral-100 px-2 py-0.5 text-neutral-600"><span className="inline-flex max-w-full items-center gap-1 align-middle"><Cog className="h-3 w-3" strokeWidth={1.75} aria-hidden /><span className="truncate">{n.part_name}</span></span></span>}
                    {n.priority && <span className={`rounded-full px-2 py-0.5 font-semibold ${PRIORITY_STYLE[n.priority]}`}>{PRIORITY_LABEL[n.priority]}</span>}
                    {(replies.get(n.id)?.length ?? 0) > 0 && <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-neutral-600"><span className="inline-flex items-center gap-1 align-middle"><MessageSquare className="h-3 w-3" strokeWidth={1.75} aria-hidden />{replies.get(n.id)!.length}</span></span>}
                  </div>
                  {selected === n.id && (replies.get(n.id) ?? []).map((r) => (
                    <div key={r.id} className="mt-2 border-t border-neutral-100 pt-2 text-xs">
                      <span className="font-semibold text-neutral-800">{r.author_name}</span>{" "}
                      <span className="text-neutral-400">{timeAgo(r.created_at)}</span>
                      <p className="whitespace-pre-wrap break-words text-neutral-700">{r.body}</p>
                    </div>
                  ))}
                </li>
              );
            })}
          </ul>
          <div className="border-t border-neutral-200 p-3 text-center text-xs text-neutral-500">
            Made with <Link href="/" className="font-semibold text-neutral-800 hover:underline">CadOn</Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
