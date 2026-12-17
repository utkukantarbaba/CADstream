export type Team = {
  id: string;
  name: string;
  team_number: number | null;
  slug: string;
  invite_code: string;
  created_by: string;
  /** Public URL of the project logo (needs the teams.logo_url column) */
  logo_url?: string | null;
};

export type RecentEdit = { user: string; at: string; what: string };

export type Assembly = { id: string; name: string };

export type OnshapeLink = {
  element_id: string;
  assemblies?: Assembly[] | null;
  recent_edits?: RecentEdit[] | null;
  team_id: string;
  document_url: string;
  document_name: string | null;
  webhook_id: string | null;
  has_pending_changes: boolean;
  last_change_at: string | null;
  last_export_at: string | null;
  api_calls_used: number;
  status: "connected" | "exporting" | "error";
  last_error: string | null;
};

export type Snapshot = {
  id: string;
  element_id?: string | null;
  team_id: string;
  trigger: "initial" | "change" | "version" | "manual";
  label: string | null;
  status: "pending" | "ready" | "failed";
  translation_id: string | null;
  storage_path: string | null;
  error: string | null;
  created_at: string;
  ready_at: string | null;
};

export type Vec3 = { x: number; y: number; z: number };

export type NoteKind = "note" | "question" | "suggestion";

export type Note = {
  id: string;
  team_id: string;
  author_id: string;
  author_name: string;
  kind: NoteKind;
  body: string;
  position: Vec3 | null;
  snapshot_id: string | null;
  parent_id: string | null;
  resolved: boolean;
  created_at: string;
};

export const KIND_LABEL: Record<NoteKind, string> = {
  note: "Note",
  question: "Question",
  suggestion: "Suggestion",
};

export const KIND_COLOR: Record<NoteKind, string> = {
  note: "#0ea5e9",
  question: "#f59e0b",
  suggestion: "#10b981",
};

export const TRIGGER_LABEL: Record<Snapshot["trigger"], string> = {
  initial: "First connection",
  change: "Automatic",
  version: "Onshape version",
  manual: "Manual",
};

export function formatTime(iso: string) {
  return new Intl.DateTimeFormat("en-US", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function timeAgo(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return formatTime(iso);
}
