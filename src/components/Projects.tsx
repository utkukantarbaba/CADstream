"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { initialsOf } from "@/components/ProfileMenu";
import { TeamLogo } from "@/components/TeamLogo";
import { TopBar } from "@/components/TopBar";
import { supabase } from "@/lib/supabase/browser";
import { KIND_COLOR, KIND_LABEL, type Note, PRIORITY_LABEL, PRIORITY_STYLE, type Snapshot, startedText, timeAgo, TRIGGER_LABEL, type Team } from "@/lib/types";
import { displayNameOf, useSession } from "@/lib/useSession";

export function Projects() {
  const session = useSession();
  const router = useRouter();
  useEffect(() => {
    if (session === null) router.replace("/login");
  }, [session, router]);
  return (
    <div className="min-h-full">
      <TopBar />
      {session && <ProjectList displayName={displayNameOf(session)} userId={session.user.id} />}
    </div>
  );
}

type ProjectRow = Team & {
  link: { document_name: string | null; last_export_at: string | null; api_calls_used: number } | null;
  members: number;
  open: number;
  lastActivity: string | null;
};

type Feed = {
  notes: Note[];
  snapshots: { team_id: string; ready_at: string | null; created_at: string; trigger: Snapshot["trigger"] }[];
};

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? "Good night" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

