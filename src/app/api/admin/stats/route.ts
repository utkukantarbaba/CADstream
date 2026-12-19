import { connection } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { errorResponse } from "@/lib/api-auth";
import { ensureSchema } from "@/lib/migrate";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { cvText, monthlyGrowth, type UsageSummary, type VisitSummary } from "@/lib/usage-summary";

const DAY = 86_400_000;

/** Site statistics for the admin page. Note texts are not included, only who wrote what kind of note and when. */
export async function GET(req: Request) {
  await connection();
  try {
    await requireAdmin(req);
    await ensureSchema().catch(() => false);
    const db = supabaseAdmin();
    const since30 = new Date(Date.now() - 30 * DAY).toISOString();

    const users: { id: string; email?: string; created_at: string; last_sign_in_at?: string | null; user_metadata?: Record<string, unknown> }[] = [];
    for (let page = 1; page <= 20; page++) {
      const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) throw error;
      users.push(...data.users);
      if (data.users.length < 1000) break;
    }
    const [teams, members, links, notes, snaps, views, comms, commMembers, visits] = await Promise.all([
      db.from("teams").select("id, name, team_number, slug, created_at, logo_url, created_by, share_token"),
      db.from("team_members").select("team_id, user_id, role, display_name, joined_at, last_seen_at"),
      db.from("onshape_links").select("team_id, document_name, api_calls_used, last_export_at, status"),
      db.from("notes").select("team_id, author_id, author_name, kind, parent_id, created_at").order("created_at", { ascending: false }).limit(5000),
      db.from("snapshots").select("team_id, status, created_at"),
      db.from("page_views").select("at, path, visitor, user_id, country, referrer").gte("at", since30).order("at", { ascending: false }).limit(50000),
      db.from("communities").select("id, name, created_at"),
      db.from("community_members").select("community_id, user_id"),
      db.rpc("admin_visit_summary"),
    ]);
    const M = members.data ?? [];
    const N = notes.data ?? [];
    const S = snaps.data ?? [];
    const V = views.data ?? [];
    const teamName = new Map((teams.data ?? []).map((t) => [t.id, t.name as string]));

    const userRows = users.map((u) => {
      const mine = M.filter((m) => m.user_id === u.id);
      const lastSeen = mine.map((m) => m.last_seen_at).filter(Boolean).sort().at(-1) ?? null;
      return {
        id: u.id,
        email: u.email ?? null,
        name: (u.user_metadata?.display_name as string) || (u.user_metadata?.name as string) || mine[0]?.display_name || null,
        created_at: u.created_at,
        last_sign_in_at: u.last_sign_in_at ?? null,
        last_seen_at: lastSeen,
        projects: mine.map((m) => ({ name: teamName.get(m.team_id) ?? "?", role: m.role })),
        notes: N.filter((n) => n.author_id === u.id).length,
        views30: V.filter((v) => v.user_id === u.id).length,
      };
    }).sort((a, b) => (b.last_sign_in_at ?? b.created_at).localeCompare(a.last_sign_in_at ?? a.created_at));

    const teamRows = (teams.data ?? []).map((t) => {
      const ms = M.filter((m) => m.team_id === t.id);
      const link = (links.data ?? []).find((l) => l.team_id === t.id);
      const tn = N.filter((n) => n.team_id === t.id);
      return {
        id: t.id, name: t.name, number: t.team_number, slug: t.slug, created_at: t.created_at, logo_url: t.logo_url,
        owner: users.find((u) => u.id === t.created_by)?.email ?? null,
        members: ms.length,
        last_active: [...ms.map((m) => m.last_seen_at), tn[0]?.created_at].filter(Boolean).sort().at(-1) ?? null,
        notes: tn.length,
        snapshots: S.filter((s) => s.team_id === t.id && s.status === "ready").length,
        onshape: link ? { document: link.document_name, api_calls: link.api_calls_used, last_export_at: link.last_export_at, status: link.status } : null,
        shared: !!t.share_token,
      };
    }).sort((a, b) => (b.last_active ?? b.created_at).localeCompare(a.last_active ?? a.created_at));

    // Page views per day (last 30 days) and by page / country / referrer
    const days: { day: string; views: number; visitors: number }[] = [];
    for (let i = 29; i >= 0; i--) {
      const day = new Date(Date.now() - i * DAY).toISOString().slice(0, 10);
      const vs = V.filter((v) => v.at.startsWith(day));
      days.push({ day, views: vs.length, visitors: new Set(vs.map((v) => v.visitor)).size });
    }
    const top = (key: "path" | "country" | "referrer", n = 10) => {
      const m = new Map<string, number>();
      for (const v of V) {
        const k = key === "path" ? v.path.replace(/^\/t\/[^/]+/, "/t/…").replace(/^\/view\/[^/]+/, "/view/…") : v[key];
        if (k) m.set(k, (m.get(k) ?? 0) + 1);
      }
      return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, c]) => ({ key: k, count: c }));
    };
    const since = (ms: number) => V.filter((v) => Date.parse(v.at) > Date.now() - ms);
    const uniq = (vs: typeof V) => new Set(vs.map((v) => v.visitor)).size;

    // All-time numbers (for a CV or an application). Visits are counted in the database.
    const vs: VisitSummary = (visits.data as VisitSummary | null) ?? {
      views: 0, visitors: 0, first_at: null, countries: [], user_countries: [], months: [],
    };
    const T = teams.data ?? [];
    const summary: UsageSummary = {
      accounts: users.length,
      activeAccounts30: users.filter((u) => u.last_sign_in_at && Date.parse(u.last_sign_in_at) > Date.now() - 30 * DAY).length,
      projects: T.length,
      connectedProjects: teamRows.filter((t) => t.onshape).length,
      teamNumbers: new Set(T.map((t) => t.team_number).filter((n) => n != null)).size,
      communities: (comms.data ?? []).length,
      communityMembers: new Set((commMembers.data ?? []).map((m) => m.user_id)).size,
      notes: N.length,
      snapshots: S.filter((s) => s.status === "ready").length,
      visitors: vs.visitors,
      views: vs.views,
      countries: vs.countries.length,
      userCountries: vs.user_countries.length,
      since: vs.first_at,
      topCountries: vs.countries.slice(0, 15),
      months: monthlyGrowth(users.map((u) => u.created_at), T.map((t) => t.created_at), vs.months),
    };

    return Response.json({
      summary,
      cv: cvText(summary),
      allTimeTracking: !visits.error,
      totals: {
        users: users.length,
        users7: users.filter((u) => Date.parse(u.created_at) > Date.now() - 7 * DAY).length,
        active7: users.filter((u) => u.last_sign_in_at && Date.parse(u.last_sign_in_at) > Date.now() - 7 * DAY).length,
        teams: teamRows.length,
        connected: teamRows.filter((t) => t.onshape).length,
        notes: N.length,
        snapshots: S.filter((s) => s.status === "ready").length,
        views24: since(DAY).length,
        visitors24: uniq(since(DAY)),
        views7: since(7 * DAY).length,
        visitors7: uniq(since(7 * DAY)),
        visitors30: uniq(V),
        online: V.filter((v) => Date.parse(v.at) > Date.now() - 5 * 60_000).map((v) => v.visitor).filter((v, i, a) => a.indexOf(v) === i).length,
      },
      days,
      pages: top("path"),
      countries: top("country"),
      referrers: top("referrer"),
      users: userRows,
      teams: teamRows,
      activity: N.slice(0, 25).map((n) => ({ at: n.created_at, who: n.author_name, team: teamName.get(n.team_id) ?? "?", what: n.parent_id ? "reply" : n.kind })),
      tracking: !views.error,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return errorResponse(e);
  }
}
