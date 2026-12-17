"use client";
import { Check, MapPin } from "lucide-react";

import { useState } from "react";

/** Interactive, local-only mock of a project page for the landing page. No API calls, nothing is saved. */

type Kind = "note" | "question" | "suggestion";
type DemoNote = { id: number; kind: Kind; author: string; text: string; ago: string; part?: string; resolved?: boolean; replies: string[] };

const KIND: Record<Kind, { label: string; dot: string; text: string; border: string }> = {
  note: { label: "Note", dot: "bg-sky-500", text: "text-sky-600", border: "border-l-sky-400" },
  question: { label: "Question", dot: "bg-amber-500", text: "text-amber-600", border: "border-l-amber-400" },
  suggestion: { label: "Suggestion", dot: "bg-emerald-500", text: "text-emerald-600", border: "border-l-emerald-400" },
};

const MEMBERS = [
  { name: "Deniz", role: "Owner", online: true, color: "bg-neutral-900" },
  { name: "Mert", role: "Editor", online: true, color: "bg-emerald-700" },
  { name: "Ayşe", role: "Editor", online: false, color: "bg-amber-700" },
  { name: "Coach Lee", role: "Viewer", online: false, color: "bg-sky-800" },
];

const EDITS = [
  { who: "Mert", what: "Intake :: Edit : Roller spacing", when: "12 min ago" },
  { who: "Deniz", what: "Drivetrain :: Insert : Gusset 3", when: "1 h ago" },
  { who: "Ayşe", what: "Shooter :: Mate : Flywheel shaft", when: "3 h ago" },
];

const START: DemoNote[] = [
  { id: 1, kind: "question", author: "Ayşe", text: "Is there room for the battery behind the intake?", ago: "25 min ago", part: "Intake plate", replies: ["Yes, 40 mm clearance after the last edit."] },
  { id: 2, kind: "suggestion", author: "Coach Lee", text: "Use 1/8\" gussets here, the 1/16\" ones bent last season.", ago: "2 h ago", part: "Gusset 3", replies: [] },
  { id: 3, kind: "note", author: "Mert", text: "Roller spacing updated to fit the new game piece.", ago: "3 h ago", resolved: true, replies: [] },
];

type Filter = "all" | "open" | Kind;

