import type { Note } from "@/lib/types";

export type WaitingNote = { note: Note; reason: "assigned" | "mention" | "reply" };

/**
 * Open notes that wait for this person: given to them, mentioning them without an answer from them yet,
 * or their own note where a teammate wrote last. Earliest due date first, then the newest.
 */
export function waitingNotes(notes: Note[], userId: string, name: string): WaitingNote[] {
  const at = `@${name.toLowerCase()}`;
  const threads = new Map<string, Note[]>();
  for (const n of notes) {
    const root = n.parent_id ?? n.id;
    threads.set(root, [...(threads.get(root) ?? []), n]);
  }
  const out: WaitingNote[] = [];
  for (const n of notes) {
    if (n.parent_id || n.resolved) continue;
    if (n.assignee_id === userId) { out.push({ note: n, reason: "assigned" }); continue; }
    const thread = threads.get(n.id)!.sort((a, b) => a.created_at.localeCompare(b.created_at));
    const afterMine = thread.slice(thread.findLastIndex((x) => x.author_id === userId) + 1);
    if (afterMine.some((x) => x.body.toLowerCase().includes(at))) out.push({ note: n, reason: "mention" });
    else if (n.author_id === userId && afterMine.length > 0) out.push({ note: n, reason: "reply" });
  }
  return out.sort((a, b) =>
    (a.note.due_date ?? "9999").localeCompare(b.note.due_date ?? "9999") || b.note.created_at.localeCompare(a.note.created_at));
}
