"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ensureSchema } from "@/lib/ensure-schema";
import { supabase } from "@/lib/supabase/browser";
import { dayKey, dueText, groupTasks } from "@/lib/tasks";
import { PRIORITY_LABEL, PRIORITY_STYLE, type Task } from "@/lib/types";

const SHOWN = 5;

/** Start page card: your open tasks, most urgent first */
export function MyTasks({ userId }: { userId: string }) {
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [today, setToday] = useState("");
  useEffect(() => {
    let live = true;
    (async () => {
      await ensureSchema();
      const { data, error } = await supabase().from("tasks").select("*").eq("assignee_id", userId).neq("status", "done");
      if (!live) return;
      const day = dayKey(new Date());
      setToday(day);
      setFailed(!!error);
      setTasks(groupTasks((data as Task[]) ?? [], day).flatMap((g) => g.tasks));
    })();
    return () => { live = false; };
  }, [userId]);

  return (
    <div className="card p-4">
      <h3 className="mb-3 flex items-center text-sm font-semibold">
        My tasks {tasks && !failed && <span className="ml-auto rounded-full bg-neutral-100 px-2 text-xs text-neutral-500">{tasks.length}</span>}
      </h3>
      {tasks === null ? <div className="h-10 animate-pulse rounded-lg bg-neutral-50" />
        : failed ? <p className="text-xs text-neutral-400">Tasks could not be loaded. Reload the page to try again.</p>
        : tasks.length === 0 ? <p className="text-xs text-neutral-400">No open tasks. Tasks your teammates give you show up here.</p>
        : (
          <ul className="space-y-2">
            {tasks.slice(0, SHOWN).map((t) => (
              <li key={t.id}>
                <Link href="/tasks" className="block rounded-lg border border-neutral-200 p-2.5 text-sm hover:border-neutral-300 hover:bg-neutral-50">
                  <p className="line-clamp-2 text-neutral-800">{t.title}</p>
                  <div className="mt-1 flex flex-wrap gap-1.5 text-[11px] text-neutral-500">
                    {t.priority && <span className={`rounded-full px-1.5 font-semibold ${PRIORITY_STYLE[t.priority]}`}>{PRIORITY_LABEL[t.priority]}</span>}
                    <span className={t.due_date && t.due_date < today ? "font-semibold text-red-600" : ""}>{t.due_date ? dueText(t.due_date, today) : "No due date"}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      <Link href="/tasks" className="mt-3 inline-block text-xs font-medium text-neutral-600 hover:text-neutral-900 hover:underline">
        {tasks && tasks.length > SHOWN ? `See all ${tasks.length} tasks` : "Open Tasks"}
      </Link>
    </div>
  );
}