export default function TeamDemo() {
  const [notes, setNotes] = useState<DemoNote[]>(START);
  const [kind, setKind] = useState<Kind>("note");
  const [text, setText] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [replyTo, setReplyTo] = useState<number | null>(null);
  const [reply, setReply] = useState("");
  const [nextId, setNextId] = useState(10);

  const post = () => {
    const t = text.trim();
    if (!t) return;
    setNotes((n) => [{ id: nextId, kind, author: "You", text: t, ago: "just now", replies: [] }, ...n]);
    setNextId((i) => i + 1);
    setText("");
    setFilter("all");
  };
  const sendReply = (id: number) => {
    const t = reply.trim();
    if (!t) return;
    setNotes((n) => n.map((x) => (x.id === id ? { ...x, replies: [...x.replies, t] } : x)));
    setReply("");
    setReplyTo(null);
  };
  const shown = notes.filter((n) => (filter === "all" ? true : filter === "open" ? !n.resolved : n.kind === filter));
  const open = notes.filter((n) => !n.resolved).length;

  return (
    <div className="grid overflow-hidden rounded-xl border border-neutral-200 bg-neutral-100 text-left text-sm shadow-2xl shadow-neutral-900/15 sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      {/* Left: project, members, recent edits */}
      <div className="flex flex-col border-b border-neutral-200 bg-white sm:border-b-0 sm:border-r">
        <div className="bg-neutral-900 p-4 text-white">
          <div className="text-base font-semibold">Team Robotics</div>
          <div className="text-xs text-neutral-400">Competition robot · 640 parts</div>
          <div className="mt-3 flex items-center gap-2 rounded-md bg-white/5 px-3 py-2 text-xs text-neutral-300">
            <span className="h-2 w-2 rounded-full bg-[var(--accent)]" /> Up to date · 12 min ago
          </div>
        </div>
        <div className="p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
            Members · {MEMBERS.length} <span className="ml-1 normal-case tracking-normal text-[#1d9a0a]">· {MEMBERS.filter((m) => m.online).length} online</span>
          </div>
          <ul className="mt-2 space-y-2">
            {MEMBERS.map((m) => (
              <li key={m.name} className="flex items-center gap-2">
                <span className={`relative grid h-7 w-7 place-items-center rounded-full text-xs font-semibold text-white ${m.color}`}>
                  {m.name[0]}
                  {m.online && <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[var(--accent)]" />}
                </span>
                <span className="flex-1 truncate text-neutral-800">{m.name}</span>
                <span className="rounded-full border border-neutral-200 px-2 py-0.5 text-[10px] text-neutral-500">{m.role}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="border-t border-neutral-100 p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Recently edited in Onshape</div>
          <ul className="mt-2 space-y-2">
            {EDITS.map((e) => (
              <li key={e.what}>
                <div className="flex justify-between gap-2"><b className="font-medium text-neutral-800">{e.who}</b><span className="shrink-0 text-xs text-neutral-400">{e.when}</span></div>
                <div className="truncate text-xs text-neutral-500">{e.what}</div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Right: notes */}
      <div className="flex min-h-[440px] flex-col bg-white">
        <div className="border-b border-neutral-100 p-4">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-neutral-900">Team notes</span>
            <span className="text-xs text-neutral-500">{open} open</span>
          </div>
          <div className="mt-3 flex gap-1.5">
            {(Object.keys(KIND) as Kind[]).map((k) => (
              <button key={k} onClick={() => setKind(k)}
                className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition ${kind === k ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-200 text-neutral-600 hover:border-neutral-400"}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${KIND[k].dot}`} />{KIND[k].label}
              </button>
            ))}
          </div>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) post(); }}
            placeholder={`Try it: write a ${KIND[kind].label.toLowerCase()}…`}
            className="mt-3 w-full resize-none rounded-lg border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-500" />
          <div className="mt-2 flex justify-end">
            <button onClick={post} disabled={!text.trim()}
              className="rounded-full bg-[var(--accent)] px-4 py-1.5 text-xs font-semibold text-[var(--accent-fg)] transition hover:brightness-95 disabled:opacity-40">Post</button>
          </div>
        </div>
        <div className="flex flex-wrap gap-1 px-4 pt-3">
          {(["all", "open", "note", "question", "suggestion"] as Filter[]).map((f) => (
            <button key={f} onClick={() => setFilter(f)}
              className={`rounded-full px-2.5 py-0.5 text-xs capitalize transition ${filter === f ? "bg-neutral-900 text-white" : "text-neutral-500 hover:bg-neutral-100"}`}>{f}</button>
          ))}
        </div>
        <ul className="flex-1 space-y-2 overflow-y-auto p-4" style={{ maxHeight: 300 }}>
          {shown.length === 0 && <li className="py-6 text-center text-xs text-neutral-400">Nothing here.</li>}
          {shown.map((n) => (
            <li key={n.id} className={`rounded-lg border border-l-4 border-neutral-200 p-3 ${KIND[n.kind].border} ${n.resolved ? "opacity-55" : ""}`}>
              <div className="flex flex-wrap items-center gap-x-2 text-xs">
                <span className={KIND[n.kind].text}>{KIND[n.kind].label}</span>
                <b className="font-medium text-neutral-800">{n.author}</b>
                <span className="text-neutral-400">{n.ago}</span>
                {n.part && <span className="rounded bg-neutral-100 px-1.5 text-[10px] text-neutral-600"><span className="inline-flex items-center gap-1"><MapPin className="h-2.5 w-2.5" strokeWidth={2} aria-hidden />{n.part}</span></span>}
                {n.resolved && <span className="text-[10px] font-medium text-[#1d9a0a]"><span className="inline-flex items-center gap-1"><Check className="h-2.5 w-2.5" strokeWidth={2.5} aria-hidden />Resolved</span></span>}
              </div>
              <p className={`mt-1 text-neutral-800 ${n.resolved ? "line-through" : ""}`}>{n.text}</p>
              {n.replies.map((r, i) => (
                <p key={i} className="mt-1.5 border-l-2 border-neutral-200 pl-2 text-xs text-neutral-600"><b className="text-neutral-700">Reply</b> · {r}</p>
              ))}
              {replyTo === n.id && (
                <div className="mt-2 flex gap-1.5">
                  <input autoFocus value={reply} onChange={(e) => setReply(e.target.value)} onKeyDown={(e) => e.key === "Enter" && sendReply(n.id)}
                    placeholder="Write a reply…" className="min-w-0 flex-1 rounded-md border border-neutral-200 px-2 py-1 text-xs outline-none focus:border-neutral-500" />
                  <button onClick={() => sendReply(n.id)} className="rounded-md bg-neutral-900 px-2 text-xs text-white">Send</button>
                </div>
              )}
              <div className="mt-2 flex gap-3 text-xs text-neutral-500">
                <button className="hover:text-neutral-900" onClick={() => { setReplyTo(replyTo === n.id ? null : n.id); setReply(""); }}>Reply</button>
                <button className="hover:text-neutral-900" onClick={() => setNotes((all) => all.map((x) => (x.id === n.id ? { ...x, resolved: !x.resolved } : x)))}>
                  {n.resolved ? "Reopen" : "Mark resolved"}
                </button>
                <button className="ml-auto text-red-600 hover:text-red-700" onClick={() => setNotes((all) => all.filter((x) => x.id !== n.id))}>Delete</button>
              </div>
            </li>
          ))}
        </ul>
        <div className="border-t border-neutral-100 px-4 py-2 text-center text-[11px] text-neutral-400">
          Demo with sample data. Nothing you type here is saved.
        </div>
      </div>
    </div>
  );
}
