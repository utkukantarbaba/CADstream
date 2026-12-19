import { describe, expect, it } from "vitest";
import { cvText, lastMonths, monthlyGrowth, type UsageSummary } from "../src/lib/usage-summary";

describe("usage summary", () => {
  it("son 12 ayı yıl geçişiyle sıralar", () => {
    const m = lastMonths(new Date("2026-02-10T00:00:00Z"));
    expect(m).toHaveLength(12);
    expect(m[0]).toBe("2025-03");
    expect(m.at(-1)).toBe("2026-02");
  });
  it("ay başına yeni hesap, proje ve ziyaretçi sayar", () => {
    const rows = monthlyGrowth(
      ["2026-12-01T10:00:00Z", "2026-12-18T10:00:00Z", "2026-11-03T00:00:00Z"],
      ["2026-12-05T00:00:00Z"],
      [{ month: "2026-12", views: 40, visitors: 9 }],
      new Date("2026-12-19T00:00:00Z"),
    );
    expect(rows.at(-1)).toEqual({ month: "2026-12", accounts: 2, projects: 1, visitors: 9, views: 40 });
    expect(rows.at(-2)).toMatchObject({ month: "2026-11", accounts: 1, visitors: 0 });
  });
  it("CV metnini yazar, boş kalemleri atlar", () => {
    const s: UsageSummary = {
      accounts: 1, activeAccounts30: 0, projects: 3, connectedProjects: 2, teamNumbers: 0, communities: 1, communityMembers: 4,
      notes: 0, snapshots: 0, visitors: 1200, views: 5000, countries: 7, userCountries: 2, since: "2026-12-16T00:00:00Z",
      topCountries: [], months: [],
    };
    const t = cvText(s);
    expect(t).toContain("1 registered user\n");
    expect(t).toContain("3 robot projects, 2 live-synced from Onshape");
    expect(t).toContain("1 team community");
    expect(t).toContain("1,200 unique visitors from 7 countries since December 2026");
    expect(t).not.toContain("design note");
  });
});
