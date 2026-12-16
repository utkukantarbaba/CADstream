"use client";
import { useState } from "react";
import { supabase } from "@/lib/supabase/browser";
import { KIND_COLOR, KIND_LABEL, timeAgo, type Note, type NoteKind, type Vec3 } from "@/lib/types";

type Props = {
  teamId: string;
  userId: string;
  userName: string;
  isOwner: boolean;
  notes: Note[];
  pinIndex: Map<string, number>;
  currentSnapshotId: string | null;
  selectedNoteId: string | null;
  onSelectNote: (id: string | null) => void;
  pinMode: boolean;
  setPinMode: (v: boolean) => void;
  pendingPin: Vec3 | null;
  clearPendingPin: () => void;
  onDeleted: (id: string) => void;
};

export function NotesPanel(p: Props) {
  const [kind, setKind] = useState<NoteKind>("note");
  const [body, setBody] = useState("");
  const [filter, setFilter] = useState<"all" | NoteKind | "open">("all");
  const [error, setError] = useState<string | null>(null);

  const roots = p.notes.filter((n) => !n.parent_id);
  const replies = (id: string) =>
    p.notes.filter((n) => n.parent_id === id).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const shown = roots.filter((n) =>
    filter === "all" ? true : filter === "open" ? !n.resolved : n.kind === filter,
  );

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    setError(null);
    const { error } = await supabase().from("notes").insert({
      team_id: p.teamId,
      author_id: p.userId,
      author_name: p.userName,
      kind,
      body: body.trim(),
      position: p.pendingPin,
      snapshot_id: p.currentSnapshotId,
    });
    if (error) return setError(error.message);
    setBody("");
    p.clearPendingPin();
  }

  return (
    <div className="flex h-full flex-col">
      <form onSubmit={add} className="space-y-2.5 border-b border-neutral-200 bg-neutral-50 p-3">
        <h2 className="border-l-2 border-[var(--accent)] pl-2 text-sm font-semibold text-neutral-800">Team notes</h2>
        <div className="flex gap-1">
          {(Object.keys(KIND_LABEL) as NoteKind[]).map((k) => (
            <button type="button" key={k} onClick={() => setKind(k)}
              className="flex-1 rounded-lg border px-2 py-1.5 text-xs font-semibold transition"
              style={{
                borderColor: kind === k ? "#1f1f1f" : "#e5e5e5",
                color: kind === k ? "#fff" : "#525252",
                background: kind === k ? "#1f1f1f" : "#fff",
              }}>
              <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: KIND_COLOR[k] }} />
              {KIND_LABEL[k]}
            </button>
          ))}
        </div>
        <textarea className="input min-h-20" placeholder="Write a note, question or suggestion…"
          value={body} onChange={(e) => setBody(e.target.value)} maxLength={4000} />
        <div className="flex items-center gap-2">
          <button type="button" className="btn" onClick={() => p.setPinMode(!p.pinMode)}>
            {p.pinMode ? "Cancel" : p.pendingPin ? "📍 Pin placed" : "📍 Pin to model"}
          </button>
          {p.pendingPin && !p.pinMode && (
            <button type="button" className="text-xs text-neutral-500 underline" onClick={p.clearPendingPin}>
              remove pin
            </button>
          )}
          <button className="btn-primary ml-auto" disabled={!body.trim()}>Post</button>
        </div>
        {error && <p className="text-xs text-red-600">{error}</p>}
      </form>

      <div className="flex flex-wrap gap-1 px-3 py-2 text-xs">
        {(["all", "open", "note", "question", "suggestion"] as const).map((f) => (
          <button key={f} onClick={() => setFilter(f)}
            className={`rounded-full px-2.5 py-1 font-medium transition ${filter === f ? "bg-neutral-900 text-white" : "text-neutral-500 hover:bg-neutral-100"}`}>
            {f === "all" ? "All" : f === "open" ? "Open" : KIND_LABEL[f]}
          </button>
        ))}
      </div>

      <ul className="flex-1 space-y-2 overflow-y-auto px-3 pb-3">
        {shown.length === 0 && (
          <li className="rounded-xl border border-dashed border-neutral-200 p-6 text-center text-sm text-neutral-400">
            No notes yet. Be the first to leave one!
          </li>
        )}
        {shown.map((n) => (
          <NoteItem key={n.id} note={n} replies={replies(n.id)} pinNo={p.pinIndex.get(n.id)}
            selected={p.selectedNoteId === n.id} onSelect={() => p.onSelectNote(n.id)}
            canDelete={n.author_id === p.userId || p.isOwner} {...p} />
        ))}
      </ul>
    </div>
  );
}

