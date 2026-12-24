import { ListChecks } from "lucide-react";
import Link from "next/link";
import type { MyTasksState } from "@/lib/useMyTasks";

/** Project page header: opens Tasks and shows how many you have to do */
export function TasksLink({ state: { tasks, today }, className = "" }: { state: MyTasksState; className?: string }) {
  const count = tasks?.length ?? 0;
  const late = tasks?.filter((t) => t.due_date && t.due_date < today).length ?? 0;
  const text = !count ? "Tasks" : `You have ${count} open ${count === 1 ? "task" : "tasks"}${late ? `, ${late} overdue` : ""}`;
  return (
    <Link href="/tasks" className={`btn py-1.5 text-xs ${className}`} title={text} aria-label={text}>
      <ListChecks className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> <span className="hidden sm:inline">Tasks</span>
      {count > 0 && (
        <span className={`rounded-full px-1.5 text-[10px] font-semibold ${late ? "bg-red-100 text-red-700" : "bg-[var(--accent)] text-[var(--accent-fg)]"}`}>{count}</span>
      )}
    </Link>
  );
}
