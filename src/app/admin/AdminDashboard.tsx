"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { TeamLogo } from "@/components/TeamLogo";
import { TopBar } from "@/components/TopBar";
import { apiFetch } from "@/lib/supabase/browser";
import { timeAgo } from "@/lib/types";
import { useSession } from "@/lib/useSession";

type Count = { key: string; count: number };
type Stats = {
  totals: Record<string, number>;
  days: { day: string; views: number; visitors: number }[];
  pages: Count[];
  countries: Count[];
  referrers: Count[];
  users: {
    id: string; email: string | null; name: string | null; created_at: string; last_sign_in_at: string | null;
    last_seen_at: string | null; projects: { name: string; role: string }[]; notes: number; views30: number;
  }[];
  teams: {
    id: string; name: string; number: number | null; slug: string; created_at: string; logo_url: string | null; owner: string | null;
    members: number; last_active: string | null; notes: number; snapshots: number; shared: boolean;
    onshape: { document: string | null; api_calls: number; last_export_at: string | null; status: string } | null;
  }[];
  activity: { at: string; who: string; team: string; what: string }[];
  tracking: boolean;
};

function Card({ label, value, sub }: { label: string; value: number | string; sub?: string }) {
  return (
    <div className="card p-4">
      <div className="text-xs font-semibold uppercase tracking-wide text-neutral-500">{label}</div>
      <div className="mt-1 text-3xl font-semibold tracking-tight">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-neutral-500">{sub}</div>}
    </div>
  );
}

