"use client";
import { ListChecks } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ensureSchema } from "@/lib/ensure-schema";
import { supabase } from "@/lib/supabase/browser";
import { dayKey } from "@/lib/tasks";

/** Project page header: opens Tasks and shows how many you have to do, so members see it where they land */
export function TasksLink({ userId, className = "" }: { userId: string; className?: string }) {
  const [open, setOpen] = useState<{ count: number; late: number } | null>(null);
  useEffect(() => {
    let live = true;
    const load = async () => {
      await ensureSchema();
      const { data } = await supabase().from("tasks").select("due_date").eq("assignee_id", userId).neq("status", "done");
      const today = dayKey(new Date());
      if (live && data) setOpen({ count: data.length, late: data.filter((t) => t.due_date && t.due_date < today).length });
    };
    load();
    window.addEventListener("focus", load);
    return () => {
      live = false;
      window.removeEventListener("focus", load);
    };
  }, [userId]);
  const text = !open?.count ? "Tasks" : `You have ${open.count} open ${open.count === 1 ? "task" : "tasks"}${open.late ? `, ${open.late} overdue` : ""}`;
  return (
    <Link href="/tasks" className={`btn py-1.5 text-xs ${className}`} title={text} aria-label={text}>
      <ListChecks className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> <span className="hidden sm:inline">Tasks</span>
      {!!open?.count && (
        <span className={`rounded-full px-1.5 text-[10px] font-semibold ${open.late ? "bg-red-100 text-red-700" : "bg-[var(--accent)] text-[var(--accent-fg)]"}`}>{open.count}</span>
      )}
    </Link>
  );
}
