"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { UserAvatar } from "@/components/ProfileMenu";
import { Dialog, friendly, NewProject } from "@/components/Projects";
import { LogoEditor, TeamLogo } from "@/components/TeamLogo";
import { TopBar } from "@/components/TopBar";
import { ensureSchema } from "@/lib/ensure-schema";
import { supabase } from "@/lib/supabase/browser";
import { type Community, type CommunityMember, type CommunityRequest, startedText, type Team, timeAgo } from "@/lib/types";
import { displayNameOf, useSession } from "@/lib/useSession";

type Project = Team & { joined: boolean; updated: string | null; doc: string | null };

/** A community (robotics team, club): its projects and members */
export function CommunityPage() {
  const slug = decodeURIComponent(String(useParams<{ slug: string }>().slug ?? ""));
  const session = useSession();
  const router = useRouter();
  useEffect(() => {
    if (session === null) router.replace(`/login?next=/c/${encodeURIComponent(slug)}`);
  }, [session, router, slug]);
  return (
    <div className="min-h-full">
      <TopBar />
      {session && <CommunityView slug={slug} userId={session.user.id} displayName={displayNameOf(session)} />}
    </div>
  );
}

function CommunityView({ slug, userId, displayName }: { slug: string; userId: string; displayName: string }) {
  const router = useRouter();
  const [community, setCommunity] = useState<Community | null | undefined>(undefined);
  const [members, setMembers] = useState<CommunityMember[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [owned, setOwned] = useState<Team[]>([]);
  // Pending requests to move a project in: all of them for the owner, your own for everyone else
  const [requests, setRequests] = useState<CommunityRequest[]>([]);
  const [showNew, setShowNew] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    await ensureSchema();
    const sb = supabase();
    const { data: c } = await sb.from("communities").select("*").eq("slug", slug).maybeSingle();
    if (!c) return setCommunity(null);
    const [{ data: ms }, { data: ts }, { data: mine }, { data: rq }] = await Promise.all([
      sb.from("community_members").select("*").eq("community_id", c.id).order("joined_at"),
      sb.from("teams").select("*").eq("community_id", c.id).order("created_at", { ascending: false }),
      sb.from("team_members").select("team_id, role").eq("user_id", userId),
      sb.from("community_requests").select("*").eq("community_id", c.id).eq("status", "pending").order("created_at"),
    ]);
    setRequests((rq as CommunityRequest[]) ?? []);
    const myTeams = new Map((mine ?? []).map((m) => [m.team_id as string, m.role as string]));
    const teams = (ts as Team[]) ?? [];
    const { data: links } = await sb.from("onshape_links").select("team_id, document_name, last_export_at").in("team_id", teams.filter((t) => myTeams.has(t.id)).map((t) => t.id));
    setCommunity(c as Community);
    setMembers((ms as CommunityMember[]) ?? []);
    setProjects(teams.map((t) => {
      const l = links?.find((x) => x.team_id === t.id);
      return { ...t, joined: myTeams.has(t.id), updated: l?.last_export_at ?? null, doc: l?.document_name ?? null };
    }));
    // Your own projects that are not in a community yet, to add them here
    const ownedIds = [...myTeams].filter(([, r]) => r === "owner").map(([id]) => id);
    const { data: own } = ownedIds.length ? await sb.from("teams").select("*").in("id", ownedIds).is("community_id", null) : { data: [] };
    setOwned((own as Team[]) ?? []);
  }, [slug, userId]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const me = members.find((m) => m.user_id === userId);
  const admin = me?.role === "owner" || me?.role === "admin";
  const isOwner = me?.role === "owner";
  const decide = async (r: CommunityRequest, accept: boolean) => {
    setBusy(r.id);
    const { error } = await supabase().rpc("decide_community_request", { p_request: r.id, p_accept: accept });
    setBusy(null);
    if (error) setMsg(friendlyMove(error.message));
    load();
  };
  const cancelRequest = async (r: CommunityRequest) => {
    setBusy(r.id);
    const { error } = await supabase().rpc("cancel_community_request", { p_request: r.id });
    setBusy(null);
    if (error) setMsg(friendlyMove(error.message));
    load();
  };
  const ownerName = members.find((m) => m.role === "owner")?.display_name || "the owner";
  const pendingTeams = new Set(requests.filter((r) => r.requested_by === userId).map((r) => r.team_id));
  const movable = owned.filter((t) => !pendingTeams.has(t.id));

  const open = async (p: Project) => {
    if (p.joined) return router.push(`/t/${p.slug}`);
    setBusy(p.id);
    const { error } = await supabase().rpc("join_community_project", { p_team: p.id, p_display_name: displayName });
    setBusy(null);
    if (error) return setMsg(friendly(error.message));
    router.push(`/t/${p.slug}`);
  };
  const newCode = async () => {
    if (!community) return;
    const { data, error } = await supabase().rpc("update_community", { p_community: community.id, p_name: null, p_description: null, p_new_code: true });
    if (error) return setMsg(friendly(error.message));
    setCommunity(data as Community);
  };
  const leave = async () => {
    if (!community || !confirmLeave()) return;
    const { error } = await supabase().from("community_members").delete().eq("community_id", community.id).eq("user_id", userId);
    if (error) return setMsg(friendly(error.message));
    router.push("/projects");
  };

  if (community === undefined) {
    return <div className="mx-auto max-w-6xl px-4 py-10"><div className="card h-40 animate-pulse bg-neutral-50" /></div>;
  }
  if (community === null) {
    return (
      <main className="mx-auto max-w-md px-4 py-16 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">Community not found</h1>
        <p className="mt-2 text-sm text-neutral-500">It does not exist, or you are not a member yet. Ask a member for the invite code and use Join with invite code on your projects page.</p>
        <Link href="/projects" className="btn-solid mt-6 inline-flex">Go to my projects</Link>
      </main>
    );
  }

  const owners = members.filter((m) => m.role !== "member");
  return (
    <>
      <section className="border-b-2 border-[var(--accent)] bg-neutral-900 text-white">
        <div className="mx-auto max-w-6xl px-4 pb-7 pt-8">
          <Link href="/projects" className="text-xs text-neutral-400 hover:text-white">← My projects</Link>
          <div className="mt-4 flex flex-wrap items-center gap-4">
            {admin ? (
              <LogoEditor endpoint={`/api/communities/${community.id}/logo`} name={community.name} url={community.logo_url ?? null}
                size={64} what="community photo" onChange={(logo_url) => setCommunity((c) => (c ? { ...c, logo_url } : c))} />
            ) : (
              <TeamLogo name={community.name} url={community.logo_url} size={64} className="ring-1 ring-white/20" />
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--accent)]">Community</p>
              <h1 className="text-3xl font-semibold tracking-tight">{community.name}</h1>
              {community.description && <p className="mt-1 max-w-2xl text-sm text-neutral-300">{community.description}</p>}
            </div>
            <div className="ml-auto flex flex-wrap gap-2">
              {movable.length > 0 && <button className="btn-ghost-dark" onClick={() => setShowAdd(true)}>{isOwner ? "Add a project you own" : "Move a project here"}</button>}
              <button className="btn-primary" onClick={() => setShowNew(true)}>+ New project</button>
            </div>
          </div>
          <dl className="mt-6 grid max-w-xl grid-cols-3 gap-3">
            {[["Projects", projects.length], ["Members", members.length], ["You joined", projects.filter((p) => p.joined).length]].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-white/5 px-4 py-3 ring-1 ring-white/10">
                <dt className="text-xs text-neutral-400">{k}</dt>
                <dd className="font-display text-2xl font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-4 py-8">
        {showNew && (
          <NewProject displayName={displayName} communities={[community]} community={community.id} onClose={() => setShowNew(false)}
            onDone={(s) => { setShowNew(false); if (s) router.push(`/t/${s}`); else load(); }} />
        )}
        {showAdd && <AddProject community={community} owned={movable} direct={isOwner} ownerName={ownerName} displayName={displayName} onClose={() => setShowAdd(false)} onDone={() => { setShowAdd(false); load(); }} />}
        {msg && <p className="mb-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{msg}</p>}

        <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
          <div>
            <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-neutral-500">Projects</h2>
            {projects.length === 0 ? (
              <div className="card flex flex-col items-center gap-3 p-10 text-center">
                <div className="text-lg font-semibold">No projects yet</div>
                <p className="max-w-md text-sm text-neutral-500">Create the first one, for example your competition robot, or add a project you already own. Every member of {community.name} will see it.</p>
                <button className="btn-solid" onClick={() => setShowNew(true)}>+ New project</button>
              </div>
            ) : (
              <ul className="grid gap-4 sm:grid-cols-2">
                {projects.map((p) => (
                  <li key={p.id}>
                    <button onClick={() => open(p)} disabled={busy === p.id} className="card group block w-full overflow-hidden text-left transition hover:-translate-y-0.5 hover:shadow-lg">
                      <div className="relative flex h-24 items-center justify-center bg-[radial-gradient(ellipse_at_top,#5a5d62_0%,#34363a_60%,#1f2023_100%)]">
                        <TeamLogo name={p.name} url={p.logo_url} size={52} className="shadow-lg ring-1 ring-white/20" />
                        {p.team_number && <span className="chip absolute left-3 top-3">FRC #{p.team_number}</span>}
                        {!p.joined && <span className="absolute right-3 top-3 rounded-full bg-white/15 px-2 py-0.5 text-xs font-medium text-white">Not joined</span>}
                      </div>
                      <div className="space-y-1 p-4">
                        <div className="flex items-center gap-2">
                          <span className="truncate font-semibold">{p.name}</span>
                          <span className={`ml-auto shrink-0 text-xs font-semibold ${p.joined ? "text-neutral-400 group-hover:text-neutral-900" : "text-[var(--accent-ink)]"}`}>
                            {busy === p.id ? "Joining…" : p.joined ? "Open →" : "Join and open →"}
                          </span>
                        </div>
                        <div className="truncate text-sm text-neutral-500">{p.joined ? (p.doc ?? "Onshape not connected") : "Join to see the model and notes"}</div>
                        <div className="flex flex-wrap gap-x-3 pt-1 text-xs text-neutral-400">
                          {startedText(p) && <span>Started {startedText(p)!.ago}</span>}
                          {p.updated && <span>Updated {timeAgo(p.updated)}</span>}
                        </div>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <aside className="space-y-6">
            {isOwner && requests.length > 0 && (
              <div className="card border-[var(--accent-ink)]/40 p-4">
                <h3 className="flex items-center text-sm font-semibold">Requests to add a project <span className="ml-auto rounded-full bg-[var(--accent)] px-2 text-xs font-semibold text-black">{requests.length}</span></h3>
                <p className="mt-1 text-xs text-neutral-500">Accepted projects become visible to every member.</p>
                <ul className="mt-3 space-y-3">
                  {requests.map((r) => (
                    <li key={r.id} className="rounded-lg bg-neutral-50 p-3 text-sm">
                      <div className="font-medium">{r.team_name || "A project"}</div>
                      <div className="text-xs text-neutral-500">from {r.requester_name || "a member"} · {timeAgo(r.created_at)}</div>
                      <div className="mt-2 flex gap-2">
                        <button className="btn-solid !px-3 !py-1 text-xs" disabled={busy === r.id} onClick={() => decide(r, true)}>Accept</button>
                        <button className="btn !px-3 !py-1 text-xs" disabled={busy === r.id} onClick={() => decide(r, false)}>Decline</button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {!isOwner && requests.length > 0 && (
              <div className="card p-4">
                <h3 className="text-sm font-semibold">Your requests</h3>
                <p className="mt-1 text-xs text-neutral-500">Waiting for {ownerName} to accept.</p>
                <ul className="mt-3 space-y-2">
                  {requests.map((r) => (
                    <li key={r.id} className="flex items-center gap-2 text-sm">
                      <span className="h-2 w-2 shrink-0 rounded-full bg-amber-400" />
                      <span className="min-w-0 flex-1 truncate">{r.team_name || "Project"}</span>
                      <button className="text-xs text-neutral-500 hover:text-red-600" disabled={busy === r.id} onClick={() => cancelRequest(r)}>Cancel</button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {admin && (
              <div className="card p-4">
                <h3 className="text-sm font-semibold">Invite members</h3>
                <p className="mt-1 text-xs text-neutral-500">Share this code. People paste it in Join with invite code on their projects page.</p>
                <div className="mt-3 flex items-center gap-2">
                  <code className="flex-1 rounded-lg bg-neutral-100 px-3 py-2 font-mono text-sm">{community.invite_code}</code>
                  <button className="btn" onClick={() => { void navigator.clipboard.writeText(community.invite_code); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? "Copied" : "Copy"}</button>
                </div>
                <button className="mt-2 text-xs text-neutral-500 underline-offset-2 hover:underline" onClick={newCode}>Make a new code (the old one stops working)</button>
              </div>
            )}
            <div className="card p-4">
              <h3 className="mb-3 flex items-center text-sm font-semibold">Members <span className="ml-auto rounded-full bg-neutral-100 px-2 text-xs text-neutral-500">{members.length}</span></h3>
              <ul className="space-y-2.5">
                {members.map((m) => (
                  <li key={m.user_id} className="flex items-center gap-2.5 text-sm">
                    <UserAvatar name={m.display_name || "Member"} url={m.avatar_url} size={28} />
                    <span className="min-w-0 flex-1 truncate">{m.display_name || "Member"}{m.user_id === userId && <span className="text-neutral-400"> (you)</span>}</span>
                    {m.role !== "member" && <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] capitalize text-neutral-600">{m.role}</span>}
                  </li>
                ))}
              </ul>
              {me && me.role !== "owner" && (
                <button className="mt-4 text-xs text-red-600 hover:underline" onClick={leave}>Leave community</button>
              )}
              {owners.length > 0 && me?.role === "owner" && (
                <p className="mt-4 text-[11px] text-neutral-400">You own this community. Members can see and join all of its projects.</p>
              )}
            </div>
          </aside>
        </div>
      </main>
    </>
  );
}

function confirmLeave() {
  return window.confirm("Leave this community? You keep the projects you already joined.");
}

function AddProject({ community, owned, direct, ownerName, displayName, onDone, onClose }: {
  community: Community; owned: Team[]; direct: boolean; ownerName: string; displayName: string; onDone: () => void; onClose: () => void;
}) {
  const [pick, setPick] = useState(owned[0]?.id ?? "");
  const [msg, setMsg] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { data, error } = await supabase().rpc("request_community_project", { p_team: pick, p_community: community.id, p_display_name: displayName });
    setBusy(false);
    if (error) return setMsg(friendlyMove(error.message));
    if (data === "requested") return setSent(true);
    onDone();
  }
  if (sent) {
    return (
      <Dialog title="Request sent" sub={`${ownerName} owns ${community.name}. The project moves in as soon as they accept.`} onClose={onDone}>
        <div className="flex justify-end"><button className="btn-solid" onClick={onDone}>OK</button></div>
      </Dialog>
    );
  }
  return (
    <Dialog
      title={direct ? `Add a project to ${community.name}` : `Move a project to ${community.name}`}
      sub={direct
        ? "Every member of the community will be able to see it and join it."
        : `Only ${ownerName}, the community owner, can add projects. They get a request to accept or decline.`}
      onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <select className="input" value={pick} onChange={(e) => setPick(e.target.value)}>
          {owned.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        {msg && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{msg}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn-solid" disabled={busy || !pick}>{busy ? (direct ? "Adding…" : "Sending…") : direct ? "Add project" : "Send request"}</button>
        </div>
      </form>
    </Dialog>
  );
}

function friendlyMove(msg: string) {
  const m = msg.toLowerCase();
  if (m.includes("only the community owner")) return "Only the community owner can do this.";
  if (m.includes("only the project owner")) return "Only the project owner can move it.";
  if (m.includes("request not found")) return "This request is no longer open.";
  return friendly(msg);
}
