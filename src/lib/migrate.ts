import postgres from "postgres";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * Small schema updates the app applies by itself, so nobody has to paste SQL into Supabase.
 * Uses the Postgres URL that the Supabase→Vercel integration adds to the environment.
 * Each step runs once, in order; public.app_schema remembers how far the database is.
 */
const STEPS: string[][] = [
  // 1: project logos
  ["alter table public.teams add column if not exists logo_url text"],
  // 2: richer notes (saved camera view, part, assignee, priority, due date, image), viewer role, share links
  [
    "alter table public.notes add column if not exists camera jsonb",
    "alter table public.notes add column if not exists part_name text",
    "alter table public.notes add column if not exists assignee_id uuid references auth.users(id) on delete set null",
    "alter table public.notes add column if not exists assignee_name text",
    "alter table public.notes add column if not exists priority text check (priority in ('low', 'high', 'critical'))",
    "alter table public.notes add column if not exists due_date date",
    "alter table public.notes add column if not exists image_url text",
    "alter table public.teams add column if not exists share_token text unique",
    "alter table public.team_members drop constraint if exists team_members_role_check",
    "alter table public.team_members add constraint team_members_role_check check (role in ('owner', 'member', 'viewer'))",
    `create or replace function public.can_edit_team(t uuid)
       returns boolean language sql stable security definer set search_path = public as $$
       select exists (select 1 from team_members where team_id = t and user_id = auth.uid() and role in ('owner', 'member'));
     $$`,
    "grant execute on function public.can_edit_team(uuid) to authenticated",
    `drop policy if exists "members write notes" on public.notes`,
    `create policy "members write notes" on public.notes for insert
       with check (public.can_edit_team(team_id) and author_id = auth.uid())`,
    `drop policy if exists "author or owner updates notes" on public.notes`,
    `create policy "author or owner updates notes" on public.notes for update using (public.can_edit_team(team_id))`,
    `drop policy if exists "owner changes roles" on public.team_members`,
    `create policy "owner changes roles" on public.team_members for update
       using (public.is_team_owner(team_id) and role <> 'owner') with check (role in ('member', 'viewer'))`,
    "grant update (role) on public.team_members to authenticated",
  ],
  // 3: anonymous page view counter for the admin page (server writes it; no client access)
  [
    `create table if not exists public.page_views (
       id bigint generated always as identity primary key,
       at timestamptz not null default now(),
       path text not null,
       visitor text not null,
       user_id uuid references auth.users(id) on delete set null,
       country text,
       referrer text
     )`,
    "create index if not exists page_views_at_idx on public.page_views(at desc)",
    "alter table public.page_views enable row level security",
    "grant all on public.page_views to service_role",
  ],
  // 4: project start date the owner can set (defaults to the creation date)
  ["alter table public.teams add column if not exists started_on date"],
  // 5: yearly Onshape API budget per project, fewer repeat calls
  [
    "alter table public.onshape_links add column if not exists calls_year int not null default 0",
    "alter table public.onshape_links add column if not exists calls_year_start date",
    "alter table public.onshape_links add column if not exists recent_edits_at timestamptz",
    "alter table public.onshape_links add column if not exists assemblies_at timestamptz",
    "update public.onshape_links set calls_year = api_calls_used, calls_year_start = current_date where calls_year_start is null",
    "alter table public.snapshots add column if not exists check_count int not null default 0",
    "alter table public.snapshots add column if not exists checked_at timestamptz",
    `create or replace function public.add_api_calls(p_team uuid, p_n int)
       returns void language sql security definer set search_path = public as $$
       update onshape_links set
         api_calls_used = api_calls_used + p_n,
         calls_year = case when calls_year_start is null or calls_year_start <= current_date - 365 then p_n else calls_year + p_n end,
         calls_year_start = case when calls_year_start is null or calls_year_start <= current_date - 365 then current_date else calls_year_start end
       where team_id = p_team;
     $$`,
    "revoke execute on function public.add_api_calls(uuid, int) from public, anon, authenticated",
    "grant execute on function public.add_api_calls(uuid, int) to service_role",
  ],
  // 6: profile photos, shown next to the member's name in every project
  ["alter table public.team_members add column if not exists avatar_url text"],
  // 7: active time on the site per user and day (for the profile page); only minutes, no pages or IPs
  [
    `create table if not exists public.user_time (
       user_id uuid not null references auth.users(id) on delete cascade,
       day date not null default current_date,
       seconds int not null default 0,
       primary key (user_id, day)
     )`,
    "alter table public.user_time enable row level security",
    `drop policy if exists "read own time" on public.user_time`,
    `create policy "read own time" on public.user_time for select using (user_id = auth.uid())`,
    "grant select on public.user_time to authenticated",
    `create or replace function public.add_active_time(p_seconds int)
       returns void language sql security definer set search_path = public as $$
       insert into user_time (user_id, day, seconds) values (auth.uid(), current_date, least(greatest(p_seconds, 0), 90))
       on conflict (user_id, day) do update set seconds = least(user_time.seconds + excluded.seconds, 86400);
     $$`,
    "revoke execute on function public.add_active_time(int) from public, anon",
    "grant execute on function public.add_active_time(int) to authenticated",
  ],
];

export const SCHEMA_VERSION = STEPS.length;

function dbUrl() {
  return process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_URL || process.env.DATABASE_URL || null;
}

export async function hasLogoColumn() {
  const { error } = await supabaseAdmin().from("teams").select("logo_url").limit(1);
  return !error;
}

let running: Promise<number | false> | null = null;

/**
 * Brings the schema up to date once per server instance.
 * Returns the schema version, or false when no database URL is available.
 */
export function ensureSchema(): Promise<number | false> {
  running ??= (async () => {
    const url = dbUrl();
    if (!url) return false;
    const sql = postgres(url, { ssl: "require", max: 1, prepare: false, idle_timeout: 5 });
    try {
      await sql.unsafe(`create table if not exists public.app_schema (id int primary key default 1 check (id = 1), version int not null default 0)`);
      await sql.unsafe("alter table public.app_schema enable row level security");
      await sql.unsafe("insert into public.app_schema (id, version) values (1, 0) on conflict (id) do nothing");
      const [{ version }] = await sql.unsafe<{ version: number }[]>("select version from public.app_schema where id = 1");
      if (version >= STEPS.length) return version;
      for (let v = version; v < STEPS.length; v++) {
        await sql.begin(async (tx) => {
          for (const stmt of STEPS[v]) await tx.unsafe(stmt);
          await tx.unsafe(`update public.app_schema set version = ${v + 1} where id = 1`);
        });
      }
      // Let the Supabase REST API see new columns right away
      await sql.unsafe("notify pgrst, 'reload schema'");
      return STEPS.length;
    } finally {
      await sql.end({ timeout: 5 });
    }
  })().catch((e) => {
    running = null;
    throw e;
  });
  return running;
}

/** Waits until the REST API sees the logo column (schema reload takes a moment) */
export async function waitForLogoColumn(tries = 10) {
  for (let i = 0; i < tries; i++) {
    if (await hasLogoColumn()) return true;
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}
