"use client";
import { ArrowUpRight, Box, Check, ChevronLeft, ChevronRight, Grid2x2, LandPlot, ListTree, MapPin, Maximize2, MessageSquarePlus, MousePointer2, PenLine, RefreshCw, Ruler, SquareSplitHorizontal } from "lucide-react";
import Image from "next/image";
import { useRef, useState } from "react";
import { SCREENS } from "./screens";

/** Interactive, local-only copy of the project page for the landing page. No API calls, nothing is saved. */

type Kind = "note" | "question" | "suggestion";
type Reply = { author: string; text: string; ago: string };
type DemoNote = {
  id: number; kind: Kind; author: string; text: string; ago: string; part?: string; resolved?: boolean;
  high?: boolean; forYou?: boolean; replies: Reply[]; pin?: { x: number; y: number };
};

const KIND: Record<Kind, { label: string; color: string }> = {
  note: { label: "Note", color: "#0ea5e9" },
  question: { label: "Question", color: "#f59e0b" },
  suggestion: { label: "Suggestion", color: "#10b981" },
};

const MEMBERS = [
  { name: "Deniz", role: "Owner", online: true, seen: "online" },
  { name: "Mert", role: "Member", online: true, seen: "online" },
  { name: "Ayşe", role: "Member", online: false, seen: "seen 2 h ago" },
  { name: "Coach Lee", role: "View only", online: false, seen: "seen yesterday" },
];

const EDITS = [
  { who: "Mert", what: "edited Roller spacing in Intake", when: "12 min ago" },
  { who: "Deniz", what: "inserted Gusset 3 in Drivetrain", when: "1 h ago" },
  { who: "Ayşe", what: "mated the Flywheel shaft in Shooter", when: "3 h ago" },
];

const START: DemoNote[] = [
  { id: 1, kind: "question", author: "Ayşe", text: "Is there room for the battery behind the intake?", ago: "25 min", part: "Intake plate", high: true, forYou: true,
    pin: { x: 31, y: 58 }, replies: [{ author: "Deniz", text: "About 40 mm if we move the PDH up. I'll check bumper clearance.", ago: "18 min" }, { author: "Ayşe", text: "Perfect, ping me when the sketch is updated.", ago: "5 min" }] },
  { id: 2, kind: "suggestion", author: "Coach Lee", text: "Use 1/8\" gussets on the arm pivot, the thin ones bent last season.", ago: "2 h", part: "Gusset 3",
    pin: { x: 65, y: 42 }, replies: [] },
  { id: 3, kind: "note", author: "Mert", text: "Roller spacing updated to fit the new game piece.", ago: "3 h", part: "Intake roller",
    pin: { x: 44, y: 69 }, replies: [{ author: "Deniz", text: "Looks good.", ago: "2 h" }] },
];

const initials = (n: string) => n.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

function Avatar({ name, size = 7 }: { name: string; size?: 6 | 7 }) {
  return <span className={`grid ${size === 7 ? "h-7 w-7 text-[10px]" : "h-6 w-6 text-[9px]"} shrink-0 place-items-center rounded-full bg-neutral-800 font-bold text-white`}>{initials(name)}</span>;
}

type Tab = "notes" | "activity" | "team";

