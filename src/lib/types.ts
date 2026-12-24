import type { JointSettings } from "@/lib/joint-pose";
import type { Kinematics } from "@/lib/kinematics";
export type Team = {
  id: string;
  name: string;
  team_number: number | null;
  slug: string;
  invite_code: string;
  created_by: string;
  /** Public URL of the project logo (needs the teams.logo_url column) */
  logo_url?: string | null;
  /** Secret for the public read-only link; null when sharing is off */
  share_token?: string | null;
  created_at?: string;
  /** When the project started (yyyy-mm-dd); falls back to created_at */
  started_on?: string | null;
  /** The community (robotics team, club) the project belongs to, if any */
  community_id?: string | null;
  /** Small picture of the robot for project cards, saved from the 3D view */
  preview_url?: string | null;
  /** The model version the preview shows */
  preview_snapshot?: string | null;
  /** The team's own names and limits for moving joints, by Onshape mate id */
  joint_settings?: JointSettings | null;
};

/** A group such as a robotics team that holds several projects; its members see all of them */
export type Community = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logo_url: string | null;
  invite_code: string;
  created_by: string | null;
  created_at: string;
};

export type CommunityMember = {
  community_id: string;
  user_id: string;
  role: "owner" | "admin" | "member";
  display_name: string;
  avatar_url: string | null;
  joined_at: string;
};

export type CommunityRequest = {
  id: string;
  community_id: string;
  team_id: string;
  team_name: string;
  requested_by: string;
  requester_name: string;
  status: "pending" | "accepted" | "declined";
  created_at: string;
};

/** "Started Dec 1, 2026 · 16 days ago" */
export function startedText(t: Pick<Team, "started_on" | "created_at">) {
  const day = t.started_on ?? t.created_at?.slice(0, 10);
  if (!day) return null;
  const d = new Date(`${day}T12:00:00`);
  const date = d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  const days = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  const ago = days < 1 ? "today" : days < 60 ? `${days} ${days === 1 ? "day" : "days"} ago`
    : days < 730 ? `${Math.round(days / 30.4)} months ago` : `${Math.floor(days / 365)} years ago`;
  return { date, ago, day };
}

export type Role = "owner" | "member" | "viewer";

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
  calls_year?: number | null;
  calls_year_start?: string | null;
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
  /** Moving joints read from Onshape with this model (null = not read yet) */
  kinematics?: Kinematics | null;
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
  /** Camera saved with the note, restored when the note is opened */
  camera?: CamView | null;
  /** Name of the part the pin sits on */
  part_name?: string | null;
  assignee_id?: string | null;
  assignee_name?: string | null;
  priority?: Priority | null;
  /** yyyy-mm-dd */
  due_date?: string | null;
  /** Marked-up screenshot attached to the note */
  image_url?: string | null;
};

/** p = camera position, t = orbit target (model space), o = orthographic, z = ortho zoom */
export type CamView = { p: [number, number, number]; t: [number, number, number]; o: boolean; z?: number };

export type Priority = "low" | "high" | "critical";
export const PRIORITY_LABEL: Record<Priority, string> = { low: "Low", high: "High", critical: "Critical" };
export const PRIORITY_STYLE: Record<Priority, string> = {
  low: "bg-neutral-100 text-neutral-500",
  high: "bg-amber-100 text-amber-800",
  critical: "bg-red-100 text-red-700",
};

export type TaskStatus = "todo" | "doing" | "done";
export const TASK_STATUS_LABEL: Record<TaskStatus, string> = { todo: "To do", doing: "In progress", done: "Done" };

/** A job given to a team member; separate from notes on the 3D model */
export type Task = {
  id: string;
  title: string;
  details: string | null;
  status: TaskStatus;
  priority: Priority | null;
  /** yyyy-mm-dd */
  due_date: string | null;
  team_id: string | null;
  assignee_id: string | null;
  assignee_name: string | null;
  created_by: string | null;
  created_by_name: string;
  created_at: string;
  done_at: string | null;
};

/** Someone in the team, from the site_people database function */
export type Person = { user_id: string; name: string; avatar_url: string | null };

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
