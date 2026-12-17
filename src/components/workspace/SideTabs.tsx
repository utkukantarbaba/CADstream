"use client";
import { Ellipsis, Link2, Pencil, Settings } from "lucide-react";
import { useState } from "react";
import { initialsOf } from "@/components/ProfileMenu";
import { LogoEditor, TeamLogo } from "@/components/TeamLogo";
import { supabase } from "@/lib/supabase/browser";
import { startedText, timeAgo, type RecentEdit, type Role, type Team } from "@/lib/types";

export type PanelMember = { user_id: string; display_name: string; role: Role; joined_at: string; last_seen_at?: string | null };

const label = "text-[11px] font-semibold uppercase tracking-[0.08em] text-neutral-500";

/** Team tab: project details for the owner, then everyone in the project with presence */
export function TeamTab(p: {
  team: Team;
  setTeam: (fn: (t: Team | null) => Team | null) => void;
  isOwner: boolean;
  userId: string;
  members: PanelMember[];
  online: Set<string>;
  memberErr: string | null;
  changeRole: (userId: string, to: "member" | "viewer" | "remove") => void;
  onSettings: () => void;
  onShare: () => void;
}) {
  const { team, isOwner } = p;
  const [editStart, setEditStart] = useState(false);
  const [menu, setMenu] = useState<string | null>(null);
  const st = startedText(team);
  const sorted = [...p.members].sort((a, b) =>
    Number(p.online.has(b.user_id)) - Number(p.online.has(a.user_id)) ||
    (b.last_seen_at ?? "").localeCompare(a.last_seen_at ?? ""));

  return (
    <div className="space-y-5 p-4">
      <section>
        <div className="flex items-center gap-3">
          {isOwner ? (
            <LogoEditor teamId={team.id} name={team.name} url={team.logo_url ?? null}
              onChange={(logo_url) => p.setTeam((t) => (t ? { ...t, logo_url } : t))} />
          ) : (
            <TeamLogo name={team.name} url={team.logo_url} size={48} />
          )}
          <div className="min-w-0">
            <div className="truncate text-base font-semibold tracking-tight text-neutral-900">{team.name}</div>
            {team.team_number && <div className="text-sm text-neutral-500">FRC Team #{team.team_number}</div>}
          </div>
        </div>
        <dl className="mt-4 space-y-2 text-[13px]">
          {st && (
            <div className="flex items-center justify-between gap-3">
              <dt className="text-neutral-500">Started</dt>
              <dd>
                {editStart && isOwner ? (
                  <input type="date" autoFocus defaultValue={st.day} max={new Date().toISOString().slice(0, 10)}
                    className="rounded border border-neutral-300 bg-white px-1.5 py-0.5 text-xs text-neutral-900"
                    onBlur={() => setEditStart(false)}
                    onKeyDown={(e) => e.key === "Escape" && setEditStart(false)}
                    onChange={async (e) => {
                      const v = e.target.value;
                      if (!v) return;
                      const { error } = await supabase().from("teams").update({ started_on: v }).eq("id", team.id);
                      if (!error) p.setTeam((t) => (t ? { ...t, started_on: v } : t));
                      setEditStart(false);
                    }} />
                ) : (
                  <span className="inline-flex items-center gap-1 text-neutral-900" title={st.ago}>
                    {st.date}
                    {isOwner && (
                      <button className="rounded p-0.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-800" onClick={() => setEditStart(true)} aria-label="Change start date">
                        <Pencil className="h-3 w-3" strokeWidth={1.75} aria-hidden />
                      </button>
                    )}
                  </span>
                )}
              </dd>
            </div>
          )}
          {isOwner && (
            <div className="flex items-center justify-between gap-3">
              <dt className="text-neutral-500">Invite code</dt>
              <dd><code className="rounded bg-neutral-100 px-1.5 py-0.5 text-xs font-semibold text-neutral-900" title="Teammates join with this code">{team.invite_code}</code></dd>
            </div>
          )}
        </dl>
        {isOwner && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button className="btn px-2 py-1.5 text-xs" onClick={p.onShare} title="A read-only link for mentors, sponsors or judges">
              <Link2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> {team.share_token ? "Shared link" : "Share link"}
            </button>
            <button className="btn px-2 py-1.5 text-xs" onClick={p.onSettings}><Settings className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> Onshape settings</button>
          </div>
        )}
      </section>

      <section>
        <h3 className={`${label} mb-3 flex items-center`}>
          Members · {p.members.length}
          <span className="ml-auto flex items-center gap-1 font-medium normal-case tracking-normal text-[var(--accent-ink)]">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />{p.members.filter((m) => p.online.has(m.user_id)).length} online
          </span>
        </h3>
        <ul className="space-y-3">
          {sorted.map((m) => {
            const isOn = p.online.has(m.user_id);
            const roleText = m.role === "owner" ? "Owner" : m.role === "viewer" ? "View only" : "Member";
            return (
              <li key={m.user_id} className="flex items-center gap-2.5 text-sm">
                <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-neutral-800 text-[11px] font-bold text-white">
                  {initialsOf(m.display_name) || "?"}
                  <span className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white ${isOn ? "bg-[var(--accent)]" : "bg-neutral-300"}`} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-neutral-900">{m.display_name}{m.user_id === p.userId && <span className="font-normal text-neutral-400"> (you)</span>}</span>
                  <span className={`block text-xs ${isOn ? "text-[var(--accent-ink)]" : "text-neutral-500"}`}>
                    {roleText} · {isOn ? "online" : m.last_seen_at ? `seen ${timeAgo(m.last_seen_at)}` : "not seen yet"}
                  </span>
                </span>
                {isOwner && m.role !== "owner" && (
                  <span className="relative">
                    <button className="rounded px-1.5 py-0.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-800" aria-label={`Manage ${m.display_name}`}
                      onClick={() => setMenu(menu === m.user_id ? null : m.user_id)}><Ellipsis className="h-4 w-4" strokeWidth={1.75} aria-hidden /></button>
                    {menu === m.user_id && (
                      <span className="absolute right-0 top-7 z-30 flex w-44 flex-col overflow-hidden rounded-lg border border-neutral-200 bg-white py-1 text-left text-xs shadow-xl">
                        {m.role === "viewer"
                          ? <button className="px-3 py-1.5 text-left text-neutral-800 hover:bg-neutral-100" onClick={() => { setMenu(null); p.changeRole(m.user_id, "member"); }}>Allow writing notes</button>
                          : <button className="px-3 py-1.5 text-left text-neutral-800 hover:bg-neutral-100" onClick={() => { setMenu(null); p.changeRole(m.user_id, "viewer"); }}>Make view only</button>}
                        <button className="px-3 py-1.5 text-left text-red-600 hover:bg-red-50" onClick={() => { setMenu(null); p.changeRole(m.user_id, "remove"); }}>Remove from project</button>
                      </span>
                    )}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        {p.memberErr && <p className="mt-2 text-xs text-red-600">{p.memberErr}</p>}
        {isOwner && <p className="mt-4 text-xs text-neutral-500">Teammates join from My projects with the invite code above.</p>}
      </section>
    </div>
  );
}

/** Activity tab: who changed what in Onshape, as a timeline */
export function ActivityTab({ edits }: { edits: RecentEdit[] }) {
  return (
    <div className="p-4">
      <h3 className={`${label} mb-3`}>Recently in Onshape</h3>
      {edits.length > 0 ? (
        <ol className="relative space-y-4 before:absolute before:bottom-2 before:left-[13px] before:top-2 before:w-px before:bg-neutral-200">
          {edits.slice(0, 20).map((e, i) => (
            <li key={i} className="relative flex gap-2.5 text-[13px]">
              <span className="z-[1] flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-neutral-800 text-[10px] font-bold text-white ring-2 ring-white">
                {initialsOf(e.user) || "?"}
              </span>
              <span className="min-w-0">
                <span className="block leading-snug text-neutral-600">
                  <span className="font-semibold text-neutral-900">{e.user}</span> {e.what ? e.what.charAt(0).toLowerCase() + e.what.slice(1) : "edited the document"}
                </span>
                <span className="block text-xs text-neutral-400">{timeAgo(e.at)}</span>
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-neutral-500">Edits show up here after the next update from Onshape.</p>
      )}
    </div>
  );
}
