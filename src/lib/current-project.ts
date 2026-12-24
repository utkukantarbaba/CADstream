export type ProjectChoice = { slug: string; name: string; created_at?: string | null; last_export_at?: string | null; has_model?: boolean };

/** Season in a project name, e.g. 2026 for "2026 Robot"; 0 when there is none */
function season(name: string) {
  return Math.max(0, ...(name.match(/(?<!\d)20\d\d(?!\d)/g) ?? []).map(Number));
}

/** The project the site opens on: one with a robot to look at, then the newest season, then the latest model update, then the newest project */
export function pickCurrentProject<T extends ProjectChoice>(projects: T[]): T | null {
  return [...projects].sort((a, b) =>
    Number(b.has_model ?? false) - Number(a.has_model ?? false) ||
    season(b.name) - season(a.name) ||
    (b.last_export_at ?? "").localeCompare(a.last_export_at ?? "") ||
    (b.created_at ?? "").localeCompare(a.created_at ?? ""))[0] ?? null;
}
