"use client";
import { Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { UserAvatar } from "@/components/ProfileMenu";
import { JoinProject, NewCommunity } from "@/components/Projects";
import { TeamLogo } from "@/components/TeamLogo";
import { TopBar } from "@/components/TopBar";
import { ensureSchema } from "@/lib/ensure-schema";
import { supabase } from "@/lib/supabase/browser";
import type { Community, CommunityMember, Team } from "@/lib/types";
import { displayNameOf, useSession } from "@/lib/useSession";

/** /communities: every community you are in, with a peek at its projects and members */
export function Communities() {
  const session = useSession();
  const router = useRouter();
  useEffect(() => {
    if (session === null) router.replace("/login");
  }, [session, router]);
  return (
    <div className="min-h-full">
      <TopBar />
      {session && <CommunityList displayName={displayNameOf(session)} userId={session.user.id} />}
    </div>
  );
}

type Row = Community & { members: CommunityMember[]; projects: Team[]; myRole: CommunityMember["role"] | null };

function CommunityList({ displayName, userId }: { displayName: string; userId: string }) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [showJoin, setShowJoin] = useState(false);
  const [showNew, setShowNew] = useState(false);

  const load = useCallback(async () => {
    await ensureSchema();
    const sb = supabase();
    // Row level security only returns communities you belong to, and their members and projects
    const [{ data: cs }, { data: ms }, { data: ts }] = await Promise.all([
      sb.from("communities").select("*").order("name"),
      sb.from("community_members").select("*").order("joined_at"),
      sb.from("teams").select("*").not("community_id", "is", null).order("created_at", { ascending: false }),
    ]);
    const members = (ms as CommunityMember[]) ?? [];
    const teams = (ts as Team[]) ?? [];
    setRows(((cs as Community[]) ?? []).map((c) => {
      const cm = members.filter((m) => m.community_id === c.id);
      return { ...c, members: cm, projects: teams.filter((t) => t.community_id === c.id), myRole: cm.find((m) => m.user_id === userId)?.role ?? null };
    }));
  }, [userId]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  return (
    <>
      <section className="border-b-2 border-[var(--accent)] bg-neutral-900 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-end gap-4 px-4 pb-8 pt-10">
          <div>
            <p className="text-sm text-neutral-400">Teams and clubs</p>
            <h1 className="text-3xl font-semibold tracking-tight">Communities</h1>
            <p className="mt-1 max-w-xl text-sm text-neutral-400">A community holds all of a team&apos;s projects. Everyone who joins gets every project in it.</p>
          </div>
          <div className="ml-auto flex gap-2">
            <button className="btn-ghost-dark" onClick={() => { setShowJoin(true); setShowNew(false); }}>Join with invite code</button>
            <button className="btn-primary" onClick={() => { setShowNew(true); setShowJoin(false); }}>+ New community</button>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-4 py-8">
        {showJoin && <JoinProject displayName={displayName} onClose={() => setShowJoin(false)} onDone={(href) => { setShowJoin(false); if (href) router.push(href); else load(); }} />}
        {showNew && <NewCommunity displayName={displayName} onClose={() => setShowNew(false)} onDone={(slug) => { setShowNew(false); if (slug) router.push(`/c/${slug}`); else load(); }} />}

        {rows === null ? (
          <div className="grid gap-4 md:grid-cols-2">{[0, 1].map((i) => <div key={i} className="card h-56 animate-pulse bg-neutral-50" />)}</div>
        ) : rows.length === 0 ? (
          <div className="card mx-auto flex max-w-lg flex-col items-center gap-3 p-10 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-neutral-900 text-[var(--accent)]"><Users className="h-6 w-6" strokeWidth={1.75} /></span>
            <div className="text-lg font-semibold">You are not in a community yet</div>
            <p className="text-sm text-neutral-500">Create one for your robotics team, or ask a teammate for the invite code and join theirs.</p>
            <div className="mt-1 flex gap-2">
              <button className="btn" onClick={() => setShowJoin(true)}>Join with invite code</button>
              <button className="btn-solid" onClick={() => setShowNew(true)}>+ New community</button>
            </div>
          </div>
        ) : (
          <ul className="grid gap-5 md:grid-cols-2">
            {rows.map((c) => (
              <li key={c.id}>
                <Link href={`/c/${c.slug}`} className="card group block overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lg">
                  {/* Up to three project previews side by side; fewer projects share the full width */}
                  <div className={`grid h-32 gap-px border-b border-neutral-200 bg-neutral-200 ${["grid-cols-1", "grid-cols-1", "grid-cols-2", "grid-cols-3"][Math.min(c.projects.length, 3)]}`}>
                    {c.projects.length === 0 && (
                      <div className="flex items-center justify-center bg-[linear-gradient(180deg,#eef0f2_0%,#d3d7dc_100%)] text-xs text-neutral-500">No projects yet</div>
                    )}
                    {c.projects.slice(0, 3).map((p) => {
                      return (
                        <div key={p.id} className="relative flex items-center justify-center overflow-hidden bg-[linear-gradient(180deg,#eef0f2_0%,#d3d7dc_100%)]">
                          {p.preview_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={p.preview_url} alt={`3D preview of ${p.name}`} loading="lazy" className="h-full w-full object-contain p-1.5 transition duration-300 group-hover:scale-105" />
                          ) : (
                            <TeamLogo name={p.name} url={p.logo_url} size={36} className="opacity-80" />
                          )}
                          <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/45 to-transparent px-2 pb-1 pt-3 text-[10px] font-medium text-white">{p.name}</span>
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex gap-3 p-4">
                    <TeamLogo name={c.name} url={c.logo_url} size={48} className="shadow-sm ring-1 ring-black/10" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-lg font-semibold">{c.name}</span>
                        {c.myRole && c.myRole !== "member" && <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] capitalize text-neutral-600">{c.myRole}</span>}
                        <span className="ml-auto text-neutral-300 transition group-hover:translate-x-0.5 group-hover:text-neutral-900">→</span>
                      </div>
                      {c.description && <p className="mt-0.5 line-clamp-2 text-sm text-neutral-500">{c.description}</p>}
                      <div className="mt-3 flex items-center gap-3 text-xs text-neutral-500">
                        <span className="flex -space-x-2">
                          {c.members.slice(0, 5).map((m) => (
                            <span key={m.user_id} className="rounded-full ring-2 ring-white"><UserAvatar name={m.display_name || "Member"} url={m.avatar_url} size={24} /></span>
                          ))}
                        </span>
                        <span>{c.members.length} {c.members.length === 1 ? "member" : "members"}</span>
                        <span>·</span>
                        <span>{c.projects.length} {c.projects.length === 1 ? "project" : "projects"}</span>
                      </div>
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
