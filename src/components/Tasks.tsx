"use client";
import { CalendarDays, Check, ListChecks, Pencil } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { UserAvatar } from "@/components/ProfileMenu";
import { Dialog } from "@/components/Projects";
import { TopBar } from "@/components/TopBar";
import { ensureSchema } from "@/lib/ensure-schema";
import { supabase } from "@/lib/supabase/browser";
import { dayKey, dueText, groupTasks } from "@/lib/tasks";
import { type Person, PRIORITY_LABEL, PRIORITY_STYLE, type Priority, type Task, TASK_STATUS_LABEL, type TaskStatus, type Team } from "@/lib/types";
import { useSession } from "@/lib/useSession";

/** /tasks: jobs given to team members, with due dates */
export function Tasks() {
  const session = useSession();
  const router = useRouter();
  useEffect(() => {
    if (session === null) router.replace("/login");
  }, [session, router]);
  return (
    <div className="min-h-full">
      <TopBar />
      {session && <TaskBoard userId={session.user.id} />}
    </div>
  );
}

type Tab = "mine" | "team" | "given";
type Project = Pick<Team, "id" | "name" | "slug">;
type Fields = Pick<Task, "title" | "details" | "assignee_id" | "due_date" | "priority" | "team_id">;

const STATUS_STYLE: Record<TaskStatus, string> = {
  todo: "border-neutral-200 bg-white text-neutral-600",
  doing: "border-transparent bg-[var(--accent)]/30 text-neutral-900",
  done: "border-transparent bg-neutral-100 text-neutral-500",
};
const EMPTY: Record<Tab, { title: string; sub: string }> = {
  mine: { title: "Nothing to do right now", sub: "Tasks your teammates give you show up here." },
  team: { title: "No tasks here", sub: "Give a teammate their first task and a due date." },
  given: { title: "You have not given any tasks", sub: "Tasks you give to teammates show up here, so you can follow them." },
};

/** The database's own messages for refused changes are written for people; anything else gets a general one */
function taskError(msg: string) {
  if (/^(Only the person|This person|You are not in|This part)/.test(msg)) return msg;
  if (/row-level security/.test(msg)) return "You have view-only access, so you cannot give tasks.";
  if (/jwt/i.test(msg)) return "Your session expired. Sign in again.";
  if (/fetch|network/i.test(msg)) return "No connection. Try again in a moment.";
  return "Something went wrong. Try again.";
}

