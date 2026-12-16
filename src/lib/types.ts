export type Team = {
  id: string;
  name: string;
  team_number: number | null;
  slug: string;
  invite_code: string;
  created_by: string;
};

export type OnshapeLink = {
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
  note: "Not",
  question: "Soru",
  suggestion: "Tavsiye",
};

export const KIND_COLOR: Record<NoteKind, string> = {
  note: "#0ea5e9",
  question: "#f59e0b",
  suggestion: "#10b981",
};

export const TRIGGER_LABEL: Record<Snapshot["trigger"], string> = {
  initial: "İlk bağlantı",
  change: "Otomatik",
  version: "Onshape versiyonu",
  manual: "Elle",
};

export function formatTime(iso: string) {
  return new Intl.DateTimeFormat("tr-TR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function timeAgo(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "az önce";
  if (s < 3600) return `${Math.floor(s / 60)} dk önce`;
  if (s < 86400) return `${Math.floor(s / 3600)} sa önce`;
  return formatTime(iso);
}
