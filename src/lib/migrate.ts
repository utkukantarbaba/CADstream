import postgres from "postgres";
import { SITE_TEAM_SLUG } from "@/lib/site";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * Small schema updates the app applies by itself, so nobody has to paste SQL into Supabase.
 * Uses the Postgres URL that the Supabase→Vercel integration adds to the environment.
 * Each step runs once, in order; public.app_schema remembers how far the database is.
 */
export const STEPS: string[][] = [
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
  // 8: communities (a robotics team, a club) that hold several projects; members see all its projects
  [
    `create table if not exists public.communities (
       id uuid primary key default gen_random_uuid(),
       name text not null check (char_length(name) between 2 and 80),
       slug text not null unique,
       description text check (char_length(description) <= 300),
       logo_url text,
       invite_code text not null unique default substr(md5(gen_random_uuid()::text), 1, 12),
       created_by uuid references auth.users(id) on delete set null,
       created_at timestamptz not null default now()
     )`,
    `create table if not exists public.community_members (
       community_id uuid not null references public.communities(id) on delete cascade,
       user_id uuid not null references auth.users(id) on delete cascade,
       role text not null default 'member' check (role in ('owner', 'admin', 'member')),
       display_name text not null default '',
       avatar_url text,
       joined_at timestamptz not null default now(),
       primary key (community_id, user_id)
     )`,
    "alter table public.teams add column if not exists community_id uuid references public.communities(id) on delete set null",
    "create index if not exists teams_community_idx on public.teams(community_id)",
    `create or replace function public.is_community_member(c uuid)
       returns boolean language sql stable security definer set search_path = public as $$
       select exists (select 1 from community_members where community_id = c and user_id = auth.uid());
     $$`,
    "grant execute on function public.is_community_member(uuid) to authenticated",
    "alter table public.communities enable row level security",
    "alter table public.community_members enable row level security",
    `drop policy if exists "members read community" on public.communities`,
    `create policy "members read community" on public.communities for select using (public.is_community_member(id))`,
    `drop policy if exists "members read community members" on public.community_members`,
    `create policy "members read community members" on public.community_members for select using (public.is_community_member(community_id))`,
    `drop policy if exists "leave community" on public.community_members`,
    `create policy "leave community" on public.community_members for delete using (user_id = auth.uid() and role <> 'owner')`,
    "grant select on public.communities, public.community_members to authenticated",
    "grant delete on public.community_members to authenticated",
    "grant all on public.communities, public.community_members to service_role",
    // Community members see the community's projects (to open or join them)
    `drop policy if exists "community members read teams" on public.teams`,
    `create policy "community members read teams" on public.teams for select
       using (community_id is not null and public.is_community_member(community_id))`,
    `create or replace function public.create_community(p_name text, p_description text, p_display_name text)
       returns public.communities language plpgsql security definer set search_path = public as $$
       declare base text; candidate text; c public.communities;
       begin
         if auth.uid() is null then raise exception 'not authenticated'; end if;
         base := trim(both '-' from regexp_replace(lower(p_name), '[^a-z0-9]+', '-', 'g'));
         if base = '' or base is null then base := 'community'; end if;
         candidate := base;
         while exists (select 1 from communities where slug = candidate) loop
           candidate := base || '-' || substr(md5(gen_random_uuid()::text), 1, 4);
         end loop;
         insert into communities(name, slug, description, created_by)
           values (trim(p_name), candidate, nullif(trim(p_description), ''), auth.uid()) returning * into c;
         insert into community_members(community_id, user_id, role, display_name) values (c.id, auth.uid(), 'owner', p_display_name);
         return c;
       end $$`,
    `create or replace function public.join_community(p_invite_code text, p_display_name text)
       returns public.communities language plpgsql security definer set search_path = public as $$
       declare c public.communities;
       begin
         if auth.uid() is null then raise exception 'not authenticated'; end if;
         select * into c from communities where invite_code = lower(trim(p_invite_code));
         if c.id is null then raise exception 'invite code not found'; end if;
         insert into community_members(community_id, user_id, role, display_name)
           values (c.id, auth.uid(), 'member', p_display_name) on conflict (community_id, user_id) do nothing;
         return c;
       end $$`,
    `create or replace function public.create_team(p_name text, p_team_number int, p_display_name text, p_community uuid)
       returns public.teams language plpgsql security definer set search_path = public as $$
       declare t public.teams;
       begin
         if p_community is not null and not public.is_community_member(p_community) then
           raise exception 'not a member of this community';
         end if;
         t := public.create_team(p_name, p_team_number, p_display_name);
         if p_community is not null then
           update teams set community_id = p_community where id = t.id returning * into t;
         end if;
         return t;
       end $$`,
    // A community member opens one of the community's projects: they become a member of it
    `create or replace function public.join_community_project(p_team uuid, p_display_name text)
       returns public.teams language plpgsql security definer set search_path = public as $$
       declare t public.teams;
       begin
         select * into t from teams where id = p_team;
         if t.id is null or t.community_id is null or not public.is_community_member(t.community_id) then
           raise exception 'not found';
         end if;
         insert into team_members(team_id, user_id, role, display_name)
           values (t.id, auth.uid(), 'member', p_display_name) on conflict (team_id, user_id) do nothing;
         return t;
       end $$`,
    // The project owner puts a project into one of their communities (or takes it out with null)
    `create or replace function public.set_team_community(p_team uuid, p_community uuid)
       returns void language plpgsql security definer set search_path = public as $$
       begin
         if not public.is_team_owner(p_team) then raise exception 'only the project owner can do this'; end if;
         if p_community is not null and not public.is_community_member(p_community) then
           raise exception 'not a member of this community';
         end if;
         update teams set community_id = p_community where id = p_team;
       end $$`,
    `create or replace function public.update_community(p_community uuid, p_name text, p_description text, p_new_code boolean)
       returns public.communities language plpgsql security definer set search_path = public as $$
       declare c public.communities;
       begin
         if not exists (select 1 from community_members where community_id = p_community and user_id = auth.uid() and role in ('owner', 'admin')) then
           raise exception 'only community admins can do this';
         end if;
         update communities set
           name = coalesce(nullif(trim(p_name), ''), name),
           description = case when p_description is null then description else nullif(trim(p_description), '') end,
           invite_code = case when p_new_code then substr(md5(gen_random_uuid()::text), 1, 12) else invite_code end
         where id = p_community returning * into c;
         return c;
       end $$`,
    "revoke execute on function public.create_community(text, text, text) from public, anon",
    "revoke execute on function public.join_community(text, text) from public, anon",
    "revoke execute on function public.create_team(text, int, text, uuid) from public, anon",
    "revoke execute on function public.join_community_project(uuid, text) from public, anon",
    "revoke execute on function public.set_team_community(uuid, uuid) from public, anon",
    "revoke execute on function public.update_community(uuid, text, text, boolean) from public, anon",
    "grant execute on function public.create_community(text, text, text) to authenticated",
    "grant execute on function public.join_community(text, text) to authenticated",
    "grant execute on function public.create_team(text, int, text, uuid) to authenticated",
    "grant execute on function public.join_community_project(uuid, text) to authenticated",
    "grant execute on function public.set_team_community(uuid, uuid) to authenticated",
    "grant execute on function public.update_community(uuid, text, text, boolean) to authenticated",
  ],
  // v9: moving a project into a community needs the community owner: the owner moves directly,
  // anyone else sends a request that the owner accepts or declines.
  [
    `create table if not exists public.community_requests (
       id uuid primary key default gen_random_uuid(),
       community_id uuid not null references public.communities(id) on delete cascade,
       team_id uuid not null references public.teams(id) on delete cascade,
       team_name text not null default '',
       requested_by uuid not null references auth.users(id) on delete cascade,
       requester_name text not null default '',
       status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
       created_at timestamptz not null default now(),
       decided_at timestamptz,
       decided_by uuid
     )`,
    "create unique index if not exists community_requests_pending on public.community_requests (community_id, team_id) where status = 'pending'",
    `create or replace function public.is_community_owner(c uuid)
       returns boolean language sql stable security definer set search_path = public as $$
       select exists (select 1 from community_members where community_id = c and user_id = auth.uid() and role = 'owner');
     $$`,
    "grant execute on function public.is_community_owner(uuid) to authenticated",
    "alter table public.community_requests enable row level security",
    `drop policy if exists "read own or owned community requests" on public.community_requests`,
    `create policy "read own or owned community requests" on public.community_requests for select
       using (requested_by = auth.uid() or public.is_community_owner(community_id))`,
    // Taking a project out stays with the project owner; putting one in now needs the community owner
    `create or replace function public.set_team_community(p_team uuid, p_community uuid)
       returns void language plpgsql security definer set search_path = public as $$
       begin
         if not public.is_team_owner(p_team) then raise exception 'only the project owner can do this'; end if;
         if p_community is not null and not public.is_community_owner(p_community) then
           raise exception 'only the community owner can add projects directly';
         end if;
         update teams set community_id = p_community where id = p_team;
         if p_community is null then
           update community_requests set status = 'declined', decided_at = now(), decided_by = auth.uid()
             where team_id = p_team and status = 'pending';
         end if;
       end $$`,
    // Returns 'added' (caller owns the community), 'requested', or 'already'
    `create or replace function public.request_community_project(p_team uuid, p_community uuid, p_display_name text)
       returns text language plpgsql security definer set search_path = public as $$
       declare t public.teams;
       begin
         if not public.is_team_owner(p_team) then raise exception 'only the project owner can do this'; end if;
         if not public.is_community_member(p_community) then raise exception 'not a member of this community'; end if;
         select * into t from teams where id = p_team;
         if t.community_id = p_community then return 'already'; end if;
         if public.is_community_owner(p_community) then
           update teams set community_id = p_community where id = p_team;
           update community_requests set status = 'accepted', decided_at = now(), decided_by = auth.uid()
             where team_id = p_team and status = 'pending';
           return 'added';
         end if;
         insert into community_requests (community_id, team_id, team_name, requested_by, requester_name)
           values (p_community, p_team, t.name, auth.uid(), coalesce(nullif(trim(p_display_name), ''), 'Member'))
           on conflict (community_id, team_id) where status = 'pending' do nothing;
         return 'requested';
       end $$`,
    // The community owner accepts or declines; returns the new status
    `create or replace function public.decide_community_request(p_request uuid, p_accept boolean)
       returns text language plpgsql security definer set search_path = public as $$
       declare r public.community_requests;
       begin
         select * into r from community_requests where id = p_request and status = 'pending';
         if r.id is null then raise exception 'request not found'; end if;
         if not public.is_community_owner(r.community_id) then raise exception 'only the community owner can do this'; end if;
         if p_accept then
           -- The requester must still own the project
           if not exists (select 1 from team_members where team_id = r.team_id and user_id = r.requested_by and role = 'owner') then
             update community_requests set status = 'declined', decided_at = now(), decided_by = auth.uid() where id = r.id;
             raise exception 'request not found';
           end if;
           update teams set community_id = r.community_id where id = r.team_id;
         end if;
         update community_requests set status = case when p_accept then 'accepted' else 'declined' end,
           decided_at = now(), decided_by = auth.uid() where id = r.id;
         return case when p_accept then 'accepted' else 'declined' end;
       end $$`,
    `create or replace function public.cancel_community_request(p_request uuid)
       returns void language plpgsql security definer set search_path = public as $$
       begin
         delete from community_requests where id = p_request and requested_by = auth.uid() and status = 'pending';
       end $$`,
    "revoke execute on function public.request_community_project(uuid, uuid, text) from public, anon",
    "revoke execute on function public.decide_community_request(uuid, boolean) from public, anon",
    "revoke execute on function public.cancel_community_request(uuid) from public, anon",
    "grant execute on function public.request_community_project(uuid, uuid, text) to authenticated",
    "grant execute on function public.decide_community_request(uuid, boolean) to authenticated",
    "grant execute on function public.cancel_community_request(uuid) to authenticated",
  ],
  // v10: joining a community gives access to all of its projects, including projects added later
  [
    `create or replace function public.community_member_to_teams()
       returns trigger language plpgsql security definer set search_path = public as $$
       begin
         insert into team_members (team_id, user_id, role, display_name, avatar_url)
           select t.id, new.user_id, 'member', coalesce(nullif(new.display_name, ''), 'Member'), new.avatar_url
           from teams t where t.community_id = new.community_id
           on conflict (team_id, user_id) do nothing;
         return new;
       end $$`,
    "drop trigger if exists community_member_to_teams on public.community_members",
    `create trigger community_member_to_teams after insert on public.community_members
       for each row execute function public.community_member_to_teams()`,
    `create or replace function public.team_to_community_members()
       returns trigger language plpgsql security definer set search_path = public as $$
       begin
         if new.community_id is not null and new.community_id is distinct from old.community_id then
           insert into team_members (team_id, user_id, role, display_name, avatar_url)
             select new.id, m.user_id, 'member', coalesce(nullif(m.display_name, ''), 'Member'), m.avatar_url
             from community_members m where m.community_id = new.community_id
             on conflict (team_id, user_id) do nothing;
         end if;
         return new;
       end $$`,
    "drop trigger if exists team_to_community_members on public.teams",
    `create trigger team_to_community_members after update of community_id on public.teams
       for each row execute function public.team_to_community_members()`,
    // Leaving the community also removes you from its projects, except the ones you own
    `create or replace function public.community_member_left()
       returns trigger language plpgsql security definer set search_path = public as $$
       begin
         delete from team_members tm using teams t
           where tm.team_id = t.id and t.community_id = old.community_id
             and tm.user_id = old.user_id and tm.role <> 'owner';
         return old;
       end $$`,
    "drop trigger if exists community_member_left on public.community_members",
    `create trigger community_member_left after delete on public.community_members
       for each row execute function public.community_member_left()`,
    "revoke execute on function public.community_member_left() from public, anon, authenticated",
    "revoke execute on function public.community_member_to_teams() from public, anon, authenticated",
    "revoke execute on function public.team_to_community_members() from public, anon, authenticated",
    // Members who joined before this change get every project of their communities now
    `insert into public.team_members (team_id, user_id, role, display_name, avatar_url)
       select t.id, m.user_id, 'member', coalesce(nullif(m.display_name, ''), 'Member'), m.avatar_url
       from public.community_members m join public.teams t on t.community_id = m.community_id
       on conflict (team_id, user_id) do nothing`,
  ],
  // v11: a small picture of the robot for project cards (saved from the 3D view, no Onshape calls)
  [
    "alter table public.teams add column if not exists preview_url text",
    "alter table public.teams add column if not exists preview_snapshot uuid",
  ],
  // v12: moving joints of the assembly (revolute/slider mates), read with each export
  ["alter table public.snapshots add column if not exists kinematics jsonb"],
  // v13: the team's own joint names and limits (set by the owner in the Joints panel)
  ["alter table public.teams add column if not exists joint_settings jsonb not null default '{}'::jsonb"],
  // v14: all-time visitor numbers for the admin page (counted in the database, only the server may call it)
  [
    "create index if not exists page_views_visitor_idx on public.page_views(visitor)",
    `create or replace function public.admin_visit_summary()
       returns jsonb language sql stable security definer set search_path = public as $$
       select jsonb_build_object(
         'views', (select count(*) from page_views),
         'visitors', (select count(distinct visitor) from page_views),
         'first_at', (select min(at) from page_views),
         'countries', coalesce((select jsonb_agg(jsonb_build_object('key', country, 'count', n) order by n desc)
            from (select country, count(distinct visitor) n from page_views where country is not null group by country) c), '[]'::jsonb),
         'user_countries', coalesce((select jsonb_agg(jsonb_build_object('key', country, 'count', n) order by n desc)
            from (select country, count(distinct user_id) n from page_views where country is not null and user_id is not null group by country) c), '[]'::jsonb),
         'months', coalesce((select jsonb_agg(jsonb_build_object('month', m, 'views', v, 'visitors', u) order by m)
            from (select to_char(date_trunc('month', at), 'YYYY-MM') m, count(*) v, count(distinct visitor) u
                  from page_views group by 1) x), '[]'::jsonb)
       );
     $$`,
    "revoke execute on function public.admin_visit_summary() from public, anon, authenticated",
    "grant execute on function public.admin_visit_summary() to service_role",
  ],
  // v15: launch hardening. The database itself enforces what the UI already shows.
  // - Project owners change only the start date straight from the browser; every other project field
  //   (community, share link, invite code, pictures) goes through the server or an RPC with its own checks.
  // - Notes: the author name comes from the member list, only the author edits a note's text,
  //   and nobody moves a note to another project or changes who wrote it.
  [
    "revoke update on public.teams from authenticated",
    "grant update (started_on) on public.teams to authenticated",
    `create or replace function public.notes_guard()
       returns trigger language plpgsql security definer set search_path = public as $$
       begin
         if auth.uid() is null then return new; end if; -- the server (service role)
         if tg_op = 'INSERT' then
           new.author_name := coalesce(
             (select nullif(display_name, '') from team_members where team_id = new.team_id and user_id = auth.uid()),
             new.author_name);
           new.created_at := now();
           return new;
         end if;
         if new.team_id is distinct from old.team_id or new.author_id is distinct from old.author_id
            or new.author_name is distinct from old.author_name or new.parent_id is distinct from old.parent_id
            or new.created_at is distinct from old.created_at then
           raise exception 'This part of a note cannot be changed';
         end if;
         if old.author_id <> auth.uid() and (new.body is distinct from old.body or new.kind is distinct from old.kind
            or new.position is distinct from old.position or new.snapshot_id is distinct from old.snapshot_id
            or new.image_url is distinct from old.image_url or new.camera is distinct from old.camera
            or new.part_name is distinct from old.part_name) then
           raise exception 'Only the author can edit the text of this note';
         end if;
         return new;
       end $$`,
    "revoke execute on function public.notes_guard() from public, anon, authenticated",
    "drop trigger if exists notes_guard on public.notes",
    "create trigger notes_guard before insert or update on public.notes for each row execute function public.notes_guard()",
  ],
  // v16: Onshape API keys saved on the user's account, so one key pair can connect many projects
  // (Onshape shows the secret only once). Encrypted by the server; no client access at all.
  [
    `create table if not exists public.user_onshape_keys (
       user_id uuid primary key references auth.users(id) on delete cascade,
       access_key_enc text not null,
       secret_key_enc text not null,
       access_key_hint text,
       updated_at timestamptz not null default now()
     )`,
    "alter table public.user_onshape_keys enable row level security",
    "revoke all on public.user_onshape_keys from anon, authenticated",
    "grant all on public.user_onshape_keys to service_role",
  ],
  // v17: the site belongs to one team. Only people in that team's main project, or in the community the
  // project belongs to, can read or create anything. Other accounts keep their rows but see nothing.
  // The team is remembered by id; on an empty database the first project created becomes the team.
  [
    `create table if not exists public.site_team (
       id int primary key default 1 check (id = 1),
       team_id uuid
     )`,
    "alter table public.site_team enable row level security",
    "revoke all on public.site_team from anon, authenticated",
    "grant all on public.site_team to service_role",
    `insert into public.site_team (id, team_id) values (1, (select id from public.teams where slug = '${SITE_TEAM_SLUG}'))
       on conflict (id) do nothing`,
    // Never lock everyone out (or leave the site open) because of a wrong slug: stop instead
    `do $$ begin
       if (select team_id from public.site_team where id = 1) is null and exists (select 1 from public.teams) then
         raise exception 'site team not found, set SITE_TEAM_SLUG';
       end if;
     end $$`,
    `create or replace function public.is_site_user(p_user uuid)
       returns boolean language sql stable security definer set search_path = public as $$
       select p_user is not null and (
         exists (select 1 from site_team where id = 1 and team_id is null)
         or exists (
           select 1 from site_team s join teams main on main.id = s.team_id
             join teams t on t.id = main.id or t.community_id = main.community_id
             join team_members m on m.team_id = t.id
           where m.user_id = p_user)
         or exists (
           select 1 from site_team s join teams main on main.id = s.team_id
             join community_members c on c.community_id = main.community_id
           where c.user_id = p_user));
     $$`,
    "revoke execute on function public.is_site_user(uuid) from public, anon, authenticated",
    "grant execute on function public.is_site_user(uuid) to service_role",
    `create or replace function public.is_site_member()
       returns boolean language sql stable security definer set search_path = public as $$
       select public.is_site_user(auth.uid());
     $$`,
    "revoke execute on function public.is_site_member() from public, anon",
    "grant execute on function public.is_site_member() to authenticated",
    // Every read and write policy goes through these helpers
    `create or replace function public.is_team_member(t uuid)
       returns boolean language sql stable security definer set search_path = public as $$
       select exists (select 1 from team_members where team_id = t and user_id = auth.uid()) and public.is_site_member();
     $$`,
    `create or replace function public.is_team_owner(t uuid)
       returns boolean language sql stable security definer set search_path = public as $$
       select exists (select 1 from team_members where team_id = t and user_id = auth.uid() and role = 'owner') and public.is_site_member();
     $$`,
    `create or replace function public.can_edit_team(t uuid)
       returns boolean language sql stable security definer set search_path = public as $$
       select exists (select 1 from team_members where team_id = t and user_id = auth.uid() and role in ('owner', 'member')) and public.is_site_member();
     $$`,
    `create or replace function public.is_community_member(c uuid)
       returns boolean language sql stable security definer set search_path = public as $$
       select exists (select 1 from community_members where community_id = c and user_id = auth.uid()) and public.is_site_member();
     $$`,
    `create or replace function public.is_community_owner(c uuid)
       returns boolean language sql stable security definer set search_path = public as $$
       select exists (select 1 from community_members where community_id = c and user_id = auth.uid() and role = 'owner') and public.is_site_member();
     $$`,
    // Creating needs membership. The checks sit on the tables, so every create function is covered.
    `create or replace function public.site_members_only()
       returns trigger language plpgsql security definer set search_path = public as $$
       begin
         if auth.uid() is not null and not public.is_site_member() then
           raise exception 'team members only';
         end if;
         return new;
       end $$`,
    "revoke execute on function public.site_members_only() from public, anon, authenticated",
    "drop trigger if exists site_members_only on public.teams",
    "create trigger site_members_only before insert on public.teams for each row execute function public.site_members_only()",
    "drop trigger if exists site_members_only on public.communities",
    "create trigger site_members_only before insert or update on public.communities for each row execute function public.site_members_only()",
    `create or replace function public.claim_site_team()
       returns trigger language plpgsql security definer set search_path = public as $$
       begin
         update site_team set team_id = new.id where id = 1 and team_id is null;
         return new;
       end $$`,
    "revoke execute on function public.claim_site_team() from public, anon, authenticated",
    "drop trigger if exists claim_site_team on public.teams",
    "create trigger claim_site_team after insert on public.teams for each row execute function public.claim_site_team()",
    // Joining: a code that does not make you part of the team (another project's code) is refused and undone
    `create or replace function public.join_team(p_invite_code text, p_display_name text)
       returns public.teams language plpgsql security definer set search_path = public as $$
       declare t public.teams;
       begin
         if auth.uid() is null then raise exception 'not authenticated'; end if;
         select * into t from teams where invite_code = lower(trim(p_invite_code));
         if t.id is null then raise exception 'invite code not found'; end if;
         insert into team_members(team_id, user_id, role, display_name)
           values (t.id, auth.uid(), 'member', p_display_name) on conflict (team_id, user_id) do nothing;
         if not public.is_site_member() then raise exception 'invite code not found'; end if;
         return t;
       end $$`,
    `create or replace function public.join_community(p_invite_code text, p_display_name text)
       returns public.communities language plpgsql security definer set search_path = public as $$
       declare c public.communities;
       begin
         if auth.uid() is null then raise exception 'not authenticated'; end if;
         select * into c from communities where invite_code = lower(trim(p_invite_code));
         if c.id is null then raise exception 'invite code not found'; end if;
         insert into community_members(community_id, user_id, role, display_name)
           values (c.id, auth.uid(), 'member', p_display_name) on conflict (community_id, user_id) do nothing;
         if not public.is_site_member() then raise exception 'invite code not found'; end if;
         return c;
       end $$`,
  ],
  // v18: one team, no communities to manage. The team keeps a single community row behind the scenes, and the
  // v10 triggers use it to give every member every team project. Being in the team now means being in that row.
  [
    // Makes sure the main project has its community; returns it (null while the site has no team yet)
    `create or replace function public.ensure_site_community()
       returns uuid language plpgsql security definer set search_path = public as $$
       declare main public.teams; c uuid;
       begin
         select t.* into main from site_team s join teams t on t.id = s.team_id where s.id = 1;
         if main.id is null then return null; end if;
         if main.community_id is not null then return main.community_id; end if;
         insert into communities (name, slug, created_by)
           values (main.name, 'team-' || substr(md5(gen_random_uuid()::text), 1, 12), main.created_by) returning id into c;
         insert into community_members (community_id, user_id, role, display_name, avatar_url)
           select c, user_id, case when user_id = main.created_by then 'owner' else 'member' end, display_name, avatar_url
           from team_members where team_id = main.id;
         update teams set community_id = c where id = main.id;
         return c;
       end $$`,
    "revoke execute on function public.ensure_site_community() from public, anon, authenticated",
    // A new project belongs to the team; anyone who joins one team project is in the team
    `create or replace function public.team_member_joined()
       returns trigger language plpgsql security definer set search_path = public as $$
       declare c uuid;
       begin
         if new.role = 'owner' then
           c := public.ensure_site_community();
           update teams set community_id = c where id = new.team_id and community_id is null and c is not null;
         end if;
         insert into community_members (community_id, user_id, role, display_name, avatar_url)
           select t.community_id, new.user_id, 'member', new.display_name, new.avatar_url
           from teams t where t.id = new.team_id and t.community_id is not null
           on conflict (community_id, user_id) do nothing;
         return new;
       end $$`,
    "revoke execute on function public.team_member_joined() from public, anon, authenticated",
    "drop trigger if exists team_member_joined on public.team_members",
    `create trigger team_member_joined after insert on public.team_members
       for each row execute function public.team_member_joined()`,
    // Removed from the main project = out of the team, and so out of its other projects (v10 trigger).
    // Skipped when the project itself is being deleted.
    `create or replace function public.team_member_removed()
       returns trigger language plpgsql security definer set search_path = public as $$
       begin
         delete from community_members m using site_team s, teams main
           where s.id = 1 and s.team_id = old.team_id and main.id = s.team_id
             and m.community_id = main.community_id and m.user_id = old.user_id;
         return old;
       end $$`,
    "revoke execute on function public.team_member_removed() from public, anon, authenticated",
    "drop trigger if exists team_member_removed on public.team_members",
    `create trigger team_member_removed after delete on public.team_members
       for each row execute function public.team_member_removed()`,
    "select public.ensure_site_community()",
    // People who are in only some of the team's projects today get the rest
    `insert into public.community_members (community_id, user_id, role, display_name, avatar_url)
       select distinct on (t.community_id, m.user_id) t.community_id, m.user_id, 'member', m.display_name, m.avatar_url
       from public.site_team s join public.teams main on main.id = s.team_id
         join public.teams t on t.community_id = main.community_id
         join public.team_members m on m.team_id = t.id
       on conflict (community_id, user_id) do nothing`,
    `create or replace function public.is_site_user(p_user uuid)
       returns boolean language sql stable security definer set search_path = public as $$
       select p_user is not null and (
         exists (select 1 from site_team where id = 1 and team_id is null)
         or exists (
           select 1 from site_team s join team_members m on m.team_id = s.team_id where m.user_id = p_user)
         or exists (
           select 1 from site_team s join teams main on main.id = s.team_id
             join community_members c on c.community_id = main.community_id
           where c.user_id = p_user));
     $$`,
  ],
  // v19: tasks for team members, with a due date. Not tied to a note on the model; a project is optional.
  // Everyone in the team sees every task. Whoever gave a task (and the team's lead) can change all of it;
  // the person it is for can only move its status. tasks_guard enforces this for browser requests.
  [
    `create or replace function public.site_people()
       returns table (user_id uuid, name text, avatar_url text)
       language sql stable security definer set search_path = public as $$
       select distinct on (p.user_id) p.user_id, coalesce(nullif(p.display_name, ''), 'Member'), p.avatar_url
       from (select m.user_id, m.display_name, m.avatar_url from team_members m
             union all select c.user_id, c.display_name, c.avatar_url from community_members c) p
       where public.is_site_member() and public.is_site_user(p.user_id)
       order by p.user_id, p.avatar_url nulls last, p.display_name desc;
     $$`,
    "revoke execute on function public.site_people() from public, anon",
    "grant execute on function public.site_people() to authenticated",
    // The owner of the team's main project
    `create or replace function public.is_site_lead()
       returns boolean language sql stable security definer set search_path = public as $$
       select exists (select 1 from site_team s where s.id = 1 and public.is_team_owner(s.team_id));
     $$`,
    "revoke execute on function public.is_site_lead() from public, anon",
    "grant execute on function public.is_site_lead() to authenticated",
    // View-only members see tasks and can finish their own, but do not give any
    `create or replace function public.can_give_tasks()
       returns boolean language sql stable security definer set search_path = public as $$
       select exists (select 1 from site_team s where s.id = 1 and public.can_edit_team(s.team_id));
     $$`,
    "revoke execute on function public.can_give_tasks() from public, anon",
    "grant execute on function public.can_give_tasks() to authenticated",
    `create table if not exists public.tasks (
       id uuid primary key default gen_random_uuid(),
       title text not null check (char_length(trim(title)) between 1 and 140),
       details text check (char_length(details) <= 2000),
       status text not null default 'todo' check (status in ('todo', 'doing', 'done')),
       priority text check (priority in ('low', 'high', 'critical')),
       due_date date,
       team_id uuid references public.teams(id) on delete set null,
       assignee_id uuid references auth.users(id) on delete set null,
       assignee_name text,
       created_by uuid default auth.uid() references auth.users(id) on delete set null,
       created_by_name text not null default '',
       created_at timestamptz not null default now(),
       done_at timestamptz
     )`,
    "create index if not exists tasks_assignee_idx on public.tasks(assignee_id)",
    `create or replace function public.tasks_guard()
       returns trigger language plpgsql security definer set search_path = public as $$
       begin
         -- Not for the server (service role), or when a deleted project or account clears its own link (depth 2)
         if auth.uid() is not null and pg_trigger_depth() = 1 then
           if tg_op = 'INSERT' then
             new.created_by := auth.uid();
             new.created_by_name := coalesce((select name from site_people() where user_id = auth.uid()), 'Member');
             new.created_at := now();
           else
             if new.id is distinct from old.id or new.created_by is distinct from old.created_by
                or new.created_by_name is distinct from old.created_by_name or new.created_at is distinct from old.created_at then
               raise exception 'This part of a task cannot be changed';
             end if;
             if old.created_by is distinct from auth.uid() and not public.is_site_lead()
                and (new.title, new.details, new.priority, new.due_date, new.team_id, new.assignee_id)
                    is distinct from (old.title, old.details, old.priority, old.due_date, old.team_id, old.assignee_id) then
               raise exception 'Only the person who gave this task can change it';
             end if;
           end if;
           if new.team_id is not null and (tg_op = 'INSERT' or new.team_id is distinct from old.team_id)
              and not public.is_team_member(new.team_id) then
             raise exception 'You are not in this project';
           end if;
           if new.assignee_id is null then
             new.assignee_name := null;
           elsif tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id then
             new.assignee_name := (select name from site_people() where user_id = new.assignee_id);
             if new.assignee_name is null then raise exception 'This person is not in the team'; end if;
           else
             new.assignee_name := old.assignee_name;
           end if;
         end if;
         new.done_at := case when new.status <> 'done' then null
           when tg_op = 'UPDATE' and old.status = 'done' then old.done_at else now() end;
         return new;
       end $$`,
    "revoke execute on function public.tasks_guard() from public, anon, authenticated",
    "drop trigger if exists tasks_guard on public.tasks",
    "create trigger tasks_guard before insert or update on public.tasks for each row execute function public.tasks_guard()",
    "alter table public.tasks enable row level security",
    `drop policy if exists "team reads tasks" on public.tasks`,
    `create policy "team reads tasks" on public.tasks for select using (public.is_site_member())`,
    `drop policy if exists "team gives tasks" on public.tasks`,
    `create policy "team gives tasks" on public.tasks for insert with check (public.can_give_tasks())`,
    `drop policy if exists "giver, lead or assignee updates tasks" on public.tasks`,
    `create policy "giver, lead or assignee updates tasks" on public.tasks for update
       using (public.is_site_member() and (created_by = auth.uid() or assignee_id = auth.uid() or public.is_site_lead()))
       with check (public.is_site_member())`,
    `drop policy if exists "giver or lead deletes tasks" on public.tasks`,
    `create policy "giver or lead deletes tasks" on public.tasks for delete
       using (public.is_site_member() and (created_by = auth.uid() or public.is_site_lead()))`,
    "revoke all on public.tasks from anon, authenticated",
    "grant select, insert, update, delete on public.tasks to authenticated",
    "grant all on public.tasks to service_role",
    `do $$ begin
       alter publication supabase_realtime add table public.tasks;
     exception when duplicate_object then null; end $$`,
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
    // Preview deploys share the live database: an unmerged branch must not change it
    if (process.env.VERCEL_ENV === "preview") return false;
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
