"use client";
import { Check } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { TopBar } from "@/components/TopBar";
import { timeAgo } from "@/lib/types";

const ModelViewer = dynamic(() => import("@/components/workspace/ModelViewer"), { ssr: false });

type Demo = { team: { name: string; number: number | null }; document: string | null; updatedAt: string | null; url: string; gz: boolean };

const TRY = [
  ["Rotate", "Left-drag to orbit around the robot"],
  ["Pan", "Right-drag or two-finger drag"],
  ["Zoom", "Scroll or pinch to look at a single part"],
];

const IN_PROJECT = [
  "Pin notes, questions and suggestions to a part",
  "Reply, @mention teammates and resolve issues",
  "See who edited what in Onshape",
  "Switch between every assembly in the document",
  "Step back through recent versions",
];

export default function DemoPage() {
  const [demo, setDemo] = useState<Demo | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>("Loading the demo robot…");

  useEffect(() => {
    let revoke: string | null = null;
    (async () => {
      const res = await fetch("/api/demo");
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? "Demo is not available");
      setDemo(d);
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
    })().catch((e) => setStatus((e as Error).message));
    return () => {
      if (revoke) URL.revokeObjectURL(revoke);
    };
  }, []);
  const onReady = useCallback(() => setStatus(null), []);

  return (
    <div className="flex h-screen flex-col bg-neutral-100">
      <TopBar />
      <div className="flex items-center gap-3 border-b border-neutral-800 bg-neutral-900 px-4 py-2 text-sm text-neutral-300">
        <span className="rounded-full bg-[var(--accent)] px-2 py-0.5 text-xs font-bold text-neutral-950">LIVE DEMO</span>
        <span className="truncate">
          {demo ? <>The real robot of <b className="text-white">{demo.team.name}</b>{demo.team.number ? ` (FRC #${demo.team.number})` : ""}, straight from Onshape. Read-only.</> : "A real team robot, straight from Onshape. Read-only."}
        </span>
        <Link href="/login?mode=signup" className="btn-primary ml-auto hidden shrink-0 py-1 text-xs sm:inline-flex">Create your own project</Link>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 p-3 lg:flex-row">
        <section className="card relative min-h-[55vh] flex-1 overflow-hidden">
          {status && (
            <div className="absolute left-1/2 top-3 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full bg-white/95 px-4 py-1.5 text-sm font-medium text-neutral-700 shadow-lg ring-1 ring-neutral-200">
              <span className="h-3 w-3 animate-spin rounded-full border-2 border-neutral-800 border-t-transparent" />
              {status}
            </div>
          )}
          <ModelViewer url={url} pins={[]} selectedNoteId={null} onSelectNote={() => {}} pinMode={false}
            onPlacePin={() => {}} zUp={false} onReady={onReady} emptyText={null} />
          {demo?.updatedAt && (
            <div className="absolute left-3 top-3 z-10 rounded-full bg-black/50 px-3 py-1 text-xs text-white backdrop-blur">
              {demo.document ? `${demo.document} · ` : ""}updated {timeAgo(demo.updatedAt)}
            </div>
          )}
        </section>
        <aside className="card flex w-full shrink-0 flex-col gap-5 overflow-y-auto p-5 lg:w-80">
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Try it yourself</h1>
            <ul className="mt-3 space-y-2 text-sm">
              {TRY.map(([k, v]) => (
                <li key={k} className="flex gap-3"><span className="w-14 shrink-0 font-semibold text-neutral-900">{k}</span><span className="text-neutral-600">{v}</span></li>
              ))}
            </ul>
          </div>
          <div className="border-t border-neutral-200 pt-5">
            <h2 className="font-semibold">In your own project you can also</h2>
            <ul className="mt-3 space-y-2 text-sm text-neutral-700">
              {IN_PROJECT.map((t) => (
                <li key={t} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-ink)]" strokeWidth={2} aria-hidden />{t}</li>
              ))}
            </ul>
          </div>
          <div className="mt-auto rounded-xl bg-neutral-900 p-4 text-white">
            <p className="font-semibold">Bring your own robot</p>
            <p className="mt-1 text-sm text-neutral-400">Connect an Onshape assembly in about five minutes. Free.</p>
            <Link href="/login?mode=signup" className="btn-primary mt-3 w-full justify-center">Get started free</Link>
            <Link href="/#how" className="mt-2 block text-center text-xs text-neutral-400 hover:text-white">See the setup guide</Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
