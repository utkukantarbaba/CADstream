-- FRC Takım Çalışma Alanı: Supabase şeması
-- Supabase panelinde SQL Editor'a yapıştırıp bir kez çalıştırın.
-- Var olan bir veritabanında TEKRAR çalıştırmayın: aşağıdaki işlevler, siteyi takıma kapatan
-- güncel sürümlerin (src/lib/migrate.ts v17) üzerine yazılır.

create extension if not exists pgcrypto;

-- Takımlar ------------------------------------------------------------------
create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  team_number int check (team_number between 1 and 99999),
  slug text not null unique,
  invite_code text not null unique default encode(gen_random_bytes(6), 'hex'),
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Proje logosu (herkese açık "logos" kovasındaki dosyanın adresi; kovayı sunucu kendisi açar)
alter table public.teams add column if not exists logo_url text;

create table if not exists public.team_members (
  team_id uuid not null references public.teams(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  display_name text not null,
  joined_at timestamptz not null default now(),
  primary key (team_id, user_id)
);

-- RLS içinde özyinelemeyi önlemek için security definer yardımcılar
create or replace function public.is_team_member(t uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from team_members where team_id = t and user_id = auth.uid());
$$;

create or replace function public.is_team_owner(t uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from team_members where team_id = t and user_id = auth.uid() and role = 'owner');
$$;

-- Onshape bağlantısı (üyeler okuyabilir, anahtarlar burada DEĞİL) -----------
create table if not exists public.onshape_links (
  team_id uuid primary key references public.teams(id) on delete cascade,
  document_url text not null,
  document_id text not null,
  workspace_id text not null,
  element_id text not null,
  document_name text,
  webhook_id text,
  has_pending_changes boolean not null default false,
  last_change_at timestamptz,
  last_export_at timestamptz,
  export_lock_until timestamptz,
  api_calls_used int not null default 0,
  status text not null default 'connected',
  last_error text,
  updated_at timestamptz not null default now()
);

-- Şifrelenmiş Onshape API anahtarları ve webhook sırrı: sadece sunucu (service role) erişir
create table if not exists public.onshape_credentials (
  team_id uuid primary key references public.teams(id) on delete cascade,
  access_key_enc text not null,
  secret_key_enc text not null,
  webhook_secret text not null default encode(gen_random_bytes(24), 'hex')
);

-- Model anlık görüntüleri (her glTF çekimi) ---------------------------------
create table if not exists public.snapshots (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  trigger text not null check (trigger in ('initial', 'change', 'version', 'manual')),
  label text,
  status text not null default 'pending' check (status in ('pending', 'ready', 'failed')),
  translation_id text unique,
  storage_path text,
  error text,
  created_at timestamptz not null default now(),
  ready_at timestamptz
);
alter table public.snapshots add column if not exists meta jsonb; -- teşhis: gelen paketin içeriği
alter table public.snapshots add column if not exists kinematics jsonb; -- moving joints (revolute/slider mates)
create index if not exists snapshots_team_idx on public.snapshots(team_id, created_at desc);

-- Notlar / sorular / tavsiyeler --------------------------------------------
create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null,
  kind text not null default 'note' check (kind in ('note', 'question', 'suggestion')),
  body text not null check (char_length(body) between 1 and 4000),
  position jsonb,            -- {x,y,z} modelin üzerindeki iğne, yoksa genel not
  snapshot_id uuid references public.snapshots(id) on delete set null,
  parent_id uuid references public.notes(id) on delete cascade, -- yanıtlar
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notes_team_idx on public.notes(team_id, created_at desc);

-- RLS -----------------------------------------------------------------------
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.onshape_links enable row level security;
alter table public.onshape_credentials enable row level security;
alter table public.snapshots enable row level security;
alter table public.notes enable row level security;

drop policy if exists "members read team" on public.teams;
create policy "members read team" on public.teams for select using (public.is_team_member(id));
drop policy if exists "owner updates team" on public.teams;
create policy "owner updates team" on public.teams for update using (public.is_team_owner(id));

drop policy if exists "members read members" on public.team_members;
create policy "members read members" on public.team_members for select using (public.is_team_member(team_id));
drop policy if exists "leave team" on public.team_members;
create policy "leave team" on public.team_members for delete using (user_id = auth.uid() or public.is_team_owner(team_id));

drop policy if exists "members read link" on public.onshape_links;
create policy "members read link" on public.onshape_links for select using (public.is_team_member(team_id));
-- onshape_credentials: bilerek hiç policy yok => istemciler erişemez.

-- Kullanıcının hesabına kayıtlı Onshape anahtarları (bir çift anahtar birden çok projede kullanılır).
-- Sunucu şifreler; policy yok => istemciler erişemez. (migrate.ts v16 de oluşturur.)
create table if not exists public.user_onshape_keys (
  user_id uuid primary key references auth.users(id) on delete cascade,
  access_key_enc text not null,
  secret_key_enc text not null,
  access_key_hint text,
  updated_at timestamptz not null default now()
);
alter table public.user_onshape_keys enable row level security;

drop policy if exists "members read snapshots" on public.snapshots;
create policy "members read snapshots" on public.snapshots for select using (public.is_team_member(team_id));

drop policy if exists "members read notes" on public.notes;
create policy "members read notes" on public.notes for select using (public.is_team_member(team_id));
drop policy if exists "members write notes" on public.notes;
create policy "members write notes" on public.notes for insert
  with check (public.is_team_member(team_id) and author_id = auth.uid());
drop policy if exists "author or owner updates notes" on public.notes;
create policy "author or owner updates notes" on public.notes for update
  using (public.is_team_member(team_id));
drop policy if exists "author or owner deletes notes" on public.notes;
create policy "author or owner deletes notes" on public.notes for delete
  using (author_id = auth.uid() or public.is_team_owner(team_id));

-- Tablo izinleri (yeni Supabase projelerinde otomatik verilmiyor; satırları RLS süzer)
grant usage on schema public to anon, authenticated, service_role;
grant select, update on public.teams to authenticated;
grant select, delete on public.team_members to authenticated;
grant select on public.onshape_links to authenticated;
grant select on public.snapshots to authenticated;
grant select, insert, update, delete on public.notes to authenticated;
grant all on public.teams, public.team_members, public.onshape_links,
  public.onshape_credentials, public.snapshots, public.notes to service_role;

-- Takım oluşturma / katılma (RPC) -------------------------------------------
create or replace function public.create_team(p_name text, p_team_number int, p_display_name text)
returns public.teams language plpgsql security definer set search_path = public as $$
declare
  base text;
  candidate text;
  t public.teams;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  base := coalesce(p_team_number::text || '-', '') ||
          trim(both '-' from regexp_replace(lower(p_name), '[^a-z0-9]+', '-', 'g'));
  if base = '' or base is null then base := 'takim'; end if;
  candidate := base;
  while exists (select 1 from teams where slug = candidate) loop
    candidate := base || '-' || substr(md5(gen_random_uuid()::text), 1, 4);
  end loop;
  insert into teams(name, team_number, slug, created_by)
    values (p_name, p_team_number, candidate, auth.uid()) returning * into t;
  insert into team_members(team_id, user_id, role, display_name)
    values (t.id, auth.uid(), 'owner', p_display_name);
  return t;
end $$;

create or replace function public.join_team(p_invite_code text, p_display_name text)
returns public.teams language plpgsql security definer set search_path = public as $$
declare t public.teams;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select * into t from teams where invite_code = lower(trim(p_invite_code));
  if t.id is null then raise exception 'Davet kodu bulunamadı'; end if;
  insert into team_members(team_id, user_id, role, display_name)
    values (t.id, auth.uid(), 'member', p_display_name)
    on conflict (team_id, user_id) do nothing;
  return t;
end $$;

-- Onshape çağrı sayacı (sadece sunucu çağırır)
create or replace function public.add_api_calls(p_team uuid, p_n int)
returns void language sql security definer set search_path = public as $$
  update onshape_links set api_calls_used = api_calls_used + p_n where team_id = p_team;
$$;
revoke execute on function public.add_api_calls(uuid, int) from public, anon, authenticated;
grant execute on function public.add_api_calls(uuid, int) to service_role;

-- Aynı anda tek çekim: kilidi almaya çalış (sadece sunucu)
create or replace function public.try_lock_export(p_team uuid, p_seconds int)
returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update onshape_links set export_lock_until = now() + make_interval(secs => p_seconds)
   where team_id = p_team and (export_lock_until is null or export_lock_until < now());
  get diagnostics n = row_count;
  return n > 0;
end $$;
revoke execute on function public.try_lock_export(uuid, int) from public, anon, authenticated;
grant execute on function public.try_lock_export(uuid, int) to service_role;
grant execute on function public.create_team(text, int, text) to authenticated;
grant execute on function public.join_team(text, text) to authenticated;

-- Canlı yayın (Realtime) -----------------------------------------------------
do $$ begin
  begin alter publication supabase_realtime add table public.notes; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.snapshots; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.onshape_links; exception when duplicate_object then null; end;
end $$;

-- Depolama: glTF dosyaları "models" kovasında, yol = <team_id>/<snapshot_id>.glb
insert into storage.buckets (id, name, public) values ('models', 'models', false)
  on conflict (id) do nothing;
drop policy if exists "members read models" on storage.objects;
create policy "members read models" on storage.objects for select
  using (bucket_id = 'models' and public.is_team_member(((storage.foldername(name))[1])::uuid));

-- Kullanıcı adını değiştirince tüm projelerdeki üye adını da güncelle
create or replace function public.update_my_display_name(p_name text)
returns void language sql security definer set search_path = public as $$
  update team_members set display_name = left(trim(p_name), 60) where user_id = auth.uid();
$$;
revoke execute on function public.update_my_display_name(text) from public, anon;
grant execute on function public.update_my_display_name(text) to authenticated;

-- Onshape belge geçmişinden son düzenlemeler (kim, ne zaman, ne)
alter table public.onshape_links add column if not exists recent_edits jsonb;

-- Birden fazla assembly: dokümandaki assembly listesi ve her görüntünün assembly'si
alter table public.onshape_links add column if not exists assemblies jsonb;
alter table public.snapshots add column if not exists element_id text;

-- Üyelerin projeye en son ne zaman baktığı
alter table public.team_members add column if not exists last_seen_at timestamptz;
create or replace function public.touch_team_presence(p_team uuid)
returns void language sql security definer set search_path = public as $$
  update team_members set last_seen_at = now() where team_id = p_team and user_id = auth.uid();
$$;
revoke execute on function public.touch_team_presence(uuid) from public, anon;
grant execute on function public.touch_team_presence(uuid) to authenticated;
