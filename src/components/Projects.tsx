"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { initialsOf } from "@/components/ProfileMenu";
import { TeamLogo, toSquareDataUrl } from "@/components/TeamLogo";
import { TopBar } from "@/components/TopBar";
import { ensureSchema } from "@/lib/ensure-schema";
import { apiFetch, supabase } from "@/lib/supabase/browser";
import { type Community, KIND_COLOR, KIND_LABEL, type Note, PRIORITY_LABEL, PRIORITY_STYLE, type Snapshot, startedText, timeAgo, TRIGGER_LABEL, type Team } from "@/lib/types";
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

type CommunityRow = Community & { members: number; projects: number };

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
  const [showNewCommunity, setShowNewCommunity] = useState(false);
  const [communities, setCommunities] = useState<CommunityRow[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    await ensureSchema();
    const sb = supabase();
    // Only projects you are a member of (community members can also see their community's other projects)
    const { data: mine } = await sb.from("team_members").select("team_id").eq("user_id", userId);
    const { data, error } = await sb.from("teams").select("*").in("id", (mine ?? []).map((m) => m.team_id)).order("created_at", { ascending: false });
    if (error) setMsg(friendly(error.message));
    const teams = (data as Team[]) ?? [];
    // Communities: missing tables (database not updated yet) just mean none
    const [{ data: cs }, { data: cms }, { data: cts }] = await Promise.all([
      sb.from("communities").select("*").order("name"),
      sb.from("community_members").select("community_id"),
      sb.from("teams").select("id, community_id").not("community_id", "is", null),
    ]);
    setCommunities(((cs as Community[]) ?? []).map((c) => ({
      ...c,
      members: (cms ?? []).filter((m) => m.community_id === c.id).length,
      projects: (cts ?? []).filter((t) => t.community_id === c.id).length,
    })));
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
  }, [userId]);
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
            <button className="btn-ghost-dark" onClick={() => { setShowJoin(true); setShowNew(false); setShowNewCommunity(false); }}>Join with invite code</button>
            <button className="btn-ghost-dark" onClick={() => { setShowNewCommunity(true); setShowNew(false); setShowJoin(false); }}>+ New community</button>
            <button className="btn-primary" onClick={() => { setShowNew(true); setShowJoin(false); setShowNewCommunity(false); }}>+ New project</button>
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
      {showNew && <NewProject displayName={displayName} communities={communities} onClose={() => setShowNew(false)} onDone={(slug) => { setShowNew(false); if (slug) router.push(`/t/${slug}`); else load(); }} />}
      {showJoin && <JoinProject displayName={displayName} onClose={() => setShowJoin(false)} onDone={(href) => { setShowJoin(false); if (href) router.push(href); else load(); }} />}
      {showNewCommunity && <NewCommunity displayName={displayName} onClose={() => setShowNewCommunity(false)} onDone={(slug) => { setShowNewCommunity(false); if (slug) router.push(`/c/${slug}`); else load(); }} />}
      {msg && <p className="mb-4 text-sm text-red-600">{msg}</p>}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div>
          <div className="mb-3 flex items-center">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-neutral-500">Communities</h2>
            <span className="ml-2 text-xs text-neutral-400">Teams and clubs, each with its own projects</span>
          </div>
          {communities.length === 0 ? (
            <div className="card mb-8 flex flex-wrap items-center gap-3 p-4 text-sm">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-neutral-900 text-[var(--accent)]"><GroupIcon /></span>
              <p className="min-w-0 flex-1 text-neutral-600">
                <b className="text-neutral-900">Bring your team together.</b> A community, like your robotics team, holds all its projects in one place. Members see every project in it.
              </p>
              <button className="btn" onClick={() => setShowNewCommunity(true)}>+ New community</button>
            </div>
          ) : (
            <ul className="mb-8 grid gap-3 sm:grid-cols-2">
              {communities.map((c) => (
                <li key={c.id}>
                  <Link href={`/c/${c.slug}`} className="card group flex items-center gap-3 p-3 transition hover:-translate-y-0.5 hover:shadow-lg">
                    <TeamLogo name={c.name} url={c.logo_url} size={44} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold">{c.name}</div>
                      <div className="text-xs text-neutral-500">{c.projects} {c.projects === 1 ? "project" : "projects"} · {c.members} {c.members === 1 ? "member" : "members"}</div>
                    </div>
                    <span className="text-neutral-300 transition group-hover:translate-x-0.5 group-hover:text-neutral-900">→</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}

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
                      {p.community_id && communities.find((c) => c.id === p.community_id) && (
                        <div className="truncate text-xs font-medium text-[var(--accent-ink)]">{communities.find((c) => c.id === p.community_id)!.name}</div>
                      )}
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

function GroupIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="9" cy="8" r="3.2" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" /><circle cx="17" cy="9" r="2.4" /><path d="M16 14.2c2.8.2 5 2.6 5 5.8" />
    </svg>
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
export function friendly(msg: string) {
  const m = msg.toLowerCase();
  if (m.includes("team_number")) return "Team number must be between 1 and 99999.";
  if (m.includes("invite") || m.includes("not found") || m.includes("invalid")) return "That invite code did not work. Check it and try again.";
  if (m.includes("already")) return "You are already in this project.";
  if (m.includes("not authenticated") || m.includes("jwt")) return "Your session expired. Sign in again.";
  if (m.includes("fetch") || m.includes("network")) return "No connection. Try again in a moment.";
  return "Something went wrong. Try again.";
}

/** Centered dialog over the page, closes with Esc or a click outside */
export function Dialog({ title, sub, onClose, children }: { title: string; sub: string; onClose: () => void; children: React.ReactNode }) {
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

export function NewProject({ displayName, communities, community: fixed, onDone, onClose }: {
  displayName: string; communities: Community[]; community?: string; onDone: (slug?: string) => void; onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [community, setCommunity] = useState(fixed ?? "");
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
      ...(community ? { p_community: community } : {}),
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
        {communities.length > 0 && !fixed && (
          <label className="block space-y-1 text-sm">
            <span className="font-medium text-neutral-700">Community <span className="font-normal text-neutral-400">(optional)</span></span>
            <select className="input" value={community} onChange={(e) => setCommunity(e.target.value)}>
              <option value="">None, just me and the people I invite</option>
              {communities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <span className="block text-xs text-neutral-400">Everyone in the community gets access to the project automatically.</span>
          </label>
        )}
        {msg && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{msg}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn-solid" disabled={busy || name.trim().length < 2}>{busy ? "Creating…" : "Create project"}</button>
        </div>
      </form>
    </Dialog>
  );
}

function JoinProject({ displayName, onDone, onClose }: { displayName: string; onDone: (href?: string) => void; onClose: () => void }) {
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setBusy(true);
    // The same box takes a project code or a community code
    const sb = supabase();
    const { data, error } = await sb.rpc("join_team", { p_invite_code: code.trim(), p_display_name: displayName });
    if (!error) {
      setBusy(false);
      const slug = (data as { slug?: string } | null)?.slug;
      return onDone(slug ? `/t/${slug}` : undefined);
    }
    const c = await sb.rpc("join_community", { p_invite_code: code.trim(), p_display_name: displayName });
    setBusy(false);
    if (c.error) return setMsg(friendly(error.message));
    const slug = (c.data as { slug?: string } | null)?.slug;
    onDone(slug ? `/c/${slug}` : undefined);
  }
  return (
    <Dialog title="Join with an invite code" sub="Paste the code for a project or a community. Owners find it on the project or community page." onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-neutral-700">Invite code</span>
          <input className="input font-mono" placeholder="e.g. 3fa9c21b04de" value={code}
            onChange={(e) => setCode(e.target.value)} required autoFocus />
        </label>
        {msg && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{msg}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn-solid" disabled={busy || !code.trim()}>{busy ? "Joining…" : "Join"}</button>
        </div>
      </form>
    </Dialog>
  );
}

function NewCommunity({ displayName, onDone, onClose }: { displayName: string; onDone: (slug?: string) => void; onClose: () => void }) {
  const [name, setName] = useState("");
  const [about, setAbout] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  async function pickPhoto(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return setMsg("Choose an image file");
    if (file.size > 10 * 1024 * 1024) return setMsg("Image is larger than 10 MB");
    setMsg(null);
    setPhoto(await toSquareDataUrl(file).catch(() => null));
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setBusy(true);
    await ensureSchema();
    const { data, error } = await supabase().rpc("create_community", { p_name: name.trim(), p_description: about.trim(), p_display_name: displayName });
    if (error) {
      setBusy(false);
      return setMsg(friendly(error.message));
    }
    const created = data as { id?: string; slug?: string } | null;
    // The photo is optional: if it fails, the community still exists and the photo can be added on its page
    if (photo && created?.id) {
      await apiFetch(`/api/communities/${created.id}/logo`, { method: "POST", body: JSON.stringify({ image: photo }) }).catch(() => {});
    }
    setBusy(false);
    onDone(created?.slug);
  }
  return (
    <Dialog title="New community" sub="A home for your robotics team or club. Add several projects to it and invite members once." onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => photoInput.current?.click()} title="Add a photo or logo"
            className="group relative block rounded-lg ring-1 ring-neutral-200">
            <TeamLogo name={name.trim() || "?"} url={photo} size={56} />
            <span className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/55 text-[10px] font-semibold text-white opacity-0 transition group-hover:opacity-100">{photo ? "Change" : "+ Photo"}</span>
          </button>
          <div className="text-sm">
            <p className="font-medium text-neutral-700">Photo <span className="font-normal text-neutral-400">(optional)</span></p>
            <p className="text-xs text-neutral-500">Your team logo or a team photo. PNG, JPG or WebP.</p>
            <div className="mt-1 flex gap-3 text-xs">
              <button type="button" className="font-medium text-[var(--accent-ink)] hover:underline" onClick={() => photoInput.current?.click()}>{photo ? "Change" : "Choose image"}</button>
              {photo && <button type="button" className="text-neutral-500 hover:text-neutral-800" onClick={() => setPhoto(null)}>Remove</button>}
            </div>
          </div>
          <input ref={photoInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden
            onChange={(e) => { pickPhoto(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-neutral-700">Name</span>
          <input className="input" placeholder="e.g. X-SHARC" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={80} autoFocus />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-neutral-700">About <span className="font-normal text-neutral-400">(optional)</span></span>
          <textarea className="input min-h-20" placeholder="FRC Team 6838 from Istanbul" value={about} onChange={(e) => setAbout(e.target.value)} maxLength={300} />
        </label>
        {msg && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{msg}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn-solid" disabled={busy || name.trim().length < 2}>{busy ? "Creating…" : "Create community"}</button>
        </div>
      </form>
    </Dialog>
  );
}