function NoteItem({
  note, replies, pinNo, selected, onSelect, canDelete, teamId, userId, userName, onDeleted,
}: {
  note: Note; replies: Note[]; pinNo?: number; selected: boolean; onSelect: () => void;
  canDelete: boolean; teamId: string; userId: string; userName: string; onDeleted: (id: string) => void;
}) {
  const [delError, setDelError] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [open, setOpen] = useState(false);
  const sb = supabase();

  async function sendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!reply.trim()) return;
    await sb.from("notes").insert({
      team_id: teamId, author_id: userId, author_name: userName,
      kind: "note", body: reply.trim(), parent_id: note.id,
    });
    setReply("");
  }

  return (
    <li onClick={onSelect}
      className={`cursor-pointer rounded-xl border bg-white p-3 text-sm shadow-sm transition hover:shadow-md ${selected ? "border-[var(--accent-ink)] ring-4 ring-[#4aff28]/20" : "border-neutral-200"} ${note.resolved ? "opacity-60" : ""}`}
      style={{ borderLeftWidth: 4, borderLeftColor: KIND_COLOR[note.kind] }}>
      <div className="mb-1 flex items-center gap-2 text-xs">
        {pinNo && (
          <span className="flex h-5 w-5 items-center justify-center rounded-full font-bold text-neutral-950"
            style={{ background: KIND_COLOR[note.kind] }}>{pinNo}</span>
        )}
        <span className="font-semibold" style={{ color: KIND_COLOR[note.kind] }}>{KIND_LABEL[note.kind]}</span>
        <span className="font-medium text-neutral-800">{note.author_name}</span>
        <span className="text-neutral-400">{timeAgo(note.created_at)}</span>
        {note.resolved && <span className="rounded bg-emerald-100 px-1 text-emerald-700">resolved</span>}
      </div>
      <p className="whitespace-pre-wrap break-words">{note.body}</p>

      {replies.length > 0 && (
        <ul className="mt-2 space-y-1 border-l border-neutral-200 pl-2">
          {replies.map((r) => (
            <li key={r.id} className="text-xs">
              <span className="font-medium text-neutral-600">{r.author_name}: </span>
              <span className="whitespace-pre-wrap">{r.body}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-2 flex gap-3 text-xs font-medium text-neutral-500" onClick={(e) => e.stopPropagation()}>
        <button onClick={() => setOpen(!open)}>Reply</button>
        <button onClick={() => sb.from("notes").update({ resolved: !note.resolved }).eq("id", note.id)}>
          {note.resolved ? "Reopen" : "Mark resolved"}
        </button>
        {canDelete && (
          <button className="ml-auto text-red-600" onClick={async () => {
            setDelError(null);
            // Realtime does not deliver filtered DELETE events, so remove it from the list here
            const { error, count } = await sb.from("notes").delete({ count: "exact" }).eq("id", note.id);
            if (error) setDelError(error.message);
            else if (!count) setDelError("You can't delete this note.");
            else onDeleted(note.id);
          }}>
            Delete
          </button>
        )}
      </div>
      {delError && <p className="mt-1 text-xs text-red-600">{delError}</p>}
      {open && (
        <form onSubmit={sendReply} className="mt-2 flex gap-2" onClick={(e) => e.stopPropagation()}>
          <input className="input py-1 text-xs" value={reply} onChange={(e) => setReply(e.target.value)}
            placeholder="Write a reply…" />
          <button className="btn text-xs">Post</button>
        </form>
      )}
    </li>
  );
}