function TaskBoard({ userId }: { userId: string }) {
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [can, setCan] = useState({ give: false, lead: false });
  const [today, setToday] = useState("");
  const [tab, setTab] = useState<Tab>("mine");
  const [person, setPerson] = useState("");
  const [project, setProject] = useState("");
  const [showDone, setShowDone] = useState(false);
  const [editing, setEditing] = useState<Task | "new" | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const loadTasks = useCallback(async () => {
    const { data, error } = await supabase().from("tasks").select("*").order("created_at", { ascending: false });
    if (error) setMsg("Tasks could not be loaded. Try again in a moment.");
    setToday(dayKey(new Date()));
    setTasks((old) => (error ? old ?? [] : (data as Task[])));
    return (data as Task[] | null) ?? [];
  }, []);

  useEffect(() => {
    let live = true;
    (async () => {
      await ensureSchema();
      const sb = supabase();
      const [{ data: ps }, { data: ts }, { data: give }, { data: lead }, rows] = await Promise.all([
        sb.rpc("site_people"),
        sb.from("teams").select("id, name, slug").order("created_at", { ascending: false }),
        sb.rpc("can_give_tasks"),
        sb.rpc("is_site_lead"),
        loadTasks(),
      ]);
      if (!live) return;
      // With nothing of your own to do, start with what the team is working on
      const open = rows.filter((t) => t.status !== "done");
      if (open.length > 0 && !open.some((t) => t.assignee_id === userId)) setTab("team");
      setPeople(((ps as Person[]) ?? []).sort((a, b) => a.name.localeCompare(b.name)));
      setProjects((ts as Project[]) ?? []);
      setCan({ give: give === true, lead: lead === true });
    })();
    // Teammates' changes show up without a reload, and an old tab catches up (also with the date) when you return to it
    const channel = supabase().channel("tasks")
      .on("postgres_changes", { event: "*", schema: "public", table: "tasks" }, () => loadTasks())
      .subscribe();
    window.addEventListener("focus", loadTasks);
    return () => {
      live = false;
      supabase().removeChannel(channel);
      window.removeEventListener("focus", loadTasks);
    };
  }, [loadTasks, userId]);

  const personOf = useMemo(() => new Map(people.map((p) => [p.user_id, p])), [people]);
  const projectOf = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const all = tasks ?? [];
  const inTab: Record<Tab, Task[]> = {
    mine: all.filter((t) => t.assignee_id === userId),
    team: all,
    given: all.filter((t) => t.created_by === userId && t.assignee_id !== userId),
  };
  const shown = inTab[tab].filter((t) =>
    (!project || t.team_id === project) && (tab === "mine" || !person || (person === "none" ? !t.assignee_id : t.assignee_id === person)));
  const doneCount = shown.filter((t) => t.status === "done").length;
  const groups = groupTasks(shown, today).filter((g) => showDone || g.key !== "done");
  const mineOpen = inTab.mine.filter((t) => t.status !== "done");
  const late = mineOpen.filter((t) => t.due_date && t.due_date < today).length;

  async function setStatus(t: Task, status: TaskStatus) {
    setMsg(null);
    setTasks((ts) => ts!.map((x) => (x.id === t.id ? { ...x, status } : x)));
    const { data, error } = await supabase().from("tasks").update({ status }).eq("id", t.id).select();
    if (error || !data?.length) setMsg(error ? taskError(error.message) : "This task was deleted or given to someone else.");
    await loadTasks();
  }

  return (
    <>
      <section className="border-b-2 border-[var(--accent)] bg-neutral-900 text-white">
        <div className="mx-auto flex max-w-4xl flex-wrap items-end gap-4 px-4 pb-8 pt-10">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">Tasks</h1>
            <p className="mt-1 text-sm text-neutral-400">
              {tasks === null ? "Loading…"
                : mineOpen.length === 0 ? "You have no open tasks."
                : `You have ${mineOpen.length} open ${mineOpen.length === 1 ? "task" : "tasks"}${late ? `, ${late} overdue` : ""}.`}
            </p>
          </div>
          {can.give && <button className="btn-primary ml-auto" onClick={() => setEditing("new")}>+ New task</button>}
        </div>
      </section>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-6">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-full border border-neutral-200 bg-white p-0.5">
            {([["mine", "My tasks"], ["team", "Whole team"], ["given", "Given by me"]] as const).map(([k, label]) => (
              <button key={k} onClick={() => setTab(k)} aria-pressed={tab === k}
                className={`rounded-full px-3 py-1.5 text-sm font-medium transition ${tab === k ? "bg-neutral-900 text-white" : "text-neutral-600 hover:text-neutral-900"}`}>
                {label} <span className="ml-0.5 text-xs opacity-60">{inTab[k].filter((t) => t.status !== "done").length}</span>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            {tab !== "mine" && (
              <select className="input w-auto py-1.5" value={person} onChange={(e) => setPerson(e.target.value)} aria-label="Filter by person">
                <option value="">Everyone</option>
                {people.map((p) => <option key={p.user_id} value={p.user_id}>{p.name}</option>)}
                <option value="none">Not assigned</option>
              </select>
            )}
            {projects.length > 1 && (
              <select className="input w-auto max-w-48 py-1.5" value={project} onChange={(e) => setProject(e.target.value)} aria-label="Filter by project">
                <option value="">All projects</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            )}
          </div>
        </div>

        {msg && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{msg}</p>}

        {tasks === null ? (
          <div className="card h-56 animate-pulse bg-neutral-50" />
        ) : groups.length === 0 ? (
          <div className="card flex flex-col items-center gap-2 p-10 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-neutral-900 text-[var(--accent)]"><ListChecks className="h-6 w-6" strokeWidth={1.75} /></span>
            <div className="mt-1 text-lg font-semibold">{EMPTY[tab].title}</div>
            <p className="text-sm text-neutral-500">{EMPTY[tab].sub}</p>
            {can.give && tab !== "mine" && <button className="btn-solid mt-2" onClick={() => setEditing("new")}>+ New task</button>}
          </div>
        ) : groups.map((g) => (
          <section key={g.key}>
            <h2 className={`mb-2 text-sm font-semibold ${g.key === "late" ? "text-red-600" : "text-neutral-700"}`}>
              {g.label} <span className="font-normal text-neutral-400">{g.tasks.length}</span>
            </h2>
            <ul className="card divide-y divide-neutral-100 overflow-hidden">
              {g.tasks.map((t) => (
                <TaskRow key={t.id} task={t} today={today} userId={userId} showPerson={tab !== "mine"}
                  person={t.assignee_id ? personOf.get(t.assignee_id) : undefined}
                  project={t.team_id ? projectOf.get(t.team_id) : undefined}
                  canEdit={t.created_by === userId || can.lead}
                  onStatus={(s) => setStatus(t, s)} onEdit={() => setEditing(t)} />
              ))}
            </ul>
          </section>
        ))}

        {doneCount > 0 && (
          <button className="text-sm font-medium text-neutral-500 hover:text-neutral-900" onClick={() => setShowDone(!showDone)}>
            {showDone ? "Hide done tasks" : `Show ${doneCount} done ${doneCount === 1 ? "task" : "tasks"}`}
          </button>
        )}
      </main>

      {editing && (
        <TaskDialog task={editing === "new" ? null : editing} people={people} projects={projects} userId={userId}
          start={{ assignee: tab !== "mine" && person !== "none" ? person : "", project }}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); setMsg(null); loadTasks(); }} />
      )}
    </>
  );
}

