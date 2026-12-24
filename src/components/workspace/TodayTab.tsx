"use client";
import { Box } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { MyTasksList } from "@/components/MyTasks";
import { initialsOf } from "@/components/ProfileMenu";
import { KIND_COLOR, KIND_LABEL, type Note, type RecentEdit, type Snapshot, timeAgo } from "@/lib/types";
import type { MyTasksState } from "@/lib/useMyTasks";
import type { WaitingNote } from "@/lib/waiting-notes";

const label = "text-[11px] font-semibold uppercase tracking-[0.08em] text-neutral-500";
const REASON: Record<WaitingNote["reason"], string> = { assigned: "Given to you", mention: "Mentions you", reply: "New reply" };
const SHOWN = 8;

/** First tab of the project page: what a member needs when they open the site. Their tasks, notes waiting for them, what changed. */
export function TodayTab({ tasks, waiting, notes, snapshots, edits, onSelectNote, onSelectSnapshot }: {
  tasks: MyTasksState;
  waiting: WaitingNote[];
  notes: Note[];
  /** Ready models of the shown assembly, oldest first */
  snapshots: Snapshot[];
  /** Edits read from Onshape with the last update */
  edits: RecentEdit[];
  onSelectNote: (id: string) => void;
  onSelectSnapshot: (id: string) => void;
}) {
  const [all, setAll] = useState(false);
  const news = useMemo(() => [
    ...notes.map((n) => ({
      key: n.id, at: n.created_at, who: n.author_name, open: () => onSelectNote(n.parent_id ?? n.id),
      text: n.parent_id ? "replied" : `wrote a ${KIND_LABEL[n.kind].toLowerCase()}`, body: n.body,
    })),
    ...snapshots.map((s) => ({
      key: s.id, at: s.ready_at ?? s.created_at, who: null, open: () => onSelectSnapshot(s.id),
      text: s.trigger === "version" && s.label ? `New version: ${s.label}` : "Robot model updated", body: null,
    })),
    ...edits.map((e, i) => ({
      key: `e${i}`, at: e.at, who: e.user, open: null,
      text: e.what ? e.what.charAt(0).toLowerCase() + e.what.slice(1) : "edited the document", body: null,
    })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)), [notes, snapshots, edits, onSelectNote, onSelectSnapshot]);

  return (
    <div className="space-y-6 p-4">
      <section>
        <h3 className={`${label} mb-2.5 flex items-center`}>
          My tasks
          <Link href="/tasks" className="ml-auto font-medium normal-case tracking-normal text-neutral-600 hover:text-neutral-900 hover:underline">All tasks</Link>
        </h3>
        <MyTasksList state={tasks} />
      </section>

      {waiting.length > 0 && (
        <section>
          <h3 className={`${label} mb-2.5`}>Notes waiting for you</h3>
          <ul className="space-y-1.5">
            {waiting.slice(0, 6).map(({ note: n, reason }) => (
              <li key={n.id}>
                <button onClick={() => onSelectNote(n.id)} className="block w-full rounded-lg border border-neutral-200 px-2.5 py-2 text-left hover:border-neutral-300 hover:bg-neutral-50"
                  style={{ borderLeft: `3px solid ${KIND_COLOR[n.kind]}` }}>
                  <span className="line-clamp-2 text-[13px] text-neutral-900">{n.body}</span>
                  <span className="mt-0.5 block truncate text-xs text-neutral-500"><b className="font-semibold text-neutral-700">{REASON[reason]}</b>{reason === "reply" ? "" : ` · ${n.author_name}`}{n.part_name ? ` · ${n.part_name}` : ""}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {news.length > 0 && (
        <section>
          <h3 className={`${label} mb-3`}>What&apos;s new</h3>
          <ol className="relative space-y-3.5 before:absolute before:bottom-2 before:left-[13px] before:top-2 before:w-px before:bg-neutral-200">
            {news.slice(0, all ? 40 : SHOWN).map((x) => {
              const row = (
                <>
                  <span className={`z-[1] flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ring-2 ring-white ${x.who ? "bg-neutral-800 text-white" : "bg-[var(--accent)] text-[var(--accent-fg)]"}`}>
                    {x.who ? initialsOf(x.who) || "?" : <Box className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block break-words leading-snug text-neutral-600">{x.who ? <><b className="font-semibold text-neutral-900">{x.who}</b> {x.text}</> : <b className="font-semibold text-neutral-900">{x.text}</b>}</span>
                    {x.body && <span className="block truncate text-neutral-500">{x.body}</span>}
                    <span className="block text-xs text-neutral-400">{timeAgo(x.at)}</span>
                  </span>
                </>
              );
              return (
                <li key={x.key} className="relative text-[13px]">
                  {x.open ? <button onClick={x.open} className="flex w-full gap-2.5 text-left hover:opacity-75">{row}</button> : <div className="flex gap-2.5">{row}</div>}
                </li>
              );
            })}
          </ol>
          {!all && news.length > SHOWN && <button className="mt-3 text-xs font-medium text-neutral-600 hover:text-neutral-900 hover:underline" onClick={() => setAll(true)}>Show older</button>}
        </section>
      )}
    </div>
  );
}
