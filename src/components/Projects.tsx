"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { TeamLogo } from "@/components/TeamLogo";
import { TopBar } from "@/components/TopBar";
import { supabase } from "@/lib/supabase/browser";
import { startedText, timeAgo, type Team } from "@/lib/types";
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
      {session && <ProjectList displayName={displayNameOf(session)} />}
    </div>
  );
}

type ProjectRow = Team & {
  link: { document_name: string | null; last_export_at: string | null } | null;
  members: number;
};

function ProjectList({ displayName }: { displayName: string }) {
  const [projects, setProjects] = useState<ProjectRow[] | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [showJoin, setShowJoin] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const sb = supabase();
    const { data, error } = await sb.from("teams").select("*").order("created_at", { ascending: false });
    if (error) setMsg(error.message);
    const teams = (data as Team[]) ?? [];
    const ids = teams.map((t) => t.id);
    const [{ data: links }, { data: members }] = await Promise.all([
      sb.from("onshape_links").select("team_id, document_name, last_export_at").in("team_id", ids),
      sb.from("team_members").select("team_id").in("team_id", ids),
    ]);
    setProjects(
      teams.map((t) => ({
        ...t,
        link: links?.find((l) => l.team_id === t.id) ?? null,
        members: members?.filter((m) => m.team_id === t.id).length ?? 0,
      })),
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

  return (
    <>
    <section className="border-b-2 border-[var(--accent)] bg-neutral-900 text-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-end gap-4 px-4 py-10">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Your projects</h1>
          <p className="mt-1 text-sm text-neutral-400">Each project connects to one Onshape assembly and has its own members and notes.</p>
        </div>
        <div className="ml-auto flex gap-2">
          <button className="btn-ghost-dark" onClick={() => { setShowJoin(true); setShowNew(false); }}>Join with invite code</button>
          <button className="btn-primary" onClick={() => { setShowNew(true); setShowJoin(false); }}>+ New project</button>
        </div>
      </div>
    </section>
    <main className="mx-auto max-w-6xl px-4 py-8">
      {showNew && <NewProject displayName={displayName} onDone={() => { setShowNew(false); load(); }} />}
      {showJoin && <JoinProject displayName={displayName} onDone={() => { setShowJoin(false); load(); }} />}
      {msg && <p className="mb-4 text-sm text-red-600">{msg}</p>}

      {projects === null ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => <div key={i} className="card h-40 animate-pulse bg-neutral-50" />)}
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
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => (
            <li key={p.id}>
              <Link href={`/t/${p.slug}`} className="card group block overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lg">
                <div className="relative flex h-28 items-center justify-center bg-[radial-gradient(ellipse_at_top,#5a5d62_0%,#34363a_60%,#1f2023_100%)]">
                  {p.logo_url ? <TeamLogo name={p.name} url={p.logo_url} size={64} className="shadow-lg ring-1 ring-white/20" /> : <CubeIcon />}
                  {p.team_number && (
                    <span className="chip absolute left-3 top-3">FRC #{p.team_number}</span>
                  )}
                </div>
                <div className="space-y-1 p-4">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-semibold">{p.name}</span>
                    <span className="ml-auto text-neutral-300 transition group-hover:translate-x-0.5 group-hover:text-neutral-900">→</span>
                  </div>
                  <div className="truncate text-sm text-neutral-500">
                    {p.link?.document_name ?? "Onshape not connected"}
                  </div>
                  <div className="flex gap-3 pt-1 text-xs text-neutral-400">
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
    </main>
    </>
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

function NewProject({ displayName, onDone }: { displayName: string; onDone: () => void }) {
  const [name, setName] = useState("");
  const [number, setNumber] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const { error } = await supabase().rpc("create_team", {
      p_name: name.trim(),
      p_team_number: number ? Number(number) : null,
      p_display_name: displayName,
    });
    if (error) return setMsg(error.message);
    onDone();
  }
  return (
    <form onSubmit={submit} className="card mb-6 grid gap-3 p-5 sm:grid-cols-[1fr_200px_auto] sm:items-end">
      <label className="space-y-1 text-sm">
        <span className="font-medium text-neutral-700">Project name</span>
        <input className="input" placeholder="e.g. 2026 Competition Robot" value={name}
          onChange={(e) => setName(e.target.value)} required minLength={2} autoFocus />
      </label>
      <label className="space-y-1 text-sm">
        <span className="font-medium text-neutral-700">FRC team number (optional)</span>
        <input className="input" placeholder="6838" inputMode="numeric" value={number}
          onChange={(e) => setNumber(e.target.value.replace(/\D/g, ""))} />
      </label>
      <button className="btn-primary">Create</button>
      {msg && <p className="text-sm text-red-600 sm:col-span-3">{msg}</p>}
    </form>
  );
}

function JoinProject({ displayName, onDone }: { displayName: string; onDone: () => void }) {
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const { error } = await supabase().rpc("join_team", { p_invite_code: code.trim(), p_display_name: displayName });
    if (error) return setMsg(error.message);
    onDone();
  }
  return (
    <form onSubmit={submit} className="card mb-6 grid gap-3 p-5 sm:grid-cols-[1fr_auto] sm:items-end">
      <label className="space-y-1 text-sm">
        <span className="font-medium text-neutral-700">Invite code</span>
        <input className="input font-mono" placeholder="e.g. 3fa9c21b04de" value={code}
          onChange={(e) => setCode(e.target.value)} required autoFocus />
      </label>
      <button className="btn-primary">Join</button>
      {msg && <p className="text-sm text-red-600 sm:col-span-2">{msg}</p>}
    </form>
  );
}