function TopList({ title, rows, empty }: { title: string; rows: Count[]; empty: string }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <div className="card p-4">
      <h3 className="mb-3 border-l-2 border-[var(--accent)] pl-2 text-sm font-semibold">{title}</h3>
      {rows.length === 0 ? <p className="text-xs text-neutral-400">{empty}</p> : (
        <ul className="space-y-1.5 text-sm">
          {rows.map((r) => (
            <li key={r.key} className="relative flex justify-between gap-3 overflow-hidden rounded px-2 py-1">
              <span className="absolute inset-y-0 left-0 bg-neutral-100" style={{ width: `${(r.count / max) * 100}%` }} />
              <span className="relative truncate">{r.key}</span>
              <span className="relative shrink-0 font-mono text-xs text-neutral-600">{r.count}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function AdminDashboard() {
  const session = useSession();
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setStats(await apiFetch("/api/admin/stats"));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    if (!session) return;
    apiFetch("/api/admin/stats").then(setStats, (e: Error) => setError(e.message));
  }, [session]);

  if (session === null) {
    return (
      <div className="min-h-full"><TopBar />
        <div className="mx-auto max-w-md px-6 py-20 text-center">
          <h1 className="text-2xl font-semibold">Admin</h1>
          <p className="mt-2 text-neutral-600">Sign in with the admin account.</p>
          <Link href="/login" className="btn-primary mt-6 inline-flex">Sign in</Link>
        </div>
      </div>
    );
  }
  if (error) {
    return (
      <div className="min-h-full"><TopBar />
        <div className="mx-auto max-w-md px-6 py-20 text-center">
          <h1 className="text-2xl font-semibold">Admin</h1>
          <p className="mt-2 text-neutral-600">{error}</p>
        </div>
      </div>
    );
  }
  if (!stats) {
    return <div className="min-h-full"><TopBar /><p className="p-10 text-center text-neutral-500">Loading statistics…</p></div>;
  }

  const t = stats.totals;
  const maxDay = Math.max(1, ...stats.days.map((d) => d.views));
  const s = q.trim().toLowerCase();
  const users = stats.users.filter((u) => !s || [u.email, u.name, ...u.projects.map((p) => p.name)].some((x) => x?.toLowerCase().includes(s)));
  const teams = stats.teams.filter((x) => !s || [x.name, x.owner, String(x.number ?? "")].some((y) => y?.toLowerCase().includes(s)));

  return (
    <div className="min-h-full bg-neutral-100">
      <TopBar />
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[var(--accent-ink)]">Admin</p>
            <h1 className="text-3xl font-semibold tracking-tight">Who uses CADstream</h1>
          </div>
          <input className="input ml-auto w-64" placeholder="Search people, projects, teams" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn" onClick={load} disabled={loading}>{loading ? "Refreshing…" : "↻ Refresh"}</button>
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-6">
          <Card label="Accounts" value={t.users} sub={`+${t.users7} this week`} />
          <Card label="Signed in (7 d)" value={t.active7} />
          <Card label="Projects" value={t.teams} sub={`${t.connected} connected to Onshape`} />
          <Card label="Notes" value={t.notes} sub={`${t.snapshots} 3D snapshots`} />
          <Card label="Visitors today" value={t.visitors24} sub={`${t.views24} page views · ${t.online} online now`} />
          <Card label="Visitors (7 d)" value={t.visitors7} sub={`${t.views7} views · ${t.visitors30} in 30 d`} />
        </div>

        <div className="card p-4">
          <h3 className="mb-3 border-l-2 border-[var(--accent)] pl-2 text-sm font-semibold">Page views, last 30 days</h3>
          {!stats.tracking && <p className="text-xs text-neutral-500">Visitor counting starts after this update; numbers will fill in over the next days.</p>}
          <div className="flex h-40 items-end gap-1">
            {stats.days.map((d) => (
              <div key={d.day} className="group relative flex h-full flex-1 flex-col justify-end" title={`${d.day}: ${d.views} views, ${d.visitors} visitors`}>
                <div className="rounded-t bg-neutral-800 group-hover:bg-[var(--accent)]" style={{ height: `${(d.views / maxDay) * 100}%`, minHeight: d.views ? 2 : 0 }} />
              </div>
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-neutral-400"><span>{stats.days[0]?.day}</span><span>today</span></div>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <TopList title="Top pages" rows={stats.pages} empty="No views yet." />
          <TopList title="Countries" rows={stats.countries} empty="No data yet." />
          <TopList title="Came from" rows={stats.referrers} empty="Mostly direct visits so far." />
        </div>

        <section className="card overflow-hidden">
          <h3 className="border-b border-neutral-200 p-4 text-sm font-semibold">Projects / teams · {teams.length}</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-neutral-50 text-left text-xs uppercase tracking-wide text-neutral-500">
                <tr><th className="p-3">Project</th><th className="p-3">Owner</th><th className="p-3">Members</th><th className="p-3">Notes</th><th className="p-3">Onshape</th><th className="p-3">Last active</th><th className="p-3">Created</th></tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {teams.map((x) => (
                  <tr key={x.id}>
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <TeamLogo name={x.name} url={x.logo_url} size={28} />
                        <div><div className="font-medium">{x.name}</div><div className="text-xs text-neutral-500">{x.number ? `#${x.number} · ` : ""}{x.slug}{x.shared ? " · 🔗 shared" : ""}</div></div>
                      </div>
                    </td>
                    <td className="p-3 text-xs text-neutral-600">{x.owner}</td>
                    <td className="p-3">{x.members}</td>
                    <td className="p-3">{x.notes}</td>
                    <td className="p-3 text-xs text-neutral-600">
                      {x.onshape ? <>{x.onshape.document ?? "connected"}<br /><span className="text-neutral-400">{x.snapshots} snapshots · {x.onshape.api_calls} API calls{x.onshape.status === "error" ? " · ⚠ error" : ""}</span></> : <span className="text-neutral-400">not connected</span>}
                    </td>
                    <td className="p-3 text-xs text-neutral-600">{x.last_active ? timeAgo(x.last_active) : "—"}</td>
                    <td className="p-3 text-xs text-neutral-600">{timeAgo(x.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card overflow-hidden">
          <h3 className="border-b border-neutral-200 p-4 text-sm font-semibold">Accounts · {users.length}</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-neutral-50 text-left text-xs uppercase tracking-wide text-neutral-500">
                <tr><th className="p-3">Person</th><th className="p-3">Projects</th><th className="p-3">Notes</th><th className="p-3">Views (30 d)</th><th className="p-3">Last sign-in</th><th className="p-3">Last in a project</th><th className="p-3">Joined</th></tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="p-3"><div className="font-medium">{u.name ?? "—"}</div><div className="text-xs text-neutral-500">{u.email}</div></td>
                    <td className="p-3 text-xs text-neutral-600">{u.projects.length ? u.projects.map((p) => `${p.name}${p.role === "owner" ? " (owner)" : p.role === "viewer" ? " (view only)" : ""}`).join(", ") : <span className="text-neutral-400">none</span>}</td>
                    <td className="p-3">{u.notes}</td>
                    <td className="p-3">{u.views30}</td>
                    <td className="p-3 text-xs text-neutral-600">{u.last_sign_in_at ? timeAgo(u.last_sign_in_at) : "never"}</td>
                    <td className="p-3 text-xs text-neutral-600">{u.last_seen_at ? timeAgo(u.last_seen_at) : "—"}</td>
                    <td className="p-3 text-xs text-neutral-600">{timeAgo(u.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card p-4">
          <h3 className="mb-3 border-l-2 border-[var(--accent)] pl-2 text-sm font-semibold">Latest activity</h3>
          {stats.activity.length === 0 ? <p className="text-xs text-neutral-400">No notes yet.</p> : (
            <ul className="space-y-1.5 text-sm">
              {stats.activity.map((a, i) => (
                <li key={i} className="flex gap-2"><span className="w-20 shrink-0 text-xs text-neutral-400">{timeAgo(a.at)}</span><span><b>{a.who}</b> wrote a {a.what} in <b>{a.team}</b></span></li>
              ))}
            </ul>
          )}
        </section>
        <p className="text-center text-xs text-neutral-400">Only you can open this page. Note texts are not shown here.</p>
      </main>
    </div>
  );
}
