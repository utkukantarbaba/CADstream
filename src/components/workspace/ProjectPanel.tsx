"use client";
import { Activity, ArrowUpRight, ChevronDown, Ellipsis, House, Link2, Pencil, Settings, Users } from "lucide-react";
import { useState, type ReactNode } from "react";
import { initialsOf } from "@/components/ProfileMenu";
import { LogoEditor, TeamLogo } from "@/components/TeamLogo";
import { supabase } from "@/lib/supabase/browser";
import { usageOf } from "@/lib/quota-core";
import { startedText, timeAgo, type OnshapeLink, type Role, type Team } from "@/lib/types";

export type PanelMember = { user_id: string; display_name: string; role: Role; joined_at: string; last_seen_at?: string | null };
type Edit = { user: string; what?: string | null; at: string };
type SectionId = "project" | "team" | "activity";

type Props = {
  team: Team;
  setTeam: (fn: (t: Team | null) => Team | null) => void;
  link: OnshapeLink | null;
  isOwner: boolean;
  isViewer: boolean;
  userId: string;
  members: PanelMember[];
  online: Set<string>;
  /** Long status sentence, shown under the model row when it needs attention */
  status: string;
  isError: boolean;
  pending: boolean;
  recentEdits: Edit[];
  memberErr: string | null;
  changeRole: (userId: string, to: "member" | "viewer" | "remove") => void;
  onSettings: () => void;
  onShare: () => void;
};

const label = "text-[11px] font-semibold uppercase tracking-[0.08em] text-neutral-500";

