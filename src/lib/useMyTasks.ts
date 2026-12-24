"use client";
import { useCallback, useEffect, useState } from "react";
import { ensureSchema } from "@/lib/ensure-schema";
import { supabase } from "@/lib/supabase/browser";
import { dayKey, groupTasks } from "@/lib/tasks";
import type { Task } from "@/lib/types";

export type MyTasksState = {
  /** Open tasks given to this person, most urgent first; null while loading */
  tasks: Task[] | null;
  /** yyyy-mm-dd, for due dates */
  today: string;
  error: string | null;
  finish: (t: Task) => Promise<void>;
};

/** The signed-in person's open tasks, refreshed when they come back to the tab */
export function useMyTasks(userId: string | undefined): MyTasksState {
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [today, setToday] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    await ensureSchema();
    const { data, error: e } = await supabase().from("tasks").select("*").eq("assignee_id", userId).neq("status", "done");
    const day = dayKey(new Date());
    setToday(day);
    setError(e ? "Tasks could not be loaded. Reload the page to try again." : null);
    setTasks((old) => (e ? old ?? [] : groupTasks((data as Task[]) ?? [], day).flatMap((g) => g.tasks)));
  }, [userId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, [load]);

  const finish = useCallback(async (t: Task) => {
    setTasks((ts) => ts?.filter((x) => x.id !== t.id) ?? ts);
    const { data, error: e } = await supabase().from("tasks").update({ status: "done" }).eq("id", t.id).select();
    await load();
    if (e || !data?.length) setError("That task could not be marked as done. Try again.");
  }, [load]);

  return { tasks, today, error, finish };
}
