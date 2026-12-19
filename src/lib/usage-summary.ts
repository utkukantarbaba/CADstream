/** All-time usage numbers for the admin page ("for your CV" box). Pure functions, no database access. */

export type Count = { key: string; count: number };
export type VisitSummary = {
  views: number;
  visitors: number;
  first_at: string | null;
  countries: Count[];
  user_countries: Count[];
  months: { month: string; views: number; visitors: number }[];
};
export type MonthRow = { month: string; accounts: number; projects: number; visitors: number; views: number };
export type UsageSummary = {
  accounts: number;
  activeAccounts30: number;
  projects: number;
  connectedProjects: number;
  teamNumbers: number;
  communities: number;
  communityMembers: number;
  notes: number;
  snapshots: number;
  visitors: number;
  views: number;
  countries: number;
  userCountries: number;
  since: string | null;
  topCountries: Count[];
  months: MonthRow[];
};

const month = (iso: string) => iso.slice(0, 7);

/** The last `n` calendar months up to `now`, oldest first, as YYYY-MM. */
export function lastMonths(now: Date, n = 12): string[] {
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    out.push(d.toISOString().slice(0, 7));
  }
  return out;
}

/** New accounts, new projects and visitors per month for the last 12 months. */
export function monthlyGrowth(accountDates: string[], projectDates: string[], visits: VisitSummary["months"], now = new Date()): MonthRow[] {
  const byVisit = new Map(visits.map((v) => [v.month, v]));
  return lastMonths(now).map((m) => ({
    month: m,
    accounts: accountDates.filter((d) => month(d) === m).length,
    projects: projectDates.filter((d) => month(d) === m).length,
    visitors: byVisit.get(m)?.visitors ?? 0,
    views: byVisit.get(m)?.views ?? 0,
  }));
}

const fmt = (n: number) => n.toLocaleString("en-US");
const plural = (n: number, one: string, many = `${one}s`) => `${fmt(n)} ${n === 1 ? one : many}`;

/** A short English summary to paste into a CV, an application or a Chief Delphi post. */
export function cvText(s: UsageSummary, site = "getcadon.com"): string {
  const since = s.since ? new Date(s.since).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }) : null;
  const lines = [
    `CadOn (${site}): a shared 3D CAD workspace for robotics teams.`,
    `- ${plural(s.accounts, "registered user")}${s.activeAccounts30 ? ` (${fmt(s.activeAccounts30)} active in the last 30 days)` : ""}`,
    `- ${plural(s.projects, "robot project")}${s.connectedProjects ? `, ${fmt(s.connectedProjects)} live-synced from Onshape` : ""}`,
  ];
  if (s.teamNumbers || s.communities) {
    const parts = [s.teamNumbers ? plural(s.teamNumbers, "team number") : null, s.communities ? plural(s.communities, "team community", "team communities") : null].filter(Boolean);
    lines.push(`- ${parts.join(", ")}`);
  }
  if (s.visitors) lines.push(`- ${plural(s.visitors, "unique visitor")} from ${plural(s.countries, "country", "countries")}${since ? ` since ${since}` : ""}`);
  if (s.notes) lines.push(`- ${plural(s.notes, "design note")} and ${plural(s.snapshots, "3D model version")} shared`);
  return lines.join("\n");
}
