import { describe, expect, it } from "vitest";
import { daysBetween, dueText, groupTasks } from "@/lib/tasks";
import type { Task } from "@/lib/types";

const TODAY = "2026-12-30";
const task = (id: string, t: Partial<Task> = {}): Task => ({
  id, title: id, details: null, status: "todo", priority: null, due_date: null, team_id: null, assignee_id: null,
  assignee_name: null, created_by: null, created_by_name: "", created_at: "2026-12-01T00:00:00Z", done_at: null, ...t,
});

describe("due dates", () => {
  it("counts calendar days across a new year", () => {
    expect(daysBetween(TODAY, "2027-01-02")).toBe(3);
    expect(daysBetween(TODAY, "2026-12-29")).toBe(-1);
  });
  it("says how soon or how late a task is", () => {
    expect(dueText(TODAY, TODAY)).toBe("Today");
    expect(dueText("2026-12-31", TODAY)).toBe("Tomorrow");
    expect(dueText("2026-12-29", TODAY)).toBe("1 day late");
    expect(dueText("2026-12-20", TODAY)).toBe("10 days late");
    expect(dueText("2027-02-01", TODAY)).toBe("Feb 1, 2027");
  });
});

it("groups tasks by urgency, with done ones last whatever their date", () => {
  const groups = groupTasks([
    task("done", { status: "done", due_date: "2026-12-01", done_at: "2026-12-02T00:00:00Z" }),
    task("none"),
    task("later", { due_date: "2027-01-07" }),
    task("week", { due_date: "2027-01-06" }),
    task("today", { due_date: TODAY }),
    task("today-critical", { due_date: TODAY, priority: "critical" }),
    task("late", { due_date: "2026-12-29" }),
  ], TODAY);
  expect(groups.map((g) => [g.key, g.tasks.map((t) => t.id)])).toEqual([
    ["late", ["late"]], ["today", ["today-critical", "today"]], ["week", ["week"]], ["later", ["later"]], ["none", ["none"]], ["done", ["done"]],
  ]);
});
