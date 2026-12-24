import type { Task } from "@/lib/types";

const PRIORITY_RANK = { critical: 0, high: 1, normal: 2, low: 3 };

/** The local calendar day as yyyy-mm-dd, the same form due dates are stored in */
export function dayKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Whole days from one yyyy-mm-dd day to another (negative when it is in the past) */
export function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** "Today", "Tomorrow", "3 days late", otherwise the date */
export function dueText(due: string, today: string) {
  const n = daysBetween(today, due);
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n < 0) return n === -1 ? "1 day late" : `${-n} days late`;
  const year = due.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric";
  return new Date(`${due}T12:00:00`).toLocaleDateString("en-US", { weekday: n < 7 ? "short" : undefined, month: "short", day: "numeric", year });
}

export type TaskGroup = { key: "late" | "today" | "week" | "later" | "none" | "done"; label: string; tasks: Task[] };

/** Splits tasks by how soon they are due, most urgent first; empty groups are left out */
export function groupTasks(tasks: Task[], today: string): TaskGroup[] {
  const groups: TaskGroup[] = [
    { key: "late", label: "Overdue", tasks: [] },
    { key: "today", label: "Today", tasks: [] },
    { key: "week", label: "Next 7 days", tasks: [] },
    { key: "later", label: "Later", tasks: [] },
    { key: "none", label: "No due date", tasks: [] },
    { key: "done", label: "Done", tasks: [] },
  ];
  const keyOf = (t: Task): TaskGroup["key"] => {
    if (t.status === "done") return "done";
    if (!t.due_date) return "none";
    const n = daysBetween(today, t.due_date);
    return n < 0 ? "late" : n === 0 ? "today" : n <= 7 ? "week" : "later";
  };
  for (const t of tasks) groups.find((g) => g.key === keyOf(t))!.tasks.push(t);
  for (const g of groups) {
    g.tasks.sort((a, b) => g.key === "done"
      ? (b.done_at ?? "").localeCompare(a.done_at ?? "")
      : (a.due_date ?? "").localeCompare(b.due_date ?? "")
        || PRIORITY_RANK[a.priority ?? "normal"] - PRIORITY_RANK[b.priority ?? "normal"]
        || a.created_at.localeCompare(b.created_at));
  }
  return groups.filter((g) => g.tasks.length > 0);
}
