"use client";
import { ArrowUpRight, Check, Lock, MapPin, MessageSquarePlus, Trash2 } from "lucide-react";
import type { JointSettings } from "@/lib/joint-pose";
import type { Kinematics } from "@/lib/kinematics";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { LogoMark } from "@/components/Logo";
import { ProfileMenu, initialsOf } from "@/components/ProfileMenu";
import { KIND_COLOR, KIND_LABEL, type Note, type NoteKind, timeAgo, type Vec3 } from "@/lib/types";
import { useSession } from "@/lib/useSession";

const ModelViewer = dynamic(() => import("@/components/workspace/ModelViewer"), { ssr: false });

type Demo = {
  team: { name: string; number: number | null }; document: string | null; updatedAt: string | null; url: string; gz: boolean;
  kinematics?: Kinematics | null; jointSettings?: JointSettings | null; pendingChanges?: boolean;
};
type Tab = "try" | "notes" | "team";

const CONTROLS: [string, string][] = [
  ["Rotate", "Left-drag"],
  ["Pan", "Right-drag"],
  ["Zoom", "Scroll"],
  ["Pick a part", "Click it"],
  ["Fit", "F"],
  ["Measure", "M"],
  ["Edges", "E"],
];

const TOOLBAR: [string, string][] = [
  ["Comment", "Pin a note, question or suggestion on a part"],
  ["Joints", "Swing the intake and other moving parts"],
  ["Parts", "Search the parts tree, hide or isolate parts"],
  ["Section", "Cut through the robot on any axis"],
  ["Measure", "Distance between two points or parts"],
  ["Field", "Put the robot on the competition field"],
];

const IN_PROJECT = [
  "Pin notes, questions and suggestions to a part",
  "Reply, @mention teammates and resolve issues",
  "See who edited what in Onshape",
  "Switch between every assembly in the document",
  "Step back through recent versions",
];