function TaskRow({ task: t, today, userId, showPerson, person, project, canEdit, onStatus, onEdit }: {
  task: Task; today: string; userId: string; showPerson: boolean; person?: Person; project?: Project;
  canEdit: boolean; onStatus: (s: TaskStatus) => void; onEdit: () => void;
}) {
  const done = t.status === "done";
  const canMove = canEdit || t.assignee_id === userId;
  const late = !done && !!t.due_date && t.due_date < today;
  const name = person?.name ?? t.assignee_name;
  return (
    <li className="flex items-start gap-3 px-4 py-3">
      <button onClick={() => onStatus(done ? "todo" : "done")} disabled={!canMove} aria-pressed={done}
        aria-label={done ? `Reopen "${t.title}"` : `Mark "${t.title}" as done`} title={canMove ? (done ? "Reopen" : "Mark as done") : "Only the person doing it, or who gave it, can finish it"}
        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${
          done ? "border-[var(--accent)] bg-[var(--accent)] text-neutral-900" : "border-neutral-400 text-transparent enabled:hover:border-neutral-900 enabled:hover:text-neutral-400"} disabled:opacity-50`}>
        <Check className="h-3 w-3" strokeWidth={3} aria-hidden />
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={`break-words text-sm font-medium ${done ? "text-neutral-400 line-through" : "text-neutral-900"}`}>{t.title}</span>
          {t.priority && !done && <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${PRIORITY_STYLE[t.priority]}`}>{PRIORITY_LABEL[t.priority]}</span>}
        </div>
        {t.details && !done && <p className="mt-0.5 whitespace-pre-line break-words text-sm text-neutral-500">{t.details}</p>}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-500">
          {showPerson && (
            <span className="inline-flex items-center gap-1.5 font-medium text-neutral-700">
              {name ? <><UserAvatar name={name} url={person?.avatar_url} size={18} />{t.assignee_id === userId ? "You" : name}</> : "Not assigned"}
            </span>
          )}
          {t.due_date && !done && (
            <span className={`inline-flex items-center gap-1 ${late ? "font-semibold text-red-600" : ""}`} title={`Due ${t.due_date}`}>
              <CalendarDays className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />{dueText(t.due_date, today)}
            </span>
          )}
          {project && <Link href={`/t/${project.slug}`} className="max-w-48 truncate hover:text-neutral-900 hover:underline">{project.name}</Link>}
          <span>{t.created_by === userId ? "Given by you" : `Given by ${t.created_by_name || "a teammate"}`}</span>
        </div>
      </div>
      {canMove ? (
        <select value={t.status} onChange={(e) => onStatus(e.target.value as TaskStatus)} aria-label={`Status of "${t.title}"`}
          className={`shrink-0 rounded-full border px-2 py-1 text-xs font-medium outline-none focus:ring-2 focus:ring-neutral-900/20 ${STATUS_STYLE[t.status]}`}>
          {(Object.keys(TASK_STATUS_LABEL) as TaskStatus[]).map((s) => <option key={s} value={s}>{TASK_STATUS_LABEL[s]}</option>)}
        </select>
      ) : (
        <span className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium ${STATUS_STYLE[t.status]}`}>{TASK_STATUS_LABEL[t.status]}</span>
      )}
      {canEdit && (
        <button onClick={onEdit} aria-label={`Edit "${t.title}"`} title="Edit" className="shrink-0 rounded-md p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-900">
          <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
        </button>
      )}
    </li>
  );
}

function TaskDialog({ task, people, projects, userId, start, onSaved, onClose }: {
  task: Task | null; people: Person[]; projects: Project[]; userId: string;
  start: { assignee: string; project: string }; onSaved: () => void; onClose: () => void;
}) {
  const [title, setTitle] = useState(task?.title ?? "");
  const [details, setDetails] = useState(task?.details ?? "");
  const [assignee, setAssignee] = useState(task ? task.assignee_id ?? "" : start.assignee);
  const [due, setDue] = useState(task?.due_date ?? "");
  const [priority, setPriority] = useState<Priority | "">(task?.priority ?? "");
  const [project, setProject] = useState(task ? task.team_id ?? "" : start.project);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function run(action: PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>) {
    setBusy(true);
    setMsg(null);
    const { data, error } = await action;
    setBusy(false);
    if (error) setMsg(taskError(error.message));
    else if (!data?.length) setMsg("This task no longer exists.");
    else onSaved();
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const fields: Fields = {
      title: title.trim(), details: details.trim() || null, assignee_id: assignee || null,
      due_date: due || null, priority: priority || null, team_id: project || null,
    };
    const table = supabase().from("tasks");
    run(task ? table.update(fields).eq("id", task.id).select() : table.insert(fields).select());
  }

  const label = "font-medium text-neutral-700";
  // Someone who left the team keeps the task until it is given to somebody else
  const gone = task?.assignee_id && !people.some((p) => p.user_id === task.assignee_id) ? task : null;
  return (
    <Dialog title={task ? "Edit task" : "New task"} sub="Everyone in the team can see it." onClose={onClose}>
      <form onSubmit={submit} className="space-y-4 text-sm">
        <label className="block space-y-1">
          <span className={label}>What needs to be done?</span>
          <input className="input" placeholder="e.g. Print the new intake brackets" value={title} maxLength={140}
            onChange={(e) => setTitle(e.target.value)} required autoFocus />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className={label}>Who does it?</span>
            <select className="input" value={assignee} onChange={(e) => setAssignee(e.target.value)}>
              <option value="">Not assigned</option>
              {gone && <option value={gone.assignee_id!}>{gone.assignee_name} (left the team)</option>}
              {people.map((p) => <option key={p.user_id} value={p.user_id}>{p.name}{p.user_id === userId ? " (you)" : ""}</option>)}
            </select>
          </label>
          <label className="block space-y-1">
            <span className={label}>Due date</span>
            <input type="date" className="input" value={due} onChange={(e) => setDue(e.target.value)} />
          </label>
          <label className="block space-y-1">
            <span className={label}>Priority</span>
            <select className="input" value={priority} onChange={(e) => setPriority(e.target.value as Priority | "")}>
              <option value="">Normal</option>
              {(["low", "high", "critical"] as const).map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}
            </select>
          </label>
          <label className="block space-y-1">
            <span className={label}>Project</span>
            <select className="input" value={project} onChange={(e) => setProject(e.target.value)}>
              <option value="">None</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
        </div>
        <label className="block space-y-1">
          <span className={label}>Details <span className="font-normal text-neutral-400">(optional)</span></span>
          <textarea className="input min-h-20" value={details} maxLength={2000} onChange={(e) => setDetails(e.target.value)} />
        </label>
        {msg && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-red-700">{msg}</p>}
        <div className="flex items-center justify-end gap-2 pt-1">
          {task && (
            <button type="button" disabled={busy} className="mr-auto rounded-md px-2 py-1.5 font-medium text-red-600 hover:bg-red-50"
              onClick={() => confirmDelete ? run(supabase().from("tasks").delete().eq("id", task.id).select()) : setConfirmDelete(true)}>
              {confirmDelete ? "Delete for good?" : "Delete"}
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={busy || !title.trim()}>{busy ? "Saving…" : task ? "Save" : "Add task"}</button>
        </div>
      </form>
    </Dialog>
  );
}
