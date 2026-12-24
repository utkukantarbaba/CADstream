export type ProjectChoice = { slug: string; name: string; created_at?: string | null; last_export_at?: string | null };

/** Season in a project name, e.g. 2026 for "2026 Robot"; 0 when there is none */
function season(name: string) {
  return Math.max(0, ...(name.match(/(?<!\d)20\d\d(?!\d)/g) ?? []).map(Number));
}

/** The project the site opens on: the newest season, then the latest model update, then the newest project */
export function pickCurrentProject<T extends ProjectChoice>(projects: T[]): T | null {
  return [...projects].sort((a, b) =>
    season(b.name) - season(a.name) ||
    (b.last_export_at ?? "").localeCompare(a.last_export_at ?? "") ||
    (b.created_at ?? "").localeCompare(a.created_at ?? ""))[0] ?? null;
}