function ProjectList({ displayName, userId }: { displayName: string; userId: string }) {
  const router = useRouter();
  const [projects, setProjects] = useState<ProjectRow[] | null>(null);
  const [feed, setFeed] = useState<Feed>({ notes: [], snapshots: [] });
  // Time of the last load, for "this week" and overdue (render stays pure)
  const [now, setNow] = useState(0);
  const [showNew, setShowNew] = useState(false);
  const [showJoin, setShowJoin] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const sb = supabase();
    const { data, error } = await sb.from("teams").select("*").order("created_at", { ascending: false });
    if (error) setMsg(friendly(error.message));
    const teams = (data as Team[]) ?? [];
    const ids = teams.map((t) => t.id);
    const [{ data: links }, { data: members }, { data: notes }, { data: snaps }] = await Promise.all([
      sb.from("onshape_links").select("team_id, document_name, last_export_at, api_calls_used").in("team_id", ids),
      sb.from("team_members").select("team_id, last_seen_at").in("team_id", ids),
      sb.from("notes").select("*").in("team_id", ids).order("created_at", { ascending: false }).limit(300),
      sb.from("snapshots").select("team_id, ready_at, created_at, trigger").in("team_id", ids).eq("status", "ready")
        .order("created_at", { ascending: false }).limit(20),
    ]);
    const N = (notes as Note[]) ?? [];
    setFeed({ notes: N, snapshots: snaps ?? [] });
    setNow(Date.now());
    setProjects(
      teams.map((t) => {
        const ms = members?.filter((m) => m.team_id === t.id) ?? [];
        const tn = N.filter((n) => n.team_id === t.id);
        return {
          ...t,
          link: links?.find((l) => l.team_id === t.id) ?? null,
          members: ms.length,
          open: tn.filter((n) => !n.parent_id && !n.resolved).length,
          lastActivity: [tn[0]?.created_at, ...ms.map((m) => m.last_seen_at)].filter(Boolean).sort().at(-1) ?? null,
        };
      }).sort((a, b) => (b.lastActivity ?? b.created_at ?? "").localeCompare(a.lastActivity ?? a.created_at ?? "")),
    );
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);
  // "+ New project" in the top bar links here with ?new=1
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("new")) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setShowNew(true);
      window.history.replaceState(null, "", "/projects");
    }
  }, []);

  const teamOf = useMemo(() => new Map((projects ?? []).map((p) => [p.id, p])), [projects]);
  const me = displayName.toLowerCase();
  const roots = feed.notes.filter((n) => !n.parent_id);
  const assigned = roots.filter((n) => n.assignee_id === userId && !n.resolved)
    .sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"));
  // Open notes that are high priority or due within a week, most urgent first
  const weekAhead = now + 7 * 86_400_000;
  const dueTime = (n: Note) => (n.due_date ? Date.parse(`${n.due_date}T23:59:59`) : Infinity);
  const attention = roots.filter((n) => !n.resolved && (n.priority === "high" || n.priority === "critical" || dueTime(n) < weekAhead))
    .sort((a, b) => Number(dueTime(b) < now) - Number(dueTime(a) < now) || (a.priority === "critical" ? -1 : 0) - (b.priority === "critical" ? -1 : 0) || dueTime(a) - dueTime(b));
  const mentions = feed.notes.filter((n) => n.author_id !== userId && n.body.toLowerCase().includes(`@${me}`)).slice(0, 5);
  const weekAgo = now - 7 * 86_400_000;
  const stats = [
    { label: "Projects", value: projects?.length ?? 0 },
    { label: "Open notes", value: roots.filter((n) => !n.resolved).length },
    { label: "Assigned to you", value: assigned.length, hot: assigned.length > 0 },
    { label: "Notes this week", value: feed.notes.filter((n) => Date.parse(n.created_at) > weekAgo).length },
  ];
  const noteLink = (n: Note) => `/t/${teamOf.get(n.team_id)?.slug ?? ""}`;

  return (
    <>
    <section className="border-b-2 border-[var(--accent)] bg-neutral-900 text-white">
      <div className="mx-auto max-w-6xl px-4 pb-6 pt-10">
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <p className="text-sm text-neutral-400">{greeting()},</p>
            <h1 className="text-3xl font-semibold tracking-tight">{displayName}</h1>
          </div>
          <div className="ml-auto flex gap-2">
            <button className="btn-ghost-dark" onClick={() => { setShowJoin(true); setShowNew(false); }}>Join with invite code</button>
            <button className="btn-primary" onClick={() => { setShowNew(true); setShowJoin(false); }}>+ New project</button>
          </div>
        </div>
        <dl className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className={`rounded-xl px-4 py-3 ring-1 ${s.hot ? "bg-[var(--accent)]/10 ring-[var(--accent)]/40" : "bg-white/5 ring-white/10"}`}>
              <dt className="text-xs text-neutral-400">{s.label}</dt>
              <dd className={`font-display text-2xl font-semibold ${s.hot ? "text-[var(--accent)]" : "text-white"}`}>{projects ? s.value : "–"}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
    <main className="mx-auto max-w-6xl px-4 py-8">
      {showNew && <NewProject displayName={displayName} onClose={() => setShowNew(false)} onDone={(slug) => { setShowNew(false); if (slug) router.push(`/t/${slug}`); else load(); }} />}
      {showJoin && <JoinProject displayName={displayName} onClose={() => setShowJoin(false)} onDone={(slug) => { setShowJoin(false); if (slug) router.push(`/t/${slug}`); else load(); }} />}
      {msg && <p className="mb-4 text-sm text-red-600">{msg}</p>}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div>
          <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-neutral-500">Your projects</h2>
          {projects === null ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {[0, 1].map((i) => <div key={i} className="card h-40 animate-pulse bg-neutral-50" />)}
            </div>
          ) : projects.length === 0 ? (
            <div className="card flex flex-col items-center gap-3 p-10 text-center">
              <div className="text-lg font-semibold">No projects yet</div>
              <p className="max-w-md text-sm text-neutral-500">
                Create your first project, connect your Onshape assembly and invite your teammates with the invite code.
              </p>
              <button className="btn-primary" onClick={() => setShowNew(true)}>+ New project</button>
            </div>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2">
              {projects.map((p) => (
                <li key={p.id}>
                  <Link href={`/t/${p.slug}`} className="card group block overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lg">
                    <div className="relative flex h-28 items-center justify-center bg-[radial-gradient(ellipse_at_top,#5a5d62_0%,#34363a_60%,#1f2023_100%)]">
                      {p.logo_url ? <TeamLogo name={p.name} url={p.logo_url} size={64} className="shadow-lg ring-1 ring-white/20" /> : <CubeIcon />}
                      {p.team_number && <span className="chip absolute left-3 top-3">FRC #{p.team_number}</span>}
                      {p.open > 0 && <span className="absolute right-3 top-3 rounded-full bg-[var(--accent)] px-2 py-0.5 text-xs font-semibold text-neutral-950">{p.open} open</span>}
                    </div>
                    <div className="space-y-1 p-4">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-semibold">{p.name}</span>
                        <span className="ml-auto text-neutral-300 transition group-hover:translate-x-0.5 group-hover:text-neutral-900">→</span>
                      </div>
                      <div className="truncate text-sm text-neutral-500">{p.link?.document_name ?? "Onshape not connected"}</div>
                      <div className="flex flex-wrap gap-x-3 pt-1 text-xs text-neutral-400">
                        <span>{p.members} {p.members === 1 ? "member" : "members"}</span>
                        {startedText(p) && <span title={`Started ${startedText(p)!.date}`}>Started {startedText(p)!.ago}</span>}
                        {p.link?.last_export_at && <span>Updated {timeAgo(p.link.last_export_at)}</span>}
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <h2 className="mb-3 mt-8 text-[11px] font-semibold uppercase tracking-[0.08em] text-neutral-500">Recent activity</h2>
          <div className="card divide-y divide-neutral-100">
            {feed.notes.length === 0 && feed.snapshots.length === 0 ? (
              <p className="p-5 text-sm text-neutral-400">Nothing yet. Notes and model updates from all your projects show up here.</p>
            ) : (
              [
                ...feed.notes.slice(0, 12).map((n) => ({ at: n.created_at, key: n.id, el: (
                  <Link href={noteLink(n)} className="flex gap-3 p-3 text-sm hover:bg-neutral-50">
                    <Avatar name={n.author_name} />
                    <div className="min-w-0 flex-1">
                      <div className="text-neutral-600">
                        <b className="text-neutral-900">{n.author_name}</b> {n.parent_id ? "replied" : `wrote a ${KIND_LABEL[n.kind].toLowerCase()}`} in{" "}
                        <b className="text-neutral-900">{teamOf.get(n.team_id)?.name ?? "a project"}</b>
                      </div>
                      <p className="truncate text-neutral-500">{n.body}</p>
                    </div>
                    <span className="shrink-0 text-xs text-neutral-400">{timeAgo(n.created_at)}</span>
                  </Link>
                ) })),
                ...feed.snapshots.slice(0, 6).map((s, i) => ({ at: s.ready_at ?? s.created_at, key: `s${i}`, el: (
                  <Link href={`/t/${teamOf.get(s.team_id)?.slug ?? ""}`} className="flex gap-3 p-3 text-sm hover:bg-neutral-50">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-neutral-900 text-xs text-[var(--accent)]">⟳</span>
                    <div className="min-w-0 flex-1 text-neutral-600">
                      New 3D model from Onshape in <b className="text-neutral-900">{teamOf.get(s.team_id)?.name ?? "a project"}</b>
                      <span className="text-neutral-400"> · {TRIGGER_LABEL[s.trigger]}</span>
                    </div>
                    <span className="shrink-0 text-xs text-neutral-400">{timeAgo(s.ready_at ?? s.created_at)}</span>
                  </Link>
                ) })),
              ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 14).map((x) => <div key={x.key}>{x.el}</div>)
            )}
          </div>
        </div>

        <aside className="space-y-6">
          <div className="card p-4">
            <h3 className="mb-3 flex items-center text-sm font-semibold">Assigned to you <span className="ml-auto rounded-full bg-neutral-100 px-2 text-xs text-neutral-500">{assigned.length}</span></h3>
            {assigned.length === 0 ? <p className="text-xs text-neutral-400">Nothing assigned to you. Notes assigned to you in any project show up here.</p> : (
              <ul className="space-y-2">
                {assigned.slice(0, 8).map((n) => {
                  const overdue = n.due_date && Date.parse(`${n.due_date}T23:59:59`) < now;
                  return (
                    <li key={n.id}>
                      <Link href={noteLink(n)} className="block rounded-lg border border-neutral-200 p-2.5 text-sm hover:border-neutral-300 hover:bg-neutral-50" style={{ borderLeft: `3px solid ${KIND_COLOR[n.kind]}` }}>
                        <p className="line-clamp-2 text-neutral-800">{n.body}</p>
                        <div className="mt-1 flex flex-wrap gap-1.5 text-[11px] text-neutral-500">
                          <span>{teamOf.get(n.team_id)?.name}</span>
                          {n.priority && <span className={`rounded-full px-1.5 font-semibold ${PRIORITY_STYLE[n.priority]}`}>{PRIORITY_LABEL[n.priority]}</span>}
                          {n.due_date && <span className={overdue ? "font-semibold text-red-600" : ""}>Due {new Date(`${n.due_date}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>}
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="card p-4">
            <h3 className="mb-3 text-sm font-semibold">Mentions</h3>
            {mentions.length === 0 ? <p className="text-xs text-neutral-400">When a teammate writes @{displayName}, it shows up here.</p> : (
              <ul className="space-y-2.5">
                {mentions.map((n) => (
                  <li key={n.id}>
                    <Link href={noteLink(n)} className="block text-sm hover:opacity-80">
                      <span className="font-semibold">{n.author_name}</span> <span className="text-xs text-neutral-400">{timeAgo(n.created_at)} · {teamOf.get(n.team_id)?.name}</span>
                      <p className="line-clamp-2 text-neutral-600">{n.body}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="card p-4">
            <h3 className="mb-3 flex items-center text-sm font-semibold">Needs attention <span className="ml-auto rounded-full bg-neutral-100 px-2 text-xs text-neutral-500">{attention.length}</span></h3>
            {attention.length === 0 ? <p className="text-xs text-neutral-400">No high priority or overdue notes in your projects.</p> : (
              <ul className="space-y-2">
                {attention.slice(0, 6).map((n) => {
                  const overdue = !!n.due_date && Date.parse(`${n.due_date}T23:59:59`) < now;
                  return (
                    <li key={n.id}>
                      <Link href={noteLink(n)} className="flex gap-2.5 rounded-lg p-1.5 text-sm hover:bg-neutral-50">
                        <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${overdue || n.priority === "critical" ? "bg-red-500" : "bg-amber-500"}`} />
                        <span className="min-w-0">
                          <span className="line-clamp-2 text-neutral-800">{n.body}</span>
                          <span className="mt-0.5 flex flex-wrap gap-x-2 text-[11px] text-neutral-500">
                            <span>{teamOf.get(n.team_id)?.name}</span>
                            {(n.priority === "high" || n.priority === "critical") && <span className="font-semibold text-red-600">{PRIORITY_LABEL[n.priority]}</span>}
                            {n.due_date && <span className={overdue ? "font-semibold text-red-600" : ""}>{overdue ? "Overdue" : "Due"} {new Date(`${n.due_date}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </main>
    </>
  );
}

function Avatar({ name }: { name: string }) {
  return (
    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-neutral-800 text-[10px] font-bold text-white">
      {initialsOf(name) || "?"}
    </span>
  );
}

function CubeIcon() {
  return (
    <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#c9cbcf" strokeWidth="1.2" strokeLinejoin="round">
      <path d="M12 2 3 7v10l9 5 9-5V7l-9-5Z" />
      <path d="m3 7 9 5 9-5M12 12v10" />
    </svg>
  );
}

/** Short, plain message instead of a raw database error */
function friendly(msg: string) {
  const m = msg.toLowerCase();
  if (m.includes("team_number")) return "Team number must be between 1 and 99999.";
  if (m.includes("invite") || m.includes("not found") || m.includes("invalid")) return "That invite code did not work. Check it and try again.";
  if (m.includes("already")) return "You are already in this project.";
  if (m.includes("not authenticated") || m.includes("jwt")) return "Your session expired. Sign in again.";
  if (m.includes("fetch") || m.includes("network")) return "No connection. Try again in a moment.";
  return "Something went wrong. Try again.";
}

/** Centered dialog over the page, closes with Esc or a click outside */
function Dialog({ title, sub, onClose, children }: { title: string; sub: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 pt-[15vh] backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="card w-full max-w-md p-6 shadow-2xl" role="dialog" aria-modal="true" aria-label={title}>
        <h2 className="text-lg font-semibold tracking-tight text-neutral-900">{title}</h2>
        <p className="mt-1 text-sm text-neutral-500">{sub}</p>
        <div className="mt-5">{children}</div>
      </div>
    </div>
  );
}

function NewProject({ displayName, onDone, onClose }: { displayName: string; onDone: (slug?: string) => void; onClose: () => void }) {
  const [name, setName] = useState("");
  const [number, setNumber] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const num = number.trim() ? Number(number) : null;
    if (num !== null && !(num >= 1 && num <= 99999)) return setMsg("Team number must be between 1 and 99999.");
    setBusy(true);
    const { data, error } = await supabase().rpc("create_team", {
      p_name: name.trim(),
      p_team_number: num,
      p_display_name: displayName,
    });
    setBusy(false);
    if (error) return setMsg(friendly(error.message));
    onDone((data as { slug?: string } | null)?.slug);
  }
  return (
    <Dialog title="New project" sub="You can connect Onshape and invite teammates once it is created." onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-neutral-700">Project name</span>
          <input className="input" placeholder="e.g. 2026 Competition Robot" value={name}
            onChange={(e) => setName(e.target.value)} required minLength={2} autoFocus />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-neutral-700">FRC team number <span className="font-normal text-neutral-400">(optional)</span></span>
          <input className="input" placeholder="6838" inputMode="numeric" maxLength={5} value={number}
            onChange={(e) => setNumber(e.target.value.replace(/\D/g, ""))} />
        </label>
        {msg && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{msg}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn-solid" disabled={busy || name.trim().length < 2}>{busy ? "Creating…" : "Create project"}</button>
        </div>
      </form>
    </Dialog>
  );
}

function JoinProject({ displayName, onDone, onClose }: { displayName: string; onDone: (slug?: string) => void; onClose: () => void }) {
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setBusy(true);
    const { data, error } = await supabase().rpc("join_team", { p_invite_code: code.trim(), p_display_name: displayName });
    setBusy(false);
    if (error) return setMsg(friendly(error.message));
    onDone((data as { slug?: string } | null)?.slug);
  }
  return (
    <Dialog title="Join a project" sub="Ask the project owner for the invite code. It is shown on the project page." onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-neutral-700">Invite code</span>
          <input className="input font-mono" placeholder="e.g. 3fa9c21b04de" value={code}
            onChange={(e) => setCode(e.target.value)} required autoFocus />
        </label>
        {msg && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{msg}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn-solid" disabled={busy || !code.trim()}>{busy ? "Joining…" : "Join project"}</button>
        </div>
      </form>
    </Dialog>
  );
}
