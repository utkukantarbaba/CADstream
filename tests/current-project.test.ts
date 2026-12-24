import { describe, expect, it } from "vitest";
import { pickCurrentProject } from "@/lib/current-project";

const p = (name: string, last_export_at: string | null = null, created_at = "2026-01-01") => ({ slug: name, name, last_export_at, created_at });

describe("pickCurrentProject", () => {
  it("opens the newest season, even when an older robot was updated later", () => {
    expect(pickCurrentProject([p("2025 Robot", "2026-12-20"), p("X-SHARC 2026", "2026-12-01"), p("Swerve test")])?.name).toBe("X-SHARC 2026");
  });
  it("falls back to the latest model update, then to the newest project", () => {
    expect(pickCurrentProject([p("A"), p("B", "2026-12-01"), p("C", "2026-12-05")])?.name).toBe("C");
    expect(pickCurrentProject([p("A", null, "2026-02-01"), p("B", null, "2026-03-01")])?.name).toBe("B");
  });
  it("stays on last season's robot until the new project has a model", () => {
    const old = { ...p("2026 Robot"), has_model: true };
    expect(pickCurrentProject([p("2027 Robot"), old])?.name).toBe("2026 Robot");
    expect(pickCurrentProject([{ ...p("2027 Robot"), has_model: true }, old])?.name).toBe("2027 Robot");
  });
  it("ignores numbers that are not a season", () => {
    expect(pickCurrentProject([p("Part 120999"), p("2026 Robot")])?.name).toBe("2026 Robot");
  });
  it("has no answer without projects", () => {
    expect(pickCurrentProject([])).toBeNull();
  });
});
