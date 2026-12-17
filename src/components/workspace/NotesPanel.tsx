"use client";
import { Camera, Check, ChevronLeft, ChevronRight, Cog, Ellipsis, ListFilter, MapPin, MessageSquare, Search, UserRound, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { initialsOf } from "@/components/ProfileMenu";
import { supabase } from "@/lib/supabase/browser";
import { type CamView, KIND_COLOR, KIND_LABEL, PRIORITY_LABEL, PRIORITY_STYLE, timeAgo, type Note, type NoteKind, type Priority, type Vec3 } from "@/lib/types";

type Props = {
  teamId: string;
  userId: string;
  userName: string;
  isOwner: boolean;
  notes: Note[];
  memberNames: string[];
  /** Members who can be assigned a note */
  people: { id: string; name: string }[];
  /** View-only members can read but not write */
  readOnly?: boolean;
  /** Current camera of the 3D view, saved with a note */
  getView: () => CamView | null;
  /** Part under the pending pin */
  pendingPart: string | null;
  /** Fly the 3D view to a note's saved camera / part */
  onOpenView: (n: Note) => void;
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

type Filter = "open" | "all" | "resolved" | "mine" | "mentions" | "assigned" | "urgent";
type Sort = "newest" | "oldest" | "active" | "priority" | "due";

const PRIORITY_RANK: Record<string, number> = { critical: 0, high: 1, normal: 2, low: 3 };

/** "Dec 20", red when overdue */
function dueLabel(d: string) {
  const date = new Date(`${d}T23:59:59`);
  const text = date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return { text, overdue: date.getTime() < Date.now() };
}

/** "@Name" tokens: a name may contain spaces, so match against the known member names */
function mentionsIn(body: string, names: string[]): string[] {
  const lower = body.toLowerCase();
  return names.filter((n) => lower.includes(`@${n.toLowerCase()}`));
}

/** Renders text with @mentions highlighted */
function RichText({ text, names, me }: { text: string; names: string[]; me: string }) {
  const sorted = [...names].sort((a, b) => b.length - a.length);
  if (sorted.length === 0) return <>{text}</>;
  const re = new RegExp(`(@(?:${sorted.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")}))`, "gi");
  return (
    <>
      {text.split(re).map((part, i) =>
        i % 2 === 1 ? (
          <span key={i} className={`rounded px-0.5 font-semibold ${part.slice(1).toLowerCase() === me.toLowerCase() ? "bg-[#4aff28]/30 text-neutral-900" : "bg-neutral-100 text-neutral-800"}`}>{part}</span>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
}

function Avatar({ name, size = 6 }: { name: string; size?: 5 | 6 | 8 }) {
  return (
    <span className={`flex ${size === 8 ? "h-8 w-8 text-[11px]" : size === 6 ? "h-6 w-6 text-[10px]" : "h-5 w-5 text-[9px]"} shrink-0 items-center justify-center rounded-full bg-neutral-800 font-bold text-white`}>
      {initialsOf(name) || "?"}
    </span>
  );
}

/** Textarea with @mention suggestions */
function MentionBox({ value, onChange, names, placeholder, onSubmit, rows = 3, autoFocus = false, id, dropUp = false }: {
  id?: string; dropUp?: boolean;
  value: string; onChange: (v: string) => void; names: string[]; placeholder: string;
  onSubmit: () => void; rows?: number; autoFocus?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [query, setQuery] = useState<string | null>(null);
  const matches = query === null ? [] : names.filter((n) => n.toLowerCase().startsWith(query.toLowerCase())).slice(0, 5);

  function update(v: string) {
    onChange(v);
    const caret = ref.current?.selectionStart ?? v.length;
    const m = /(^|\s)@([^\s@]*)$/.exec(v.slice(0, caret));
    setQuery(m ? m[2] : null);
  }
  function pick(name: string) {
    const el = ref.current; const caret = el?.selectionStart ?? value.length;
    const before = value.slice(0, caret).replace(/@([^\s@]*)$/, `@${name} `);
    const next = before + value.slice(caret);
    onChange(next); setQuery(null);
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(before.length, before.length); });
  }
  return (
    <div className="relative">
      <textarea id={id} ref={ref} rows={rows} autoFocus={autoFocus} className="input resize-none" placeholder={placeholder} value={value} maxLength={4000}
        onChange={(e) => update(e.target.value)}
        onKeyDown={(e) => {
          if (matches.length && (e.key === "Enter" || e.key === "Tab")) { e.preventDefault(); pick(matches[0]); return; }
          if (e.key === "Escape") setQuery(null);
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); onSubmit(); }
        }} />
      {matches.length > 0 && (
        <ul className={`absolute left-2 z-30 w-52 ${dropUp ? "bottom-full mb-1" : "top-full mt-1"}`} >
          {matches.map((n) => (
            <li key={n}>
              <button type="button" onMouseDown={(e) => { e.preventDefault(); pick(n); }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-neutral-100">
                <Avatar name={n} size={5} /> {n}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function NotesPanel(p: Props) {
  const [kind, setKind] = useState<NoteKind>("note");
  const [body, setBody] = useState("");
  const [filter, setFilter] = useState<Filter>("open");
  const [kindFilter, setKindFilter] = useState<NoteKind | "any">("any");
  const [sort, setSort] = useState<Sort>("newest");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const [details, setDetails] = useState(false);
  const [assignee, setAssignee] = useState("");
  const [priority, setPriority] = useState<Priority | "">("");
  const [due, setDue] = useState("");
  // Camera angle captured from the 3D view, saved with the next note
  const [savedView, setSavedView] = useState<CamView | null>(null);
  const [showFilters, setShowFilters] = useState(false);

  const names = useMemo(() => [...new Set(p.memberNames)], [p.memberNames]);
  const roots = useMemo(() => p.notes.filter((n) => !n.parent_id), [p.notes]);
  const repliesOf = useMemo(() => {
    const m = new Map<string, Note[]>();
    for (const n of p.notes) if (n.parent_id) m.set(n.parent_id, [...(m.get(n.parent_id) ?? []), n]);
    for (const list of m.values()) list.sort((a, b) => a.created_at.localeCompare(b.created_at));
    return m;
  }, [p.notes]);
  const lastActivity = (n: Note) => repliesOf.get(n.id)?.at(-1)?.created_at ?? n.created_at;
  const mentionsMe = (n: Note) =>
    [n, ...(repliesOf.get(n.id) ?? [])].some((x) => x.author_id !== p.userId && mentionsIn(x.body, [p.userName]).length > 0);

  const counts: Record<Filter, number> = {
    open: roots.filter((n) => !n.resolved).length,
    all: roots.length,
    resolved: roots.filter((n) => n.resolved).length,
    mine: roots.filter((n) => n.author_id === p.userId).length,
    mentions: roots.filter(mentionsMe).length,
    assigned: roots.filter((n) => n.assignee_id === p.userId && !n.resolved).length,
    urgent: roots.filter((n) => !n.resolved && (n.priority === "high" || n.priority === "critical")).length,
  };

  const q = search.trim().toLowerCase();
  const shown = roots
    .filter((n) =>
      filter === "all" ? true : filter === "open" ? !n.resolved : filter === "resolved" ? n.resolved
        : filter === "mine" ? n.author_id === p.userId
          : filter === "assigned" ? n.assignee_id === p.userId && !n.resolved
            : filter === "urgent" ? !n.resolved && (n.priority === "high" || n.priority === "critical") : mentionsMe(n))
    .filter((n) => kindFilter === "any" || n.kind === kindFilter)
    .filter((n) => !q || [n, ...(repliesOf.get(n.id) ?? [])].some((x) => x.body.toLowerCase().includes(q) || x.author_name.toLowerCase().includes(q)))
    .sort((a, b) =>
      sort === "priority" ? PRIORITY_RANK[a.priority ?? "normal"] - PRIORITY_RANK[b.priority ?? "normal"] || b.created_at.localeCompare(a.created_at)
        : sort === "due" ? (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999") || b.created_at.localeCompare(a.created_at)
        : sort === "oldest" ? a.created_at.localeCompare(b.created_at)
        : sort === "active" ? lastActivity(b).localeCompare(lastActivity(a))
          : b.created_at.localeCompare(a.created_at));

  async function add() {
    if (!body.trim() || posting) return;
    setError(null);
    setPosting(true);
    const who = p.people.find((m) => m.id === assignee);
    const camera = savedView;
    const extra = {
      ...(camera ? { camera } : {}),
      ...(p.pendingPin && p.pendingPart ? { part_name: p.pendingPart } : {}),
      ...(who ? { assignee_id: who.id, assignee_name: who.name } : {}),
      ...(priority ? { priority } : {}),
      ...(due ? { due_date: due } : {}),
    };
    const { error } = await supabase().from("notes").insert({
      team_id: p.teamId,
      author_id: p.userId,
      author_name: p.userName,
      kind,
      body: body.trim(),
      position: p.pendingPin,
      snapshot_id: p.currentSnapshotId,
      ...extra,
    });
    setPosting(false);
    if (error) return setError(error.message);
    setBody("");
    setAssignee("");
    setPriority("");
    setDue("");
    setSavedView(null);
    p.clearPendingPin();
    if (filter === "resolved") setFilter("open");
  }

  const filtered = filter !== "open" || kindFilter !== "any" || sort !== "newest" || !!q;
  const tiles: { f: Filter; label: string; n: number; tone: string }[] = [
    { f: "open", label: "Open", n: counts.open, tone: "text-neutral-900" },
    { f: "urgent", label: "High priority", n: counts.urgent, tone: counts.urgent ? "text-red-600" : "text-neutral-900" },
    { f: "assigned", label: "For you", n: counts.assigned, tone: counts.assigned ? "text-[var(--accent-ink)]" : "text-neutral-900" },
  ];

  // A selected note opens as a conversation (with ‹ › to the neighbours in the list)
  const selRoot = roots.find((n) => n.id === p.selectedNoteId) ?? null;
  if (selRoot) {
    const list = shown.some((n) => n.id === selRoot.id) ? shown : [...roots].sort((a, b) => b.created_at.localeCompare(a.created_at));
    const i = list.findIndex((n) => n.id === selRoot.id);
    const go = (d: number) => p.onSelectNote(list[(i + d + list.length) % list.length].id);
    const nav = "flex h-7 w-7 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 disabled:opacity-30";
    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex shrink-0 items-center gap-1 border-b border-neutral-200 px-2 py-1.5">
          <button onClick={() => p.onSelectNote(null)} className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900">
            <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> All notes
          </button>
          <span className="ml-auto mr-1 text-xs tabular-nums text-neutral-500">{i + 1} of {list.length}</span>
          <button className={nav} disabled={list.length < 2} onClick={() => go(-1)} aria-label="Previous note"><ChevronLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden /></button>
          <button className={nav} disabled={list.length < 2} onClick={() => go(1)} aria-label="Next note"><ChevronRight className="h-4 w-4" strokeWidth={1.75} aria-hidden /></button>
        </div>
        <NoteItem key={selRoot.id} thread note={selRoot} replies={repliesOf.get(selRoot.id) ?? []} pinNo={p.pinIndex.get(selRoot.id)}
          selected onSelect={() => {}} canDelete={!p.readOnly && (selRoot.author_id === p.userId || p.isOwner)} names={names} {...p} />
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="space-y-3 border-b border-neutral-200 p-4 pb-3">
        <div className="flex items-center gap-2">
          <span className="text-xs text-neutral-500">{counts.all} {counts.all === 1 ? "note" : "notes"}, click one to open it</span>
          <button onClick={() => setShowFilters((v) => !v)} title="Search, filter and sort" aria-label="Search, filter and sort" aria-expanded={showFilters}
            className={`relative ml-auto rounded-md p-1.5 transition ${showFilters ? "bg-neutral-900 text-white" : "text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"}`}>
            <ListFilter className="h-4 w-4" strokeWidth={1.75} aria-hidden />
            {filtered && !showFilters && <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-[var(--accent-ink)]" />}
          </button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {tiles.map((t) => (
            <button key={t.f} onClick={() => setFilter(filter === t.f && t.f !== "open" ? "open" : t.f)}
              className={`rounded-lg px-3 py-2 text-left transition ${filter === t.f ? "bg-white ring-1 ring-neutral-900" : "bg-neutral-100 hover:bg-neutral-200/70"}`}>
              <span className={`block text-xl font-semibold leading-tight tabular-nums ${t.tone}`}>{t.n}</span>
              <span className="block truncate text-[11px] text-neutral-500">{t.label}</span>
            </button>
          ))}
        </div>
        {showFilters && (
          <div className="space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" strokeWidth={1.75} aria-hidden />
              <input className="input py-1.5 pl-7 text-xs" placeholder="Search notes and replies" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <div className="flex flex-wrap gap-1 text-xs">
              {([["open", "Open"], ["urgent", "High priority"], ["assigned", "For me"], ["mentions", "@Me"], ["mine", "Mine"], ["resolved", "Resolved"], ["all", "All"]] as const).map(([f, label]) => (
                <button key={f} onClick={() => setFilter(f)}
                  className={`flex items-center gap-1 rounded-full px-2.5 py-1 font-medium transition ${filter === f ? "bg-neutral-900 text-white" : "text-neutral-500 hover:bg-neutral-100"}`}>
                  {label}
                  <span className={`rounded-full px-1.5 text-[10px] ${filter === f ? "bg-white/20" : "bg-neutral-100"} ${(f === "mentions" || f === "assigned") && counts[f] > 0 && filter !== f ? "bg-[#4aff28]/40 text-neutral-900" : ""}`}>{counts[f]}</span>
                </button>
              ))}
            </div>
            <div className="flex gap-2 text-xs">
              <select className="input flex-1 py-1 text-xs" value={kindFilter} onChange={(e) => setKindFilter(e.target.value as NoteKind | "any")}>
                <option value="any">All types</option>
                {(Object.keys(KIND_LABEL) as NoteKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}s</option>)}
              </select>
              <select className="input flex-1 py-1 text-xs" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                <option value="newest">Newest first</option>
                <option value="active">Recent activity</option>
                <option value="priority">Priority</option>
                <option value="due">Due date</option>
                <option value="oldest">Oldest first</option>
              </select>
            </div>
          </div>
        )}
      </div>

      <ul className="flex-1 space-y-1 overflow-y-auto px-2 py-3">
        {shown.length === 0 && (
          <li className="mx-2 rounded-xl border border-dashed border-neutral-200 p-5 text-center text-sm text-neutral-400">
            {roots.length === 0 ? (
              <>
                <p className="font-medium text-neutral-500">No notes yet</p>
                <p className="mt-1 text-xs">Ask a question, suggest a change or pin a note to a part. Mention teammates with @.</p>
              </>
            ) : q ? "No notes match your search." : "Nothing here."}
          </li>
        )}
        {shown.map((n) => (
          <NoteItem key={n.id} note={n} replies={repliesOf.get(n.id) ?? []} pinNo={p.pinIndex.get(n.id)}
            selected={p.selectedNoteId === n.id} onSelect={() => p.onSelectNote(p.selectedNoteId === n.id ? null : n.id)}
            canDelete={!p.readOnly && (n.author_id === p.userId || p.isOwner)} names={names} {...p} />
        ))}
      </ul>

      {p.readOnly ? (
        <div className="border-t border-neutral-200 bg-neutral-50 px-4 py-3 text-xs text-neutral-500">
          You have view-only access. Ask the project owner if you need to write notes.
        </div>
      ) : (
      <form onSubmit={(e) => { e.preventDefault(); add(); }} className="space-y-2 border-t border-neutral-200 bg-white p-3">
        <div className="flex items-center gap-1">
          {(Object.keys(KIND_LABEL) as NoteKind[]).map((k) => (
            <button type="button" key={k} onClick={() => setKind(k)}
              className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition ${kind === k ? "bg-neutral-900 text-white" : "text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800"}`}>
              <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: KIND_COLOR[k] }} />
              {KIND_LABEL[k]}
            </button>
          ))}
        </div>
        {savedView && (
          <div className="flex items-center gap-2 rounded-md bg-[#4aff28]/15 px-2 py-1 text-xs text-neutral-800">
            <Check className="h-3.5 w-3.5 text-[var(--accent-ink)]" strokeWidth={2} aria-hidden />
            Camera angle attached. Others will open the note from exactly this view.
            <button type="button" className="ml-auto text-neutral-500 hover:text-neutral-900" onClick={() => setSavedView(null)} aria-label="Remove camera angle"><X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /></button>
          </div>
        )}
        {details && (
          <div className="grid grid-cols-2 gap-1.5 text-xs">
            <select className="input col-span-2 py-1 text-xs" value={assignee} onChange={(e) => setAssignee(e.target.value)} aria-label="Assign to">
              <option value="">Not assigned</option>
              {p.people.map((m) => <option key={m.id} value={m.id}>Assign to {m.name}{m.id === p.userId ? " (me)" : ""}</option>)}
            </select>
            <select className="input py-1 text-xs" value={priority} onChange={(e) => setPriority(e.target.value as Priority | "")} aria-label="Priority">
              <option value="">Normal priority</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="low">Low</option>
            </select>
            <input type="date" className="input py-1 text-xs" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Due date" title="Due date" />
          </div>
        )}
        <MentionBox id="new-note" dropUp rows={2} value={body} onChange={setBody} names={names.filter((n) => n !== p.userName)} onSubmit={add}
          placeholder={kind === "question" ? "Ask the team, @ to mention…" : kind === "suggestion" ? "Suggest a change, @ to mention…" : "Write a note, @ to mention…"} />
        <div className="flex items-center gap-2">
          <button type="button" className={`btn px-2 py-1.5 text-xs ${p.pinMode || p.pendingPin ? "border-[var(--accent-ink)] text-[var(--accent-ink)]" : ""}`}
            onClick={() => p.setPinMode(!p.pinMode)} title="Click a spot on the model to attach this note to it (shortcut: P)" aria-label="Pin to model">
            <MapPin className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />{p.pinMode ? "Click the model…" : p.pendingPin ? "Pinned" : null}
          </button>
          {p.pendingPin && !p.pinMode && (
            <button type="button" className="text-xs text-neutral-500 underline" onClick={p.clearPendingPin}>remove</button>
          )}
          <button type="button" className={`btn px-2 py-1.5 text-xs ${savedView ? "border-[var(--accent-ink)] text-[var(--accent-ink)]" : ""}`}
            onClick={() => { const v = p.getView(); setSavedView(savedView ? null : v); if (!v && !savedView) setError("Open the 3D model first to save a camera angle."); }}
            title="Attach the current camera angle of the 3D view to this note" aria-label="Attach camera angle">
            <Camera className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />{savedView ? "Saved" : null}
          </button>
          <button type="button" className={`text-xs font-medium ${details ? "text-neutral-900" : "text-neutral-500 hover:text-neutral-900"}`} onClick={() => setDetails(!details)}>
            {details ? "− Details" : "+ Assign, priority, due"}
          </button>
          <button className="btn-solid ml-auto py-1.5" disabled={!body.trim() || posting} title="Ctrl/⌘ + Enter">
            {posting ? "Posting…" : "Post"}
          </button>
        </div>
        {error && <p className="text-xs text-red-600">{error}</p>}
      </form>
      )}
    </div>
  );
}

function NoteItem({
  note, replies, pinNo, selected, onSelect, canDelete, teamId, userId, userName, onDeleted, names, isOwner, people, readOnly, onOpenView, thread = false,
}: {
  thread?: boolean;
  note: Note; replies: Note[]; pinNo?: number; selected: boolean; onSelect: () => void; names: string[];
  canDelete: boolean; teamId: string; userId: string; userName: string; onDeleted: (id: string) => void; isOwner: boolean;
  people: { id: string; name: string }[]; readOnly?: boolean; onOpenView: (n: Note) => void;
}) {
  const [editDetails, setEditDetails] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [replying, setReplying] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(note.body);
  const sb = supabase();
  const color = KIND_COLOR[note.kind];
  const visibleReplies = showAll || replies.length <= 2 ? replies : replies.slice(-2);

  async function sendReply() {
    if (!reply.trim()) return;
    const { error } = await sb.from("notes").insert({
      team_id: teamId, author_id: userId, author_name: userName,
      kind: "note", body: reply.trim(), parent_id: note.id,
    });
    if (error) return setErr(error.message);
    setReply("");
    setShowAll(true);
  }
  async function saveEdit() {
    if (!draft.trim()) return;
    const { error } = await sb.from("notes").update({ body: draft.trim() }).eq("id", note.id);
    if (error) return setErr(error.message);
    setEditing(false);
  }
  async function setDetail(patch: Partial<Note>) {
    setErr(null);
    const { error } = await sb.from("notes").update(patch).eq("id", note.id);
    if (error) setErr(error.message);
  }
  async function remove(id: string) {
    setErr(null);
    // Realtime does not deliver filtered DELETE events, so remove it from the list here
    const { error, count } = await sb.from("notes").delete({ count: "exact" }).eq("id", id);
    if (error) setErr(error.message);
    else if (!count) setErr("You can't delete this.");
    else onDeleted(id);
  }

  if (thread) {
    const chip = "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold";
    const due = note.due_date ? dueLabel(note.due_date) : null;
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="border-b border-neutral-200 p-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {pinNo && <span className="flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold text-neutral-950" style={{ background: color }} title="Pin number on the model">{pinNo}</span>}
              <span className={chip} style={{ background: `${color}22`, color }}>{KIND_LABEL[note.kind]}</span>
              {note.priority && <span className={`${chip} ${PRIORITY_STYLE[note.priority]}`}>{PRIORITY_LABEL[note.priority]}</span>}
              {note.assignee_name && (
                <span className={`${chip} ${note.assignee_id === userId ? "bg-[#4aff28]/30 text-neutral-900" : "bg-neutral-100 text-neutral-600"}`}>
                  <UserRound className="h-3 w-3" strokeWidth={1.75} aria-hidden />{note.assignee_id === userId ? "You" : note.assignee_name}
                </span>
              )}
              {note.resolved && <span className={`${chip} bg-emerald-50 text-emerald-700`}><Check className="h-3 w-3" strokeWidth={2} aria-hidden />Resolved</span>}
            </div>
            {editing ? (
              <div className="mt-3 space-y-1.5">
                <MentionBox value={draft} onChange={setDraft} names={names} onSubmit={saveEdit} placeholder="Edit note" autoFocus />
                <div className="flex justify-end gap-2 text-xs">
                  <button className="text-neutral-500" onClick={() => { setEditing(false); setDraft(note.body); }}>Cancel</button>
                  <button className="btn-solid px-3 py-1 text-xs" onClick={saveEdit}>Save</button>
                </div>
              </div>
            ) : (
              <p className={`mt-3 whitespace-pre-wrap break-words text-[15px] font-medium leading-snug ${note.resolved ? "text-neutral-400 line-through decoration-neutral-300" : "text-neutral-900"}`}>
                <RichText text={note.body} names={names} me={userName} />
              </p>
            )}
            <p className="mt-2 flex flex-wrap items-center gap-x-1.5 text-xs text-neutral-500">
              <span className="font-medium text-neutral-700">{note.author_name}</span> · {timeAgo(note.created_at)}
              {note.part_name && <> · <span className="inline-flex items-center gap-1"><Cog className="h-3 w-3" strokeWidth={1.75} aria-hidden />{note.part_name}</span></>}
              {due && <> · <span className={due.overdue && !note.resolved ? "font-semibold text-red-600" : ""}>Due {due.text}</span></>}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {(note.camera || note.part_name) && (
                <button className="btn px-2.5 py-1 text-xs" onClick={() => onOpenView(note)} title="Fly the 3D view to this note">
                  <Camera className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> Show on model
                </button>
              )}
              {!readOnly && (
                <button className={note.resolved ? "btn px-2.5 py-1 text-xs" : "btn-primary px-2.5 py-1 text-xs"}
                  onClick={() => sb.from("notes").update({ resolved: !note.resolved }).eq("id", note.id)}>
                  {note.resolved ? "Reopen" : <><Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden /> Resolve</>}
                </button>
              )}
              {!readOnly && (
                <span className="relative">
                  <button className={`btn px-2 py-1 text-xs ${editDetails ? "border-neutral-500" : ""}`} onClick={() => setEditDetails(!editDetails)} aria-label="More" title="Assign, priority, due date, edit, delete">
                    <Ellipsis className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
                  </button>
                </span>
              )}
            </div>
            {editDetails && !readOnly && (
              <div className="mt-3 space-y-2 rounded-lg bg-neutral-50 p-2.5 text-xs">
                <div className="grid grid-cols-2 gap-1.5">
                  <select className="input col-span-2 py-1 text-xs" value={note.assignee_id ?? ""} aria-label="Assign to"
                    onChange={(e) => {
                      const who = people.find((m) => m.id === e.target.value);
                      setDetail({ assignee_id: who?.id ?? null, assignee_name: who?.name ?? null });
                    }}>
                    <option value="">Not assigned</option>
                    {people.map((m) => <option key={m.id} value={m.id}>Assign to {m.name}{m.id === userId ? " (me)" : ""}</option>)}
                  </select>
                  <select className="input py-1 text-xs" value={note.priority ?? ""} aria-label="Priority"
                    onChange={(e) => setDetail({ priority: (e.target.value || null) as Priority | null })}>
                    <option value="">Normal priority</option>
                    <option value="critical">Critical</option>
                    <option value="high">High</option>
                    <option value="low">Low</option>
                  </select>
                  <input type="date" className="input py-1 text-xs" value={note.due_date ?? ""} aria-label="Due date"
                    onChange={(e) => setDetail({ due_date: e.target.value || null })} />
                </div>
                <div className="flex gap-3 font-medium">
                  {note.author_id === userId && !editing && <button className="text-neutral-600 hover:text-neutral-900" onClick={() => { setEditing(true); setEditDetails(false); }}>Edit text</button>}
                  {canDelete && <button className="ml-auto text-red-600 hover:underline" onClick={() => remove(note.id)}>Delete note</button>}
                </div>
              </div>
            )}
            {err && <p className="mt-2 text-xs text-red-600">{err}</p>}
          </div>

          <div className="p-4">
            <h4 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-neutral-500">
              {replies.length ? `${replies.length} ${replies.length === 1 ? "reply" : "replies"}` : "No replies yet"}
            </h4>
            <div className="space-y-3.5">
              {replies.map((r) => (
                <div key={r.id} className="group/r flex gap-2.5 text-sm">
                  <Avatar name={r.author_name} size={8} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="font-semibold text-neutral-900">{r.author_name}</span>
                      <span className="text-neutral-400">{timeAgo(r.created_at)}</span>
                      {!readOnly && (r.author_id === userId || isOwner) && (
                        <button className="ml-auto text-neutral-400 opacity-0 transition hover:text-red-600 group-hover/r:opacity-100" onClick={() => remove(r.id)} title="Delete reply" aria-label="Delete reply"><X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /></button>
                      )}
                    </div>
                    <p className="mt-1 whitespace-pre-wrap break-words rounded-xl rounded-tl-sm bg-neutral-100 px-3 py-2 leading-relaxed text-neutral-800"><RichText text={r.body} names={names} me={userName} /></p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
        {!readOnly && (
          <div className="shrink-0 space-y-2 border-t border-neutral-200 p-3">
            <MentionBox value={reply} onChange={setReply} names={names.filter((n) => n !== userName)} onSubmit={sendReply} rows={2} dropUp placeholder="Reply, @ to mention… (Ctrl/⌘ + Enter)" />
            <div className="flex justify-end">
              <button className="btn-solid py-1.5" disabled={!reply.trim()} onClick={sendReply}>Send</button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <li onClick={onSelect}
      className={`group flex cursor-pointer gap-2.5 rounded-xl px-2 py-2.5 text-sm transition ${selected ? "bg-[#4aff28]/10 ring-1 ring-[var(--accent-ink)]" : "hover:bg-neutral-50"}`}>
      <Avatar name={note.author_name} size={8} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 text-xs">
          <span className="truncate font-semibold text-neutral-900">{note.author_name}</span>
          <span className="shrink-0 text-neutral-400">· {timeAgo(note.created_at)}</span>
          <span className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ background: `${color}1f`, color }}>{KIND_LABEL[note.kind]}</span>
        </div>

        {editing ? (
          <div className="mt-2 space-y-1.5" onClick={(e) => e.stopPropagation()}>
            <MentionBox value={draft} onChange={setDraft} names={names} onSubmit={saveEdit} placeholder="Edit note" autoFocus />
            <div className="flex justify-end gap-2 text-xs">
              <button className="text-neutral-500" onClick={() => { setEditing(false); setDraft(note.body); }}>Cancel</button>
              <button className="btn-solid px-3 py-1 text-xs" onClick={saveEdit}>Save</button>
            </div>
          </div>
        ) : (
          <p className={`mt-1.5 whitespace-pre-wrap break-words rounded-xl rounded-tl-sm bg-neutral-100 px-3 py-2 leading-relaxed ${note.resolved ? "text-neutral-400 line-through decoration-neutral-300" : "text-neutral-800"}`}>
            <RichText text={note.body} names={names} me={userName} />
          </p>
        )}

        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
          {pinNo && (
            <span className="flex items-center gap-1 rounded-full bg-neutral-100 px-2 py-0.5 font-medium text-neutral-600" title="Click the note to highlight its pin on the model">
              <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full text-[8px] font-bold text-neutral-950" style={{ background: color }}>{pinNo}</span>
              Pinned on model
            </span>
          )}
          {note.part_name && (
            <span className="max-w-full truncate rounded-full bg-neutral-100 px-2 py-0.5 font-medium text-neutral-600" title={`Part: ${note.part_name}`}><span className="inline-flex max-w-full items-center gap-1 align-middle"><Cog className="h-3 w-3" strokeWidth={1.75} aria-hidden /><span className="truncate">{note.part_name}</span></span></span>
          )}
          {note.priority && <span className={`rounded-full px-2 py-0.5 font-semibold ${PRIORITY_STYLE[note.priority]}`}>{PRIORITY_LABEL[note.priority]}</span>}
          {note.assignee_name && (
            <span className={`rounded-full px-2 py-0.5 font-medium ${note.assignee_id === userId ? "bg-[#4aff28]/30 text-neutral-900" : "bg-neutral-100 text-neutral-600"}`}><span className="inline-flex items-center gap-1 align-middle"><UserRound className="h-3 w-3" strokeWidth={1.75} aria-hidden />{note.assignee_id === userId ? "You" : note.assignee_name}</span></span>
          )}
          {note.due_date && (() => {
            const d = dueLabel(note.due_date);
            return <span className={`rounded-full px-2 py-0.5 font-medium ${d.overdue && !note.resolved ? "bg-red-100 text-red-700" : "bg-neutral-100 text-neutral-600"}`}>Due {d.text}</span>;
          })()}
          {(note.camera || note.part_name) && (
            <button className="rounded-full bg-neutral-900 px-2 py-0.5 font-medium text-white hover:bg-neutral-700"
              onClick={(e) => { e.stopPropagation(); onOpenView(note); }} title="Show this in the 3D view">
              <span className="inline-flex items-center gap-1 align-middle"><Camera className="h-3 w-3" strokeWidth={1.75} aria-hidden />{note.camera ? "Open view" : "Show part"}</span>
            </button>
          )}
          {note.resolved && <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700"><span className="inline-flex items-center gap-1 align-middle"><Check className="h-3 w-3" strokeWidth={1.75} aria-hidden />Resolved</span></span>}
          {replies.length > 0 && <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-neutral-600"><span className="inline-flex items-center gap-1 align-middle"><MessageSquare className="h-3 w-3" strokeWidth={1.75} aria-hidden />{replies.length}</span></span>}
        </div>

        {editDetails && !readOnly && (
          <div className="mt-2 grid grid-cols-2 gap-1.5 text-xs" onClick={(e) => e.stopPropagation()}>
            <select className="input col-span-2 py-1 text-xs" value={note.assignee_id ?? ""} aria-label="Assign to"
              onChange={(e) => {
                const who = people.find((m) => m.id === e.target.value);
                setDetail({ assignee_id: who?.id ?? null, assignee_name: who?.name ?? null });
              }}>
              <option value="">Not assigned</option>
              {people.map((m) => <option key={m.id} value={m.id}>Assign to {m.name}{m.id === userId ? " (me)" : ""}</option>)}
            </select>
            <select className="input py-1 text-xs" value={note.priority ?? ""} aria-label="Priority"
              onChange={(e) => setDetail({ priority: (e.target.value || null) as Priority | null })}>
              <option value="">Normal priority</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="low">Low</option>
            </select>
            <input type="date" className="input py-1 text-xs" value={note.due_date ?? ""} aria-label="Due date"
              onChange={(e) => setDetail({ due_date: e.target.value || null })} />
          </div>
        )}

        {!readOnly && (
        <div className={`mt-1.5 flex items-center gap-3 text-xs font-medium text-neutral-500 transition ${selected || replying || editDetails ? "" : "xl:opacity-0 xl:group-hover:opacity-100 xl:focus-within:opacity-100"}`} onClick={(e) => e.stopPropagation()}>
          <button className="hover:text-neutral-900" onClick={() => setReplying(!replying)}>Reply</button>
          <button className={note.resolved ? "hover:text-neutral-900" : "text-emerald-700 hover:text-emerald-800"}
            onClick={() => sb.from("notes").update({ resolved: !note.resolved }).eq("id", note.id)}>
            {note.resolved ? "Reopen" : <span className="inline-flex items-center gap-1"><Check className="h-3 w-3" strokeWidth={1.75} aria-hidden />Resolve</span>}
          </button>
          {note.author_id === userId && !editing && <button className="hover:text-neutral-900" onClick={() => setEditing(true)}>Edit</button>}
          <button className={editDetails ? "text-neutral-900" : "hover:text-neutral-900"} onClick={() => setEditDetails(!editDetails)}>Details</button>
          {canDelete && <button className="ml-auto text-red-600 opacity-70 hover:opacity-100" onClick={() => remove(note.id)}>Delete</button>}
        </div>
        )}
        {err && <p className="mt-1 text-xs text-red-600">{err}</p>}

      {replying && !readOnly && (
        <div className="mt-2 space-y-2 border-l-2 border-neutral-200 pl-3" onClick={(e) => e.stopPropagation()}>
          {replies.length > visibleReplies.length && (
            <button className="text-xs font-medium text-neutral-500 hover:text-neutral-900" onClick={() => setShowAll(true)}>
              Show {replies.length - visibleReplies.length} earlier {replies.length - visibleReplies.length === 1 ? "reply" : "replies"}
            </button>
          )}
          {visibleReplies.map((r) => (
            <div key={r.id} className="flex gap-2 text-xs">
              <Avatar name={r.author_name} size={5} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-neutral-800">{r.author_name}</span>
                  <span className="text-neutral-400">{timeAgo(r.created_at)}</span>
                  {!readOnly && (r.author_id === userId || isOwner) && (
                    <button className="ml-auto text-neutral-400 hover:text-red-600" onClick={() => remove(r.id)} title="Delete reply" aria-label="Delete reply"><X className="h-3 w-3" strokeWidth={1.75} aria-hidden /></button>
                  )}
                </div>
                <p className="whitespace-pre-wrap break-words text-neutral-700"><RichText text={r.body} names={names} me={userName} /></p>
              </div>
            </div>
          ))}
          {readOnly ? null : replying ? (
            <div className="space-y-1.5">
              <MentionBox value={reply} onChange={setReply} names={names.filter((n) => n !== userName)} onSubmit={sendReply} rows={2} autoFocus placeholder="Write a reply… (Ctrl/⌘ + Enter)" />
              <div className="flex justify-end gap-2 text-xs">
                <button className="text-neutral-500" onClick={() => { setReplying(false); setReply(""); }}>Cancel</button>
                <button className="btn-solid px-3 py-1 text-xs" disabled={!reply.trim()} onClick={sendReply}>Reply</button>
              </div>
            </div>
          ) : (
            <button className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-left text-xs text-neutral-400 hover:border-neutral-300" onClick={() => setReplying(true)}>
              Reply…
            </button>
          )}
        </div>
      )}
      </div>
    </li>
  );
}
