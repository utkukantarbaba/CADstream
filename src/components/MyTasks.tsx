"use client";
import { Check } from "lucide-react";
import Link from "next/link";
import { dueText } from "@/lib/tasks";
import { PRIORITY_LABEL, PRIORITY_STYLE } from "@/lib/types";
import type { MyTasksState } from "@/lib/useMyTasks";

const SHOWN = 5;

/** Your open tasks, most urgent first, with a circle to finish each one */
export function MyTasksList({ state: { tasks, today, error, finish } }: { state: MyTasksState }) {
  if (tasks === null) return <div className="h-12 animate-pulse rounded-lg bg-neutral-100" />;
  return (
    <>
      {error && <p role="alert" className="mb-2 text-xs text-red-600">{error}</p>}
      {tasks.length === 0 ? (!error && <p className="text-[13px] text-neutral-500">Nothing to do right now.</p>) : (
        <ul className="space-y-1.5">
          {tasks.slice(0, SHOWN).map((t) => {
            const late = !!t.due_date && t.due_date < today;
            return (
              <li key={t.id} className="flex items-start gap-2.5 rounded-lg border border-neutral-200 px-2.5 py-2">
                <button onClick={() => finish(t)} title="Mark as done" aria-label={`Mark "${t.title}" as done`}
                  className="mt-px flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border border-neutral-400 text-transparent transition hover:border-neutral-900 hover:text-neutral-500">
                  <Check className="h-3 w-3" strokeWidth={3} aria-hidden />
                </button>
                <Link href="/tasks" className="min-w-0 flex-1 text-[13px] hover:underline">
                  <span className="line-clamp-2 break-words font-medium text-neutral-900">{t.title}</span>
                </Link>
                {t.priority && t.priority !== "low" && <span className={`shrink-0 rounded-full px-1.5 py-px text-[11px] font-semibold ${PRIORITY_STYLE[t.priority]}`}>{PRIORITY_LABEL[t.priority]}</span>}
                {t.due_date && <span className={`shrink-0 text-xs leading-5 ${late ? "font-semibold text-red-600" : "text-neutral-500"}`}>{dueText(t.due_date, today)}</span>}
              </li>
            );
          })}
        </ul>
      )}
      {tasks.length > SHOWN && (
        <Link href="/tasks" className="mt-2 inline-block text-xs font-medium text-neutral-600 hover:text-neutral-900 hover:underline">See all {tasks.length}</Link>
      )}
    </>
  );
}