/** Public, read-only demo laid out like a real project page: header, 3D view, side panel */
export default function DemoPage() {
  const session = useSession();
  const [demo, setDemo] = useState<Demo | null>(null);
  const [logo, setLogo] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>("Loading the demo robot…");
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<Tab>("try");
  const [hint, setHint] = useState(false);
  // Try-it notes: pinned on the robot and listed in Notes, kept only in this tab
  const [pinMode, setPinMode] = useState(false);
  const [pendingPin, setPendingPin] = useState<Vec3 | null>(null);
  const [pendingPart, setPendingPart] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [kind, setKind] = useState<NoteKind>("question");
  const [myNotes, setMyNotes] = useState<Note[]>([]);
  const [selectedNote, setSelectedNote] = useState<string | null>(null);
  const draftRef = useRef<HTMLTextAreaElement>(null);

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
    })().catch((e) => {
      setFailed(true);
      setStatus((e as Error).message);
    });
    fetch("/api/demo/team").then((r) => r.json()).then((d) => setLogo(d.logo_url ?? null)).catch(() => {});
    return () => {
      if (revoke) URL.revokeObjectURL(revoke);
    };
  }, []);
  const onReady = useCallback(() => setStatus(null), []);

  const teamName = demo?.team.name ?? "Demo team";
  const docName = demo?.document?.split(" / ")[0] ?? null;
  const kv = "text-[10.5px] leading-tight text-neutral-500";
  const modelShort = failed ? "Not available" : url && !status
    ? demo?.pendingChanges ? "Updating soon" : demo?.updatedAt ? `In sync · ${timeAgo(demo.updatedAt)}` : "Ready"
    : "Loading…";

  function post() {
    const body = draft.trim();
    if (!body || !pendingPin) return;
    const n: Note = {
      id: `demo-${Date.now()}`, team_id: "demo", author_id: "you", author_name: "You", kind, body,
      position: pendingPin, snapshot_id: null, parent_id: null, resolved: false, created_at: new Date().toISOString(),
      part_name: pendingPart,
    };
    setMyNotes((cur) => [...cur, n]);
    setSelectedNote(n.id);
    setPendingPin(null);
    setPendingPart(null);
    setDraft("");
    setHint(true);
  }
  const modelDot = failed ? "bg-red-500" : url && !status ? "bg-[var(--accent-ink)]" : "bg-amber-400";

  const tabBtn = (t: Tab, label: string) => (
    <button key={t} onClick={() => setTab(t)}
      className={`-mb-px border-b-2 px-2.5 py-2.5 text-[13px] font-semibold transition ${tab === t ? "border-neutral-900 text-neutral-900" : "border-transparent text-neutral-500 hover:text-neutral-800"}`}>
      {label}
    </button>
  );

  const teamMark = (size: "sm" | "lg") =>
    logo ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={logo} alt={`${teamName} logo`} className={`${size === "sm" ? "h-7 w-7 rounded-md" : "h-14 w-14 rounded-xl"} shrink-0 bg-white object-contain`} />
    ) : (
      <span className={`${size === "sm" ? "h-7 w-7 rounded-md text-[9px]" : "h-14 w-14 rounded-xl text-sm"} flex shrink-0 items-center justify-center bg-[#1c1d20] font-display font-bold text-[var(--accent)]`}>
        {demo?.team.number ?? initialsOf(teamName)}
      </span>
    );

  return (
    <div className="ws flex h-screen flex-col">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-neutral-200 bg-white px-3 sm:px-4">
        <Link href="/" className="flex shrink-0 items-center gap-2" title="Home">
          <LogoMark size={28} />
          <span className="hidden font-display text-base font-semibold tracking-tight text-neutral-900 sm:inline">Cad<span className="text-[var(--accent-ink)]">On</span></span>
        </Link>
        <span className="h-7 w-px shrink-0 bg-neutral-200" />
        <button className="flex min-w-0 items-center gap-2 rounded-md px-1.5 py-1 text-left hover:bg-neutral-100" onClick={() => setTab("team")} title="About this project">
          {teamMark("sm")}
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-semibold text-neutral-900">{teamName}</span>
            <span className="block text-[10.5px] leading-tight text-neutral-500">{demo?.team.number ? `FRC #${demo.team.number} · ` : ""}Live demo</span>
          </span>
        </button>
        <span className="hidden h-7 w-px shrink-0 bg-neutral-200 lg:block" />
        <div className="hidden min-w-0 items-center gap-5 lg:flex">
          {docName && (
            <div className="min-w-0 max-w-48">
              <div className={kv}>Onshape</div>
              <div className="truncate text-[13px] font-semibold text-neutral-900">{docName}</div>
            </div>
          )}
          <div className="min-w-0">
            <div className={kv}>Model</div>
            <div className="flex items-center gap-1.5 whitespace-nowrap text-[13px] font-semibold text-neutral-900">
              <span className={`h-2 w-2 shrink-0 rounded-full ${modelDot}`} />{modelShort}
            </div>
          </div>
          <div className="min-w-0">
            <div className={kv}>Access</div>
            <div className="flex items-center gap-1.5 whitespace-nowrap text-[13px] font-semibold text-neutral-900">
              <Lock className="h-3 w-3 text-neutral-500" strokeWidth={2} aria-hidden />Read-only
            </div>
          </div>
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-2">
          <Link href="/#how" className="btn hidden py-1.5 text-xs md:inline-flex">How it works</Link>
          <Link href="/login?mode=signup" className="btn-solid py-1.5 text-xs">
            <span className="sm:hidden">Sign up</span><span className="hidden sm:inline">Create your project</span>
          </Link>
          {session ? (
            <>
              <span className="mx-0.5 hidden h-6 w-px bg-neutral-200 sm:block" />
              <ProfileMenu session={session} />
            </>
          ) : session === null ? (
            <Link href="/login" className="hidden px-2 text-xs font-medium text-neutral-600 hover:text-neutral-900 sm:inline">Sign in</Link>
          ) : null}
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col xl:flex-row">
        <section className="flex min-h-[60vh] min-w-0 flex-1 flex-col">
          <div className="ws-keep relative min-h-0 flex-1">
            {status && (
              <div className={`absolute left-1/2 top-3 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium shadow-lg ring-1 ${failed ? "bg-red-50 text-red-700 ring-red-200" : "bg-white/95 text-neutral-700 ring-neutral-200"}`}>
                {!failed && <span className="h-3 w-3 animate-spin rounded-full border-2 border-neutral-800 border-t-transparent" />}
                {status}
              </div>
            )}
            <div className="absolute left-3 top-3 z-10 flex items-center gap-2 rounded-lg bg-neutral-950/75 py-1.5 pl-2 pr-3 text-xs text-neutral-300 shadow-lg ring-1 ring-white/10 backdrop-blur-md">
              <span className="rounded bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-bold text-neutral-950">LIVE DEMO</span>
              <span className="hidden sm:inline">A real team robot from Onshape</span>
            </div>
            {hint && (
              <div className="absolute left-1/2 top-14 z-20 w-[min(26rem,calc(100%-1.5rem))] -translate-x-1/2 rounded-xl bg-white p-4 text-sm shadow-xl ring-1 ring-neutral-200">
                <p className="font-semibold text-neutral-900">Your note is pinned to the part</p>
                <p className="mt-1 text-neutral-600">Here it stays in this tab only. In your own project the whole team sees it, replies, @mentions who fixes it and marks it resolved.</p>
                <div className="mt-3 flex items-center gap-2">
                  <Link href="/login?mode=signup" className="btn-primary py-1.5 text-xs">Create your project</Link>
                  <button className="btn py-1.5 text-xs" onClick={() => setHint(false)}>Keep exploring</button>
                </div>
              </div>
            )}
            <ModelViewer url={url} pins={myNotes} selectedNoteId={selectedNote} onSelectNote={(id) => { setSelectedNote(id); setTab("notes"); }}
              pinMode={pinMode} pendingPin={pendingPin}
              onPlacePin={(p, part) => {
                setPendingPin(p);
                setPendingPart(part);
                setPinMode(false);
                setTab("notes");
                setHint(false);
                setTimeout(() => draftRef.current?.focus(), 50);
              }}
              zUp={false} onReady={onReady} emptyText={null} kinematics={demo?.kinematics} jointSettings={demo?.jointSettings}
              onFail={() => { setFailed(true); setStatus(null); }}
              toolbarStart={
                <button onClick={() => { setPinMode((v) => !v); setHint(false); setTab("notes"); }} title="Click a spot on the robot and write a note about it"
                  className={`flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition ${pinMode ? "bg-white text-neutral-950" : "bg-[var(--accent)] text-neutral-950 hover:bg-[var(--accent-hover)]"}`}>
                  <MessageSquarePlus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />{pinMode ? "Cancel" : "Comment"}
                </button>
              } />
          </div>
        </section>

        <aside className="flex w-full shrink-0 flex-col border-t border-neutral-200 bg-white xl:w-[23rem] xl:border-l xl:border-t-0">
          <nav className="flex shrink-0 items-center gap-1 border-b border-neutral-200 px-2">
            {tabBtn("try", "Try it")}
            {tabBtn("notes", "Notes")}
            {tabBtn("team", "Team")}
          </nav>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {tab === "try" && (
              <div className="space-y-6 p-4">
                <div>
                  <h1 className="text-[15px] font-semibold text-neutral-900">Explore the robot</h1>
                  <p className="mt-1 text-sm text-neutral-500">Everything in the 3D view works here, exactly like in a real project.</p>
                  <ul className="mt-3 grid grid-cols-2 gap-1.5 text-[13px]">
                    {CONTROLS.map(([k, v]) => (
                      <li key={k} className="flex items-center justify-between gap-2 rounded-md bg-neutral-50 px-2.5 py-1.5 ring-1 ring-neutral-200">
                        <span className="text-neutral-700">{k}</span>
                        <kbd className="rounded border border-neutral-300 bg-white px-1.5 font-sans text-[11px] text-neutral-600">{v}</kbd>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h2 className="text-[13px] font-semibold uppercase tracking-wide text-neutral-500">In the toolbar</h2>
                  <ul className="mt-2 divide-y divide-neutral-200 text-sm">
                    {TOOLBAR.map(([k, v]) => (
                      <li key={k} className="flex gap-3 py-2"><span className="w-16 shrink-0 font-semibold text-neutral-900">{k}</span><span className="text-neutral-600">{v}</span></li>
                    ))}
                  </ul>
                </div>
                <CtaCard />
              </div>
            )}

            {tab === "notes" && (
              <div className="space-y-5 p-4">
                {pendingPin ? (
                  <form className="space-y-2 rounded-xl bg-neutral-50 p-3 ring-1 ring-[var(--accent-ink)]/40" onSubmit={(e) => { e.preventDefault(); post(); }}>
                    <p className="flex items-center gap-1.5 text-[13px] font-semibold text-neutral-900">
                      <MapPin className="h-3.5 w-3.5 text-[var(--accent-ink)]" strokeWidth={2} aria-hidden />
                      New note{pendingPart ? <> on <span className="truncate font-normal text-neutral-600">{pendingPart}</span></> : null}
                    </p>
                    <div className="flex gap-1">
                      {(["question", "note", "suggestion"] as NoteKind[]).map((k) => (
                        <button type="button" key={k} onClick={() => setKind(k)}
                          className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium ring-1 ${kind === k ? "bg-white text-neutral-900 ring-neutral-400" : "text-neutral-500 ring-transparent hover:bg-white"}`}>
                          <span className="h-2 w-2 rounded-full" style={{ background: KIND_COLOR[k] }} />{KIND_LABEL[k]}
                        </button>
                      ))}
                    </div>
                    <textarea ref={draftRef} className="input min-h-20 text-sm" maxLength={500} value={draft} onChange={(e) => setDraft(e.target.value)}
                      placeholder="For example: Is there room for the battery behind this plate?"
                      onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) post(); }} />
                    <div className="flex items-center gap-2">
                      <button className="btn-primary py-1.5 text-xs" disabled={!draft.trim()}>Post</button>
                      <button type="button" className="btn py-1.5 text-xs" onClick={() => { setPendingPin(null); setPendingPart(null); }}>Cancel</button>
                      <span className="ml-auto text-[11px] text-neutral-400">Stays in this tab only</span>
                    </div>
                  </form>
                ) : (
                  <button className="flex w-full items-center gap-3 rounded-xl bg-neutral-900 p-3 text-left text-white transition hover:bg-neutral-800" onClick={() => { setPinMode(true); setHint(false); }}>
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] text-neutral-950"><MessageSquarePlus className="h-4 w-4" strokeWidth={2} aria-hidden /></span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">{pinMode ? "Now click a spot on the robot" : "Try it: pin a note on the robot"}</span>
                      <span className="block text-xs text-neutral-400">Nothing is saved, it stays in this tab.</span>
                    </span>
                  </button>
                )}
                {myNotes.length > 0 && (
                  <div className="space-y-2" aria-label="Your notes">
                    <h2 className="text-[13px] font-semibold uppercase tracking-wide text-neutral-500">Your notes</h2>
                    {myNotes.map((n, i) => (
                      <div key={n.id} className={`flex gap-2.5 rounded-lg p-2.5 ring-1 ${selectedNote === n.id ? "bg-neutral-50 ring-[var(--accent-ink)]" : "ring-neutral-200"}`}>
                        <button className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-neutral-950" style={{ background: KIND_COLOR[n.kind] }}
                          onClick={() => setSelectedNote(n.id)} aria-label={`Show note ${i + 1} on the robot`}>{i + 1}</button>
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] text-neutral-500"><b className="font-semibold text-neutral-800">You</b> · {KIND_LABEL[n.kind]}</p>
                          <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-neutral-800">{n.body}</p>
                          {n.part_name && <p className="mt-1 truncate text-[11px] text-neutral-500">{n.part_name}</p>}
                        </div>
                        <button className="shrink-0 self-start p-1 text-neutral-400 hover:text-red-600" aria-label="Delete note"
                          onClick={() => setMyNotes((cur) => cur.filter((x) => x.id !== n.id))}><Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /></button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex items-start gap-3 rounded-lg bg-neutral-50 p-3 ring-1 ring-neutral-200">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-neutral-500" strokeWidth={1.75} aria-hidden />
                  <p className="text-sm text-neutral-600">This team&apos;s own notes are private. Here is what notes look like in a real project.</p>
                </div>
                <div className="space-y-2" aria-label="Example notes">
                  <ExampleNote n={1} who="Mentor" kind="Question" tone="bg-amber-400" body="Is there enough clearance between the intake roller and the bumper?" meta="Intake roller · 2 replies" />
                  <ExampleNote n={2} who="Builder" kind="Problem" tone="bg-red-500" body="This gusset can't be riveted, the drill doesn't fit. Can we move the holes 5 mm?" meta="Front gusset · High priority" />
                  <ExampleNote n={3} who="Programmer" kind="Suggestion" tone="bg-[var(--accent)]" body="Room for the CANcoder here if we flip the motor." meta="Swerve module · Resolved" done />
                </div>
                <div>
                  <h2 className="text-[13px] font-semibold uppercase tracking-wide text-neutral-500">In your own project you can also</h2>
                  <ul className="mt-2 space-y-2 text-sm text-neutral-700">
                    {IN_PROJECT.map((t) => (
                      <li key={t} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-ink)]" strokeWidth={2} aria-hidden />{t}</li>
                    ))}
                  </ul>
                </div>
                <CtaCard />
              </div>
            )}

            {tab === "team" && (
              <div className="space-y-5 p-4">
                <div className="flex items-center gap-3">
                  {teamMark("lg")}
                  <div className="min-w-0">
                    <p className="truncate text-base font-semibold text-neutral-900">{teamName}</p>
                    <p className="text-sm text-neutral-500">{demo?.team.number ? `FRC #${demo.team.number}` : "Robotics team"}</p>
                  </div>
                </div>
                <dl className="divide-y divide-neutral-200 rounded-lg text-sm ring-1 ring-neutral-200">
                  {docName && <Row k="Onshape document" v={docName} />}
                  <Row k="Model" v={modelShort} />
                  <Row k="Members and notes" v="Private to the team" />
                  <Row k="API calls used by this demo" v="None" />
                </dl>
                <p className="text-sm text-neutral-500">
                  The model comes from the team&apos;s latest saved export, so opening this page never touches their Onshape API quota.
                </p>
                <Link href="/#how" className="inline-flex items-center gap-1 text-sm font-medium text-neutral-900 hover:underline">
                  See how a team sets this up <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
                </Link>
                <CtaCard />
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center justify-between gap-3 px-3 py-2">
      <dt className="text-neutral-500">{k}</dt>
      <dd className="truncate text-right font-medium text-neutral-900">{v}</dd>
    </div>
  );
}

function ExampleNote({ n, who, kind, tone, body, meta, done }: { n: number; who: string; kind: string; tone: string; body: string; meta: string; done?: boolean }) {
  return (
    <div className={`flex gap-2.5 rounded-lg p-2.5 ring-1 ring-neutral-200 ${done ? "opacity-60" : ""}`}>
      <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-neutral-950 ${tone}`}>{n}</span>
      <div className="min-w-0">
        <p className="text-[11px] text-neutral-500"><b className="font-semibold text-neutral-800">{who}</b> · {kind}</p>
        <p className="mt-0.5 text-sm text-neutral-800">{body}</p>
        <p className="mt-1 text-[11px] text-neutral-500">{meta}</p>
      </div>
    </div>
  );
}

function CtaCard() {
  return (
    <div className="rounded-xl bg-neutral-900 p-4 text-white">
      <p className="font-semibold">Bring your own robot</p>
      <p className="mt-1 text-sm text-neutral-400">Connect an Onshape assembly in about five minutes. Free.</p>
      <Link href="/login?mode=signup" className="btn-primary mt-3 w-full justify-center">Get started free</Link>
    </div>
  );
}