export default function TeamDemo() {
  const [notes, setNotes] = useState<DemoNote[]>(START);
  const [tab, setTab] = useState<Tab>("notes");
  const [sel, setSel] = useState<number | null>(null);
  const [kind, setKind] = useState<Kind>("question");
  const [text, setText] = useState("");
  const [reply, setReply] = useState("");
  const [pinMode, setPinMode] = useState(false);
  const [pending, setPending] = useState<{ x: number; y: number } | null>(null);
  const [showPins, setShowPins] = useState(true);
  const [nextId, setNextId] = useState(10);
  const box = useRef<HTMLTextAreaElement>(null);

  const open = notes.filter((n) => !n.resolved);
  const selNote = notes.find((n) => n.id === sel) ?? null;
  const stepIdx = open.findIndex((n) => n.id === sel);
  const select = (id: number | null) => { setSel(id); if (id) setTab("notes"); };
  const step = (d: number) => {
    if (!open.length) return;
    const i = stepIdx < 0 ? (d > 0 ? 0 : open.length - 1) : (stepIdx + d + open.length) % open.length;
    select(open[i].id);
  };
  const post = () => {
    const t = text.trim();
    if (!t) return;
    setNotes((n) => [{ id: nextId, kind, author: "You", text: t, ago: "now", replies: [], ...(pending ? { pin: pending, part: "Picked spot" } : {}) }, ...n]);
    setNextId((i) => i + 1);
    setText("");
    setPending(null);
  };
  const sendReply = () => {
    const t = reply.trim();
    if (!t || !selNote) return;
    setNotes((n) => n.map((x) => (x.id === selNote.id ? { ...x, replies: [...x.replies, { author: "You", text: t, ago: "now" }] } : x)));
    setReply("");
  };
  const toggleResolved = (id: number) => setNotes((all) => all.map((x) => (x.id === id ? { ...x, resolved: !x.resolved } : x)));

  const tile = (label: string, n: number, tone: string) => (
    <div className="rounded-lg bg-neutral-100 px-3 py-2">
      <div className={`text-lg font-semibold leading-tight ${tone}`}>{n}</div>
      <div className="truncate text-[11px] text-neutral-500">{label}</div>
    </div>
  );
  const tb = "flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 text-[11px] font-medium text-neutral-300";
  const tbOn = "bg-white/15 text-white shadow-[inset_0_-2px_0_var(--accent)]";

  return (
    <div>
      <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white text-left text-sm shadow-2xl shadow-neutral-900/15">
        {/* Header, as on the real project page */}
        <div className="flex h-12 items-center gap-3 border-b border-neutral-200 px-3">
          <span className="grid h-6 w-6 place-items-center rounded-md bg-neutral-900 text-[10px] font-bold text-[var(--accent)]">TR</span>
          <span className="text-[13px] font-semibold text-neutral-900">Team Robotics</span>
          <span className="hidden h-6 w-px bg-neutral-200 md:block" />
          <div className="hidden items-center gap-5 md:flex">
            <div><div className="text-[10px] text-neutral-500">Onshape</div><div className="flex items-center gap-1 text-xs font-semibold text-neutral-900">Competition robot <ArrowUpRight className="h-3 w-3 text-neutral-500" /></div></div>
            <div><div className="text-[10px] text-neutral-500">Assembly</div><div className="text-xs font-semibold text-neutral-900">MAIN ASSEMBLY</div></div>
            <div><div className="text-[10px] text-neutral-500">Model</div><div className="flex items-center gap-1.5 text-xs font-semibold text-[#1d9a0a]"><span className="h-2 w-2 rounded-full bg-[var(--accent)]" />Up to date · 12 min</div></div>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <button onClick={() => setTab("team")} className="hidden items-center gap-1.5 rounded-md px-1 py-0.5 hover:bg-neutral-100 sm:flex">
              <span className="flex pl-1.5">{MEMBERS.slice(0, 3).map((m) => <span key={m.name} className={`-ml-1.5 grid h-6 w-6 place-items-center rounded-full border-2 border-white text-[9px] font-bold text-white ${m.online ? "bg-neutral-800" : "bg-neutral-400"}`}>{initials(m.name)}</span>)}</span>
              <span className="text-[11px] text-neutral-500">2 online</span>
            </button>
            <span className="inline-flex items-center gap-1 rounded-md bg-neutral-900 px-2.5 py-1 text-[11px] font-semibold text-white"><RefreshCw className="h-3 w-3" /> Update now</span>
          </div>
        </div>

        <div className="grid md:grid-cols-[minmax(0,1fr)_320px]">
          {/* Viewer */}
          <div className={`relative h-[360px] overflow-hidden bg-[radial-gradient(ellipse_at_top,#62656b_0%,#3a3c41_50%,#1c1d20_100%)] md:h-[520px] ${pinMode ? "cursor-crosshair" : ""}`}
            onClick={(e) => {
              if (!pinMode) return;
              const r = e.currentTarget.getBoundingClientRect();
              setPending({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
              setPinMode(false);
              select(null);
              setTimeout(() => box.current?.focus(), 30);
            }}>
            <Image src={SCREENS.demoRobot.src} width={SCREENS.demoRobot.w} height={SCREENS.demoRobot.h} alt="A competition robot in the CADstream viewer"
              sizes="(min-width: 1200px) 800px, (min-width: 1024px) 68vw, 100vw" quality={90} className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover" draggable={false} />
            {showPins && notes.filter((n) => n.pin).map((n) => {
              const no = notes.filter((x) => x.pin).indexOf(n) + 1;
              const on = n.id === sel;
              return (
                <button key={n.id} onClick={(e) => { e.stopPropagation(); select(on ? null : n.id); }} title={n.text}
                  className="absolute grid h-6 w-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white text-[11px] font-bold text-neutral-950 shadow transition-transform"
                  style={{ left: `${n.pin!.x}%`, top: `${n.pin!.y}%`, background: KIND[n.kind].color, opacity: n.resolved ? 0.45 : 1, transform: `translate(-50%,-50%) scale(${on ? 1.35 : 1})`, boxShadow: on ? "0 0 0 4px rgba(74,255,40,.45), 0 2px 8px rgba(0,0,0,.4)" : undefined }}>
                  {no}
                </button>
              );
            })}
            {pending && (
              <span className="pointer-events-none absolute grid h-6 w-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white bg-[var(--accent)] text-xs font-bold text-neutral-950" style={{ left: `${pending.x}%`, top: `${pending.y}%` }}>+</span>
            )}
            {open.length > 0 && (
              <div className="absolute left-3 top-3 flex items-center gap-1 rounded-lg bg-neutral-950/75 py-1 pl-3 pr-1 text-[11px] text-neutral-300 ring-1 ring-white/10 backdrop-blur-md">
                <span className="mr-1">Note <b className="text-white">{stepIdx >= 0 ? stepIdx + 1 : "–"}</b> of {open.length}</span>
                <button onClick={(e) => { e.stopPropagation(); step(-1); }} className="grid h-6 w-6 place-items-center rounded-md bg-white/10 text-white hover:bg-white/20" aria-label="Previous note"><ChevronLeft className="h-3.5 w-3.5" /></button>
                <button onClick={(e) => { e.stopPropagation(); step(1); }} className="grid h-6 w-6 place-items-center rounded-md bg-white/10 text-white hover:bg-white/20" aria-label="Next note"><ChevronRight className="h-3.5 w-3.5" /></button>
              </div>
            )}
            {pinMode && <div className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded-full bg-[var(--accent)] px-3 py-1 text-xs font-semibold text-neutral-950 shadow">Click a spot on the robot</div>}
            {pending && !pinMode && <div className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-medium text-neutral-800 shadow"><MapPin className="h-3 w-3" /> Pin placed. Write your note on the right.</div>}
            <div className="absolute bottom-3 left-1/2 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-0.5 overflow-x-auto rounded-xl bg-neutral-950/75 p-1 ring-1 ring-white/10 backdrop-blur-md" onClick={(e) => e.stopPropagation()}>
              <button onClick={() => setPinMode(!pinMode)} className={`flex h-7 shrink-0 items-center gap-1 rounded-md px-2.5 text-[11px] font-semibold ${pinMode ? "bg-white text-neutral-950" : "bg-[var(--accent)] text-neutral-950"}`}>
                <MessageSquarePlus className="h-3.5 w-3.5" />{pinMode ? "Cancel" : "Comment"}
              </button>
              <span className="mx-0.5 h-4 w-px bg-white/15" />
              <span className={tb}><ListTree className="h-3 w-3" />Parts</span>
              <span className={`${tb} ${tbOn}`}><MousePointer2 className="h-3 w-3" />Select</span>
              <span className={`${tb} hidden lg:flex`}><Ruler className="h-3 w-3" />Measure</span>
              <span className={`${tb} hidden lg:flex`}><SquareSplitHorizontal className="h-3 w-3" />Section</span>
              <span className={`${tb} hidden xl:flex`}><Box className="h-3 w-3" />Views</span>
              <span className={`${tb} hidden xl:flex`}><Maximize2 className="h-3 w-3" />Fit</span>
              <span className={`${tb} hidden xl:flex`}><Grid2x2 className="h-3 w-3" />Ortho</span>
              <button onClick={() => setShowPins(!showPins)} className={`${tb} ${showPins ? tbOn : ""}`}><MapPin className="h-3 w-3" />Pins</button>
              <span className={`${tb} ${tbOn}`}><PenLine className="h-3 w-3" />Edges</span>
              <span className={tb}><LandPlot className="h-3 w-3" />Field</span>
            </div>
          </div>

          {/* Side panel */}
          <div className="flex h-[480px] flex-col border-t border-neutral-200 md:h-[520px] md:border-l md:border-t-0">
            <div className="flex shrink-0 gap-1 border-b border-neutral-200 px-2">
              {([["notes", `Notes · ${open.length}`], ["activity", "Activity"], ["team", `Team · ${MEMBERS.length}`]] as [Tab, string][]).map(([t, l]) => (
                <button key={t} onClick={() => setTab(t)} className={`-mb-px border-b-2 px-2.5 py-2.5 text-xs font-semibold ${tab === t ? "border-neutral-900 text-neutral-900" : "border-transparent text-neutral-500 hover:text-neutral-800"}`}>{l}</button>
              ))}
            </div>

            {tab === "notes" && selNote && (
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="flex shrink-0 items-center gap-1 border-b border-neutral-200 px-2 py-1">
                  <button onClick={() => select(null)} className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-neutral-500 hover:bg-neutral-100"><ChevronLeft className="h-3.5 w-3.5" /> All notes</button>
                  <span className="ml-auto mr-1 text-[11px] text-neutral-500">{notes.indexOf(selNote) + 1} of {notes.length}</span>
                  <button onClick={() => select(notes[(notes.indexOf(selNote) - 1 + notes.length) % notes.length].id)} className="grid h-6 w-6 place-items-center rounded-md text-neutral-500 hover:bg-neutral-100" aria-label="Previous"><ChevronLeft className="h-4 w-4" /></button>
                  <button onClick={() => select(notes[(notes.indexOf(selNote) + 1) % notes.length].id)} className="grid h-6 w-6 place-items-center rounded-md text-neutral-500 hover:bg-neutral-100" aria-label="Next"><ChevronRight className="h-4 w-4" /></button>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto">
                  <div className="border-b border-neutral-200 p-3.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ background: `${KIND[selNote.kind].color}22`, color: KIND[selNote.kind].color }}>{KIND[selNote.kind].label}</span>
                      {selNote.high && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">High</span>}
                      {selNote.forYou && <span className="rounded-full bg-[#4aff28]/30 px-2 py-0.5 text-[10px] font-semibold text-neutral-900">You</span>}
                      {selNote.resolved && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700"><Check className="h-3 w-3" />Resolved</span>}
                    </div>
                    <p className={`mt-2.5 text-sm font-medium leading-snug ${selNote.resolved ? "text-neutral-400 line-through" : "text-neutral-900"}`}>{selNote.text}</p>
                    <p className="mt-1.5 text-[11px] text-neutral-500">{selNote.author} · {selNote.ago} ago{selNote.part ? ` · ${selNote.part}` : ""}</p>
                    <div className="mt-2.5 flex gap-1.5">
                      {selNote.pin && <span className="rounded-md border border-neutral-300 px-2 py-1 text-[11px] font-medium text-neutral-700">Show on model</span>}
                      <button onClick={() => toggleResolved(selNote.id)} className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${selNote.resolved ? "border border-neutral-300 text-neutral-700" : "bg-[var(--accent)] text-neutral-950"}`}>
                        {selNote.resolved ? "Reopen" : "Resolve"}
                      </button>
                    </div>
                  </div>
                  <div className="space-y-3 p-3.5">
                    <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-neutral-500">{selNote.replies.length ? `${selNote.replies.length} ${selNote.replies.length === 1 ? "reply" : "replies"}` : "No replies yet"}</div>
                    {selNote.replies.map((r, i) => (
                      <div key={i} className="flex gap-2">
                        <Avatar name={r.author} size={6} />
                        <div className="min-w-0 flex-1">
                          <div className="text-[11px]"><b className="text-neutral-900">{r.author}</b> <span className="text-neutral-400">{r.ago}</span></div>
                          <p className="mt-0.5 rounded-xl rounded-tl-sm bg-neutral-100 px-2.5 py-1.5 text-xs leading-relaxed text-neutral-800">{r.text}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="flex shrink-0 gap-1.5 border-t border-neutral-200 p-2.5">
                  <input value={reply} onChange={(e) => setReply(e.target.value)} onKeyDown={(e) => e.key === "Enter" && sendReply()} placeholder="Try it: write a reply…"
                    className="min-w-0 flex-1 rounded-md border border-neutral-300 px-2.5 py-1.5 text-xs outline-none focus:border-neutral-500" />
                  <button onClick={sendReply} disabled={!reply.trim()} className="rounded-md bg-neutral-900 px-3 text-xs font-semibold text-white disabled:opacity-40">Send</button>
                </div>
              </div>
            )}

            {tab === "notes" && !selNote && (
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="grid shrink-0 grid-cols-3 gap-1.5 p-3 pb-2">
                  {tile("Open", open.length, "text-neutral-900")}
                  {tile("High priority", open.filter((n) => n.high).length, "text-red-600")}
                  {tile("For you", open.filter((n) => n.forYou).length, "text-[#1d9a0a]")}
                </div>
                <ul className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-1.5">
                  {notes.map((n) => (
                    <li key={n.id}>
                      <button onClick={() => select(n.id)} className="flex w-full gap-2 rounded-lg px-1.5 py-2 text-left hover:bg-neutral-50">
                        <Avatar name={n.author} />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5 text-[11px]">
                            <b className="text-neutral-900">{n.author}</b><span className="text-neutral-400">· {n.ago}</span>
                            <span className="rounded-full px-1.5 py-px text-[9.5px] font-semibold" style={{ background: `${KIND[n.kind].color}22`, color: KIND[n.kind].color }}>{KIND[n.kind].label}</span>
                            {n.resolved && <Check className="h-3 w-3 text-[#1d9a0a]" />}
                          </span>
                          <span className={`mt-1 block rounded-xl rounded-tl-sm bg-neutral-100 px-2.5 py-1.5 text-xs leading-relaxed ${n.resolved ? "text-neutral-400 line-through" : "text-neutral-800"}`}>{n.text}</span>
                          <span className="mt-1 flex gap-1 text-[10px] text-neutral-500">
                            {n.part && <span className="rounded-full bg-neutral-100 px-1.5 py-px">{n.part}</span>}
                            {n.high && <span className="rounded-full bg-amber-100 px-1.5 py-px font-semibold text-amber-800">High</span>}
                            {n.replies.length > 0 && <span className="rounded-full bg-neutral-100 px-1.5 py-px">{n.replies.length} {n.replies.length === 1 ? "reply" : "replies"}</span>}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="shrink-0 space-y-1.5 border-t border-neutral-200 p-2.5">
                  <div className="flex gap-1">
                    {(Object.keys(KIND) as Kind[]).map((k) => (
                      <button key={k} onClick={() => setKind(k)} className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${kind === k ? "bg-neutral-900 text-white" : "text-neutral-500 hover:bg-neutral-100"}`}>
                        <span className="h-1.5 w-1.5 rounded-full" style={{ background: KIND[k].color }} />{KIND[k].label}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-1.5">
                    <textarea ref={box} value={text} onChange={(e) => setText(e.target.value)} rows={1}
                      onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); post(); } }}
                      placeholder={pending ? "Write about the spot you picked…" : "Press Comment, then click the robot"}
                      className="min-w-0 flex-1 resize-none rounded-md border border-neutral-300 px-2.5 py-1.5 text-xs outline-none focus:border-neutral-500" />
                    <button onClick={post} disabled={!text.trim()} className="rounded-md bg-neutral-900 px-3 text-xs font-semibold text-white disabled:opacity-40">Post</button>
                  </div>
                </div>
              </div>
            )}

            {tab === "activity" && (
              <ol className="relative flex-1 space-y-4 overflow-y-auto p-4 before:absolute before:bottom-6 before:left-[29px] before:top-6 before:w-px before:bg-neutral-200">
                {EDITS.map((e) => (
                  <li key={e.what} className="relative flex gap-2.5 text-xs">
                    <span className="z-[1] grid h-7 w-7 shrink-0 place-items-center rounded-full bg-neutral-800 text-[10px] font-bold text-white ring-2 ring-white">{initials(e.who)}</span>
                    <span><span className="text-neutral-600"><b className="text-neutral-900">{e.who}</b> {e.what}</span><span className="block text-[11px] text-neutral-400">{e.when}</span></span>
                  </li>
                ))}
              </ol>
            )}

            {tab === "team" && (
              <ul className="flex-1 space-y-3 overflow-y-auto p-4">
                {MEMBERS.map((m) => (
                  <li key={m.name} className="flex items-center gap-2.5 text-xs">
                    <span className="relative"><Avatar name={m.name} />{m.online && <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[var(--accent)]" />}</span>
                    <span><b className="block text-neutral-900">{m.name}</b><span className={m.online ? "text-[#1d9a0a]" : "text-neutral-500"}>{m.role} · {m.seen}</span></span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
      <p className="mt-3 text-center text-xs text-neutral-500">Interactive demo with sample data. Click a pin, open a note, or press Comment and click the robot. Nothing is saved.</p>
    </div>
  );
}
