import { describe, expect, it } from "vitest";
import type { Note } from "@/lib/types";
import { waitingNotes } from "@/lib/waiting-notes";

const note = (id: string, author_id: string, created_at: string, more: Partial<Note> = {}) => ({
  id, author_id, created_at, team_id: "t", author_name: author_id, kind: "note", body: "text", position: null,
  snapshot_id: null, parent_id: null, resolved: false, ...more,
}) as Note;
const reasons = (notes: Note[]) => waitingNotes(notes, "me", "Deniz").map((w) => [w.note.id, w.reason]);

describe("waitingNotes", () => {
  it("lists open notes given to you, earliest due date first", () => {
    expect(reasons([
      note("a", "x", "1", { assignee_id: "me" }),
      note("b", "x", "1", { assignee_id: "me", due_date: "2026-12-30" }),
      note("c", "x", "1", { assignee_id: "me", resolved: true }),
      note("d", "x", "1", { assignee_id: "x" }),
    ])).toEqual([["b", "assigned"], ["a", "assigned"]]);
  });
  it("keeps a mention until you answer", () => {
    const thread = [note("a", "x", "1"), note("a1", "y", "2", { parent_id: "a", body: "ask @deniz" })];
    expect(reasons(thread)).toEqual([["a", "mention"]]);
    expect(reasons([...thread, note("a2", "me", "3", { parent_id: "a" })])).toEqual([]);
  });
  it("shows your own note when a teammate wrote last", () => {
    const mine = [note("a", "me", "1"), note("a1", "x", "2", { parent_id: "a" })];
    expect(reasons(mine)).toEqual([["a", "reply"]]);
    expect(reasons([...mine, note("a2", "me", "3", { parent_id: "a" })])).toEqual([]);
    expect(reasons([note("b", "me", "1")])).toEqual([]);
  });
});