/** Left side of a project: dark icon rail + white inspector with collapsible sections */
export function ProjectPanel(p: Props) {
  const { team, link, isOwner } = p;
  const [open, setOpen] = useState<Record<SectionId, boolean>>({ project: true, team: true, activity: true });
  const [active, setActive] = useState<SectionId>("project");
  const [editStart, setEditStart] = useState(false);
  const [memberMenu, setMemberMenu] = useState<string | null>(null);
  const [settingsMenu, setSettingsMenu] = useState(false);

  const go = (id: SectionId) => {
    setActive(id);
    setOpen((o) => ({ ...o, [id]: true }));
    requestAnimationFrame(() => document.getElementById(`panel-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  const toggle = (id: SectionId) => setOpen((o) => ({ ...o, [id]: !o[id] }));

  const sorted = [...p.members].sort((a, b) =>
    Number(p.online.has(b.user_id)) - Number(p.online.has(a.user_id)) ||
    (b.last_seen_at ?? "").localeCompare(a.last_seen_at ?? ""));
  const onlineCount = p.members.filter((m) => p.online.has(m.user_id)).length;

  const upToDate = !!link && !p.isError && !p.pending && !link.has_pending_changes;
  const modelShort = !link ? "Not connected" : p.isError ? "Error" : p.pending ? "Updating…" : link.has_pending_changes ? "Changes waiting" : "Up to date";
  const dot = p.isError ? "bg-red-500" : p.pending ? "animate-pulse bg-amber-500" : link?.has_pending_changes ? "bg-amber-500" : link ? "bg-[var(--accent-ink)]" : "bg-neutral-300";
  const st = startedText(team);

  const railBtn = (id: SectionId, icon: ReactNode, title: string) => (
    <button key={id} onClick={() => go(id)} title={title} aria-label={title}
      className={`flex h-10 w-10 items-center justify-center rounded-lg transition ${active === id ? "bg-white/10 text-white shadow-[inset_2px_0_0_var(--accent)]" : "text-neutral-400 hover:bg-white/5 hover:text-white"}`}>
      {icon}
    </button>
  );
  const ic = "h-[18px] w-[18px]";

  return (
    <div className="flex w-full shrink-0 gap-3 xl:w-[21rem]">
      {/* Icon rail */}
      <nav className="hidden w-14 shrink-0 flex-col items-center gap-1.5 rounded-2xl bg-neutral-900 py-3 shadow-[0_1px_2px_rgb(0_0_0/0.08),0_4px_16px_rgb(0_0_0/0.08)] sm:flex">
        {railBtn("project", <House className={ic} strokeWidth={1.6} />, "Project")}
        {railBtn("team", <Users className={ic} strokeWidth={1.6} />, "Team")}
        {railBtn("activity", <Activity className={ic} strokeWidth={1.6} />, "Onshape activity")}
        {isOwner && (
          <div className="relative">
            <button onClick={() => setSettingsMenu((v) => !v)} title="Settings" aria-label="Settings"
              className={`flex h-10 w-10 items-center justify-center rounded-lg transition ${settingsMenu ? "bg-white/10 text-white" : "text-neutral-400 hover:bg-white/5 hover:text-white"}`}>
              <Settings className={ic} strokeWidth={1.6} />
            </button>
            {settingsMenu && (
              <div className="absolute left-12 top-0 z-40 w-48 overflow-hidden rounded-lg border border-neutral-200 bg-white py-1 text-sm shadow-xl" onMouseLeave={() => setSettingsMenu(false)}>
                <button className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-neutral-100" onClick={() => { setSettingsMenu(false); p.onSettings(); }}>
                  <Settings className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> Onshape settings
                </button>
                <button className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-neutral-100" onClick={() => { setSettingsMenu(false); p.onShare(); }}>
                  <Link2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> {team.share_token ? "Share link (on)" : "Share link"}
                </button>
              </div>
            )}
          </div>
        )}
      </nav>

      {/* Inspector */}
      <aside className="card flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="flex items-center gap-3 border-b border-neutral-200 p-4">
          {isOwner ? (
            <LogoEditor teamId={team.id} name={team.name} url={team.logo_url ?? null}
              onChange={(logo_url) => p.setTeam((t) => (t ? { ...t, logo_url } : t))} />
          ) : (
            <TeamLogo name={team.name} url={team.logo_url} size={48} />
          )}
          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold leading-tight tracking-tight text-neutral-900">{team.name}</h1>
            {team.team_number && <div className="text-sm text-neutral-500">FRC Team #{team.team_number}</div>}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <Section id="project" title="Project" open={open.project} onToggle={() => toggle("project")}>
            <dl className="space-y-2 text-[13px]">
              <Row k="Document">
                {link?.document_url ? (
                  <a href={link.document_url} target="_blank" rel="noreferrer" title="Open in Onshape"
                    className="group inline-flex min-w-0 items-center gap-1 font-medium text-neutral-900 hover:underline">
                    <span className="truncate">{link.document_name || "Open in Onshape"}</span>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-neutral-500 group-hover:text-neutral-900" strokeWidth={1.75} aria-hidden />
                  </a>
                ) : <span className="text-neutral-400">Not linked</span>}
              </Row>
              {st && (
                <Row k="Started">
                  {editStart && isOwner ? (
                    <input type="date" autoFocus defaultValue={st.day} max={new Date().toISOString().slice(0, 10)}
                      className="rounded border border-neutral-300 px-1.5 py-0.5 text-xs"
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
                    <span className="inline-flex items-center gap-1 text-neutral-900" title={`${st.date} · ${st.ago}`}>
                      {st.date}
                      {isOwner && (
                        <button className="rounded p-0.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-800" onClick={() => setEditStart(true)} aria-label="Change start date">
                          <Pencil className="h-3 w-3" strokeWidth={1.75} aria-hidden />
                        </button>
                      )}
                    </span>
                  )}
                </Row>
              )}
              <Row k="Model">
                <span className={`inline-flex items-center gap-1.5 font-medium ${p.isError ? "text-red-600" : upToDate ? "text-[var(--accent-ink)]" : link ? "text-amber-700" : "text-neutral-500"}`} title={p.status}>
                  <span className={`h-2 w-2 rounded-full ${dot}`} />{modelShort}
                </span>
              </Row>
              {!upToDate && (
                <p className={`rounded-md px-2 py-1.5 text-xs ${p.isError ? "bg-red-50 text-red-700" : "bg-neutral-100 text-neutral-600"}`}>
                  {p.isError ? `Error: ${link?.last_error?.slice(0, 160)}` : p.status}
                </p>
              )}
              {upToDate && link?.last_export_at && <Row k="Updated"><span className="text-neutral-900">{timeAgo(link.last_export_at)}</span></Row>}
              {link && !p.isViewer && (() => {
                const u = usageOf(link);
                const pct = Math.min(100, Math.round((u.used / u.budget) * 100));
                return (
                  <div title={`Planned Onshape API budget for this project until ${u.windowEnd}. Automatic updates follow the pace of the year; Update now can use the rest. Uploading a .glb uses no calls.`}>
                    <Row k="API this year"><span className={`tabular-nums ${pct >= 90 ? "text-red-600" : "text-neutral-900"}`}>{u.used} / {u.budget}</span></Row>
                    <div className="mt-1 h-1 overflow-hidden rounded-full bg-neutral-200">
                      <div className={`h-full ${pct >= 90 ? "bg-red-500" : pct >= 70 ? "bg-amber-400" : "bg-[var(--accent-ink)]"}`} style={{ width: `${pct}%` }} />
                    </div>
                    {!u.autoOk && <p className="mt-1 text-xs text-amber-700">Auto updates paused to save calls. Update now still works.</p>}
                  </div>
                );
              })()}
              {isOwner && (
                <>
                  <Row k="Invite code"><code className="rounded bg-neutral-100 px-1.5 py-0.5 text-xs font-semibold text-neutral-900" title="Teammates join with this code">{team.invite_code}</code></Row>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button className="btn px-2 py-1.5 text-xs" onClick={p.onSettings}><Settings className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> Onshape</button>
                    <button className="btn px-2 py-1.5 text-xs" onClick={p.onShare} title="A read-only link for mentors, sponsors or judges">
                      <Link2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> {team.share_token ? "Shared" : "Share link"}
                    </button>
                  </div>
                </>
              )}
            </dl>
          </Section>

          <Section id="team" title={`Team · ${p.members.length}`} open={open.team} onToggle={() => toggle("team")}
            extra={onlineCount > 0 && (
              <span className="flex items-center gap-1 text-[11px] font-medium normal-case tracking-normal text-[var(--accent-ink)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />{onlineCount} online
              </span>
            )}>
            <ul className="space-y-2.5">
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
                        {roleText} · {isOn ? "online" : m.last_seen_at ? timeAgo(m.last_seen_at) : "not seen yet"}
                      </span>
                    </span>
                    {isOwner && m.role !== "owner" && (
                      <span className="relative">
                        <button className="rounded px-1.5 py-0.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-800" aria-label={`Manage ${m.display_name}`}
                          onClick={() => setMemberMenu(memberMenu === m.user_id ? null : m.user_id)}><Ellipsis className="h-4 w-4" strokeWidth={1.75} aria-hidden /></button>
                        {memberMenu === m.user_id && (
                          <span className="absolute right-0 top-7 z-30 flex w-44 flex-col overflow-hidden rounded-lg border border-neutral-200 bg-white py-1 text-left text-xs shadow-xl">
                            {m.role === "viewer"
                              ? <button className="px-3 py-1.5 text-left hover:bg-neutral-100" onClick={() => { setMemberMenu(null); p.changeRole(m.user_id, "member"); }}>Allow writing notes</button>
                              : <button className="px-3 py-1.5 text-left hover:bg-neutral-100" onClick={() => { setMemberMenu(null); p.changeRole(m.user_id, "viewer"); }}>Make view only</button>}
                            <button className="px-3 py-1.5 text-left text-red-600 hover:bg-red-50" onClick={() => { setMemberMenu(null); p.changeRole(m.user_id, "remove"); }}>Remove from project</button>
                          </span>
                        )}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
            {p.memberErr && <p className="mt-2 text-xs text-red-600">{p.memberErr}</p>}
          </Section>

          <Section id="activity" title="Onshape activity" open={open.activity} onToggle={() => toggle("activity")} last>
            {p.recentEdits.length > 0 ? (
              <ol className="relative space-y-3 before:absolute before:bottom-2 before:left-[13px] before:top-2 before:w-px before:bg-neutral-200">
                {p.recentEdits.slice(0, 10).map((e, i) => (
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
              <p className="text-xs text-neutral-400">Shown after the next update from Onshape.</p>
            )}
          </Section>
        </div>
      </aside>
    </div>
  );
}

function Row({ k, children }: { k: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="shrink-0 text-neutral-500">{k}</dt>
      <dd className="flex min-w-0 justify-end">{children}</dd>
    </div>
  );
}

function Section({ id, title, open, onToggle, extra, last, children }: {
  id: string; title: string; open: boolean; onToggle: () => void;
  extra?: ReactNode; last?: boolean; children: ReactNode;
}) {
  return (
    <section id={`panel-${id}`} className={`scroll-mt-2 px-4 py-3.5 ${last ? "" : "border-b border-neutral-200"}`}>
      <button className="flex w-full items-center gap-2 text-left" onClick={onToggle} aria-expanded={open}>
        <span className={label}>{title}</span>
        <span className="ml-auto flex items-center gap-2">
          {extra}
          <ChevronDown className={`h-4 w-4 text-neutral-400 transition ${open ? "" : "-rotate-90"}`} strokeWidth={1.75} aria-hidden />
        </span>
      </button>
      {open && <div className="mt-3">{children}</div>}
    </section>
  );
}
