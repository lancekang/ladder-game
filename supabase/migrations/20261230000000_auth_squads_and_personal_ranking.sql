-- ============================================================================
-- DFLUID ARCADE: @dfluid.kr Auth, Squad-Scoped RBAC & Official Personal Ranking
-- ============================================================================
-- Run this file in the Supabase Dashboard -> SQL Editor.
--
-- After running this migration:
-- 1. Bootstrap your Master account (replace with your @dfluid.kr ID):
--      insert into public.app_masters (email)
--      values ('your_id@dfluid.kr')
--      on conflict do nothing;
--
-- 2. In Supabase Dashboard -> Authentication -> Auth Hooks:
--    Add a "Before User Created" Postgres hook pointing to:
--      public.hook_restrict_dfluid_domain
--
-- 3. In Supabase Dashboard -> Authentication -> SMTP Settings:
--    Connect Mailplug SMTP (smtp.mailplug.co.kr, SSL 465 or TLS 587)
--    and update Authentication -> Email Templates -> Magic Link & Confirm signup
--    to include {{ .Token }} (6-digit OTP code).
-- ============================================================================

create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 1. Auth Hook: Restrict sign-ups strictly to @dfluid.kr
-- ----------------------------------------------------------------------------

create or replace function public.hook_restrict_dfluid_domain(event jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(coalesce(event -> 'user' ->> 'email', '')));
begin
  if v_email ~ '^[a-z0-9._-]+@dfluid\.kr$' then
    return '{}'::jsonb;
  end if;

  return jsonb_build_object(
    'error',
    jsonb_build_object(
      'http_code', 400,
      'message', 'dfluid.kr 사내 메일 계정만 로그인할 수 있어요.'
    )
  );
end;
$$;

revoke all on function public.hook_restrict_dfluid_domain(jsonb) from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    execute 'grant execute on function public.hook_restrict_dfluid_domain(jsonb) to supabase_auth_admin';
  end if;
end;
$$;

-- ----------------------------------------------------------------------------
-- 2. Tables: Masters, Squads, Squad Members, Squad Leaders, Profiles, Scores
-- ----------------------------------------------------------------------------

-- Managed exclusively via Supabase SQL Editor; no client role has access.
create table if not exists public.app_masters (
  email text primary key check (email ~ '^[a-z0-9._-]+@dfluid\.kr$'),
  created_at timestamptz not null default now()
);

alter table public.app_masters enable row level security;
revoke all on table public.app_masters from public, anon, authenticated;

create table if not exists public.squads (
  id uuid primary key default gen_random_uuid(),
  slug text unique check (slug is null or slug ~ '^[a-z0-9-]+$'),
  name text not null unique check (char_length(trim(name)) between 1 and 24),
  description text not null default '' check (char_length(description) <= 60),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists squads_sort_order_idx on public.squads (sort_order, created_at);

create table if not exists public.squad_members (
  id uuid primary key default gen_random_uuid(),
  squad_id uuid not null references public.squads (id) on delete cascade,
  name text not null unique check (char_length(trim(name)) between 1 and 20),
  email text unique check (email is null or email ~ '^[a-z0-9._-]+@dfluid\.kr$'),
  role_title text not null default '' check (char_length(role_title) <= 24),
  is_lead boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists squad_members_squad_sort_idx
  on public.squad_members (squad_id, sort_order, created_at);

create table if not exists public.squad_leaders (
  squad_id uuid not null references public.squads (id) on delete cascade,
  email text not null check (email ~ '^[a-z0-9._-]+@dfluid\.kr$'),
  granted_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (squad_id, email)
);

create index if not exists squad_leaders_email_idx on public.squad_leaders (email);

create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique check (email ~ '^[a-z0-9._-]+@dfluid\.kr$'),
  display_name text not null check (char_length(trim(display_name)) between 1 and 20),
  member_id uuid unique references public.squad_members (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists profiles_member_id_idx on public.profiles (member_id);

create table if not exists public.personal_score_runs (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  squad_id uuid references public.squads (id) on delete set null,
  game text not null check (game in ('target', 'timing', 'dice')),
  score integer not null,
  meta jsonb not null default '{}'::jsonb,
  client_id uuid not null,
  played_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (user_id, client_id)
);

create index if not exists personal_score_runs_game_played_idx
  on public.personal_score_runs (game, played_at desc);
create index if not exists personal_score_runs_user_game_played_idx
  on public.personal_score_runs (user_id, game, played_at desc);
create index if not exists personal_score_runs_user_game_created_idx
  on public.personal_score_runs (user_id, game, created_at desc);
create index if not exists personal_score_runs_squad_idx
  on public.personal_score_runs (squad_id);

-- ----------------------------------------------------------------------------
-- 3. Private Authorization Helpers (Non-exposed schema, SECURITY DEFINER)
-- ----------------------------------------------------------------------------

create or replace function private.is_authenticated_dfluid()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.user_id = (select auth.uid())
      and p.email ~ '^[a-z0-9._-]+@dfluid\.kr$'
  );
$$;

create or replace function private.is_master()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    join public.app_masters m on m.email = p.email
    where p.user_id = (select auth.uid())
  );
$$;

create or replace function private.can_manage_squad(p_squad_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select private.is_master()) or exists (
    select 1
    from public.profiles p
    join public.squad_leaders sl on sl.email = p.email
    where p.user_id = (select auth.uid())
      and sl.squad_id = p_squad_id
  );
$$;

revoke all on function private.is_authenticated_dfluid() from public, anon, authenticated;
revoke all on function private.is_master() from public, anon, authenticated;
revoke all on function private.can_manage_squad(uuid) from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 4. Triggers: Profile auto-creation, Email linking & Master-only Guardrails
-- ----------------------------------------------------------------------------

create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(coalesce(new.email, '')));
  v_member_id uuid;
  v_member_name text;
  v_display text;
begin
  if v_email !~ '^[a-z0-9._-]+@dfluid\.kr$' then
    return new;
  end if;

  select sm.id, sm.name
    into v_member_id, v_member_name
    from public.squad_members sm
   where sm.email = v_email
   limit 1;

  v_display := coalesce(v_member_name, left(split_part(v_email, '@', 1), 20));
  if char_length(trim(v_display)) = 0 then
    v_display := '구성원';
  end if;

  insert into public.profiles (user_id, email, display_name, member_id)
  values (new.id, v_email, v_display, v_member_id)
  on conflict (user_id) do update
    set email = excluded.email,
        member_id = coalesce(excluded.member_id, public.profiles.member_id),
        display_name = coalesce(v_member_name, public.profiles.display_name),
        updated_at = now();

  return new;
end;
$$;

revoke all on function private.handle_new_auth_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert or update of email on auth.users
  for each row execute function private.handle_new_auth_user();

-- Backfill profiles for any @dfluid.kr accounts already present in auth.users.
insert into public.profiles (user_id, email, display_name, member_id)
select
  u.id,
  lower(trim(u.email)),
  coalesce(sm.name, left(split_part(lower(trim(u.email)), '@', 1), 20)),
  sm.id
from auth.users u
left join public.squad_members sm on sm.email = lower(trim(u.email))
where lower(trim(coalesce(u.email, ''))) ~ '^[a-z0-9._-]+@dfluid\.kr$'
on conflict (user_id) do nothing;

-- Guardrail on squads: non-master squad leaders can only edit description.
create or replace function private.guard_squad_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.name := trim(coalesce(new.name, ''));
  new.description := trim(coalesce(new.description, ''));
  new.updated_at := now();

  if tg_op = 'UPDATE' and (select auth.uid()) is not null and not (select private.is_master()) then
    if new.name is distinct from old.name
       or new.slug is distinct from old.slug
       or new.sort_order is distinct from old.sort_order then
      raise exception '스쿼드 이름 및 순서 변경은 마스터만 할 수 있어요.' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function private.guard_squad_update() from public, anon, authenticated;

drop trigger if exists trg_guard_squad_update on public.squads;
create trigger trg_guard_squad_update
  before insert or update on public.squads
  for each row execute function private.guard_squad_update();

-- Guardrail on squad_members: normalize email & block cross-squad moves for non-masters.
create or replace function private.guard_squad_member_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.name := trim(coalesce(new.name, ''));
  new.role_title := trim(coalesce(new.role_title, ''));
  new.email := nullif(lower(trim(coalesce(new.email, ''))), '');
  new.updated_at := now();

  if tg_op = 'UPDATE' and old.squad_id is distinct from new.squad_id then
    if (select auth.uid()) is not null and not (select private.is_master()) then
      raise exception '소속 스쿼드 이동은 마스터만 할 수 있어요.' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function private.guard_squad_member_write() from public, anon, authenticated;

drop trigger if exists trg_guard_squad_member_write on public.squad_members;
create trigger trg_guard_squad_member_write
  before insert or update on public.squad_members
  for each row execute function private.guard_squad_member_write();

-- Auto-link / sync profiles whenever squad_members email or name changes.
create or replace function private.sync_profile_from_squad_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.email is distinct from new.email and old.email is not null then
    update public.profiles
       set member_id = null,
           updated_at = now()
     where member_id = new.id;
  end if;

  if new.email is not null then
    update public.profiles
       set member_id = new.id,
           display_name = new.name,
           updated_at = now()
     where email = new.email;
  elsif tg_op = 'UPDATE' and old.name is distinct from new.name then
    update public.profiles
       set display_name = new.name,
           updated_at = now()
     where member_id = new.id;
  end if;

  return new;
end;
$$;

revoke all on function private.sync_profile_from_squad_member() from public, anon, authenticated;

drop trigger if exists trg_sync_profile_from_squad_member on public.squad_members;
create trigger trg_sync_profile_from_squad_member
  after insert or update of email, name on public.squad_members
  for each row execute function private.sync_profile_from_squad_member();

-- ----------------------------------------------------------------------------
-- 5. Row Level Security & Least-Privilege Grants
-- ----------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.squads enable row level security;
alter table public.squad_members enable row level security;
alter table public.squad_leaders enable row level security;
alter table public.personal_score_runs enable row level security;

revoke all on table
  public.profiles,
  public.squads,
  public.squad_members,
  public.squad_leaders,
  public.personal_score_runs
from public, anon, authenticated;

grant select on table public.profiles to authenticated;
grant select, insert, update, delete on table public.squads to authenticated;
grant select, insert, update, delete on table public.squad_members to authenticated;
grant select, insert, update, delete on table public.squad_leaders to authenticated;
grant select on table public.personal_score_runs to authenticated;

-- Profiles: readable by signed-in @dfluid.kr coworkers.
drop policy if exists profiles_select_dfluid on public.profiles;
create policy profiles_select_dfluid
  on public.profiles for select
  to authenticated
  using ((select private.is_authenticated_dfluid()));

-- Squads: readable by @dfluid.kr; create/delete master only; update by master or assigned squad leader.
drop policy if exists squads_select_dfluid on public.squads;
create policy squads_select_dfluid
  on public.squads for select
  to authenticated
  using ((select private.is_authenticated_dfluid()));

drop policy if exists squads_insert_master on public.squads;
create policy squads_insert_master
  on public.squads for insert
  to authenticated
  with check ((select private.is_master()));

drop policy if exists squads_update_scoped on public.squads;
create policy squads_update_scoped
  on public.squads for update
  to authenticated
  using ((select private.can_manage_squad(id)))
  with check ((select private.can_manage_squad(id)));

drop policy if exists squads_delete_master on public.squads;
create policy squads_delete_master
  on public.squads for delete
  to authenticated
  using ((select private.is_master()));

-- Squad Members: readable by @dfluid.kr; write scoped to assigned squad leader or master.
drop policy if exists squad_members_select_dfluid on public.squad_members;
create policy squad_members_select_dfluid
  on public.squad_members for select
  to authenticated
  using ((select private.is_authenticated_dfluid()));

drop policy if exists squad_members_insert_scoped on public.squad_members;
create policy squad_members_insert_scoped
  on public.squad_members for insert
  to authenticated
  with check ((select private.can_manage_squad(squad_id)));

drop policy if exists squad_members_update_scoped on public.squad_members;
create policy squad_members_update_scoped
  on public.squad_members for update
  to authenticated
  using ((select private.can_manage_squad(squad_id)))
  with check ((select private.can_manage_squad(squad_id)));

drop policy if exists squad_members_delete_scoped on public.squad_members;
create policy squad_members_delete_scoped
  on public.squad_members for delete
  to authenticated
  using ((select private.can_manage_squad(squad_id)));

-- Squad Leaders: readable by @dfluid.kr; mutations strictly master-only.
drop policy if exists squad_leaders_select_dfluid on public.squad_leaders;
create policy squad_leaders_select_dfluid
  on public.squad_leaders for select
  to authenticated
  using ((select private.is_authenticated_dfluid()));

drop policy if exists squad_leaders_insert_master on public.squad_leaders;
create policy squad_leaders_insert_master
  on public.squad_leaders for insert
  to authenticated
  with check ((select private.is_master()));

drop policy if exists squad_leaders_update_master on public.squad_leaders;
create policy squad_leaders_update_master
  on public.squad_leaders for update
  to authenticated
  using ((select private.is_master()))
  with check ((select private.is_master()));

drop policy if exists squad_leaders_delete_master on public.squad_leaders;
create policy squad_leaders_delete_master
  on public.squad_leaders for delete
  to authenticated
  using ((select private.is_master()));

-- Personal Score Runs: readable by @dfluid.kr; writes go exclusively through submit_personal_score RPC.
drop policy if exists personal_score_runs_select_dfluid on public.personal_score_runs;
create policy personal_score_runs_select_dfluid
  on public.personal_score_runs for select
  to authenticated
  using ((select private.is_authenticated_dfluid()));

-- ----------------------------------------------------------------------------
-- 6. Initial Default Squad Seed (Idempotent; only inserts if squads is empty)
-- ----------------------------------------------------------------------------

do $$
declare
  v_flow uuid;
  v_core uuid;
  v_sync uuid;
begin
  if not exists (select 1 from public.squads) then
    insert into public.squads (slug, name, description, sort_order)
    values ('flow', '플로우 스쿼드', '', 1)
    returning id into v_flow;

    insert into public.squads (slug, name, description, sort_order)
    values ('core', '코어 스쿼드', '', 2)
    returning id into v_core;

    insert into public.squads (slug, name, description, sort_order)
    values ('sync', '싱크 스쿼드', '', 3)
    returning id into v_sync;

    insert into public.squad_members (squad_id, name, role_title, is_lead, sort_order) values
      (v_flow, '강영준', '프론트엔드개발', true, 1),
      (v_flow, '이나린', '프론트엔드개발', false, 2),
      (v_flow, '이선우', '프론트엔드개발', false, 3),
      (v_flow, '최승철', '프론트엔드개발', false, 4),
      (v_flow, '현세인', '프론트엔드개발', false, 5),
      (v_core, '진창언', '프론트엔드개발', true, 1),
      (v_core, '강교진', '프론트엔드개발', false, 2),
      (v_core, '김민송', '프론트엔드개발', false, 3),
      (v_core, '이도형', '프론트엔드개발', false, 4),
      (v_core, '이채영', '프론트엔드개발', false, 5),
      (v_sync, '이자용', '프론트엔드개발', true, 1),
      (v_sync, '김하영', '프론트엔드개발', false, 2),
      (v_sync, '이설희', '프론트엔드개발', false, 3),
      (v_sync, '이준모', '프론트엔드개발', false, 4),
      (v_sync, '이희정', '프론트엔드개발', false, 5);
  end if;
end;
$$;

-- ----------------------------------------------------------------------------
-- 7. RPCs: Auth Context, Master Leader Management & Profile Name Update
-- ----------------------------------------------------------------------------

create or replace function public.get_my_auth_context()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_auth_email text;
  v_profile public.profiles%rowtype;
  v_squad_id uuid;
  v_squad_name text;
  v_is_master boolean;
  v_leader_squads uuid[];
begin
  if v_uid is null then
    return null;
  end if;

  select * into v_profile from public.profiles where user_id = v_uid;

  -- Self-heal if auth.users row was created before the trigger existed.
  if not found then
    select lower(trim(u.email)) into v_auth_email from auth.users u where u.id = v_uid;
    if v_auth_email is null or v_auth_email !~ '^[a-z0-9._-]+@dfluid\.kr$' then
      raise exception 'dfluid.kr 사내 메일 계정만 이용할 수 있어요.' using errcode = '42501';
    end if;

    insert into public.profiles (user_id, email, display_name, member_id)
    select
      v_uid,
      v_auth_email,
      coalesce(sm.name, left(split_part(v_auth_email, '@', 1), 20)),
      sm.id
    from (select 1) dummy
    left join public.squad_members sm on sm.email = v_auth_email
    on conflict (user_id) do update set updated_at = now()
    returning * into v_profile;
  end if;

  -- Re-attempt email link if member_id is still empty and a leader later added the email.
  if v_profile.member_id is null then
    update public.profiles p
       set member_id = sm.id,
           display_name = sm.name,
           updated_at = now()
      from public.squad_members sm
     where p.user_id = v_uid
       and sm.email = v_profile.email
    returning p.* into v_profile;
  end if;

  if v_profile.member_id is not null then
    select sm.squad_id, s.name
      into v_squad_id, v_squad_name
      from public.squad_members sm
      join public.squads s on s.id = sm.squad_id
     where sm.id = v_profile.member_id;
  end if;

  v_is_master := exists (select 1 from public.app_masters m where m.email = v_profile.email);

  select coalesce(array_agg(sl.squad_id), '{}'::uuid[])
    into v_leader_squads
    from public.squad_leaders sl
   where sl.email = v_profile.email;

  return jsonb_build_object(
    'user_id', v_profile.user_id,
    'email', v_profile.email,
    'display_name', v_profile.display_name,
    'member_id', v_profile.member_id,
    'squad_id', v_squad_id,
    'squad_name', v_squad_name,
    'is_master', v_is_master,
    'leader_squad_ids', to_jsonb(v_leader_squads)
  );
end;
$$;

create or replace function public.update_my_display_name(p_name text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_name text := trim(coalesce(p_name, ''));
  v_member_id uuid;
begin
  if not (select private.is_authenticated_dfluid()) then
    raise exception '로그인이 필요해요.' using errcode = '42501';
  end if;
  if char_length(v_name) not between 1 and 20 then
    raise exception '표시 이름은 1~20자로 입력해 주세요.' using errcode = '22023';
  end if;

  select member_id into v_member_id from public.profiles where user_id = v_uid;
  if v_member_id is not null then
    raise exception '스쿼드 멤버와 연결된 이름은 담당 리더 또는 마스터가 스쿼드 관리에서 변경할 수 있어요.' using errcode = '42501';
  end if;

  update public.profiles
     set display_name = v_name,
         updated_at = now()
   where user_id = v_uid;

  return v_name;
end;
$$;

create or replace function public.master_set_squad_leader(
  p_squad_id uuid,
  p_email text,
  p_grant boolean
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
begin
  if not (select private.is_master()) then
    raise exception '마스터만 스쿼드 리더 권한을 변경할 수 있어요.' using errcode = '42501';
  end if;

  if v_email !~ '^[a-z0-9._-]+@dfluid\.kr$' then
    raise exception '올바른 @dfluid.kr 이메일 주소를 입력해 주세요.' using errcode = '22023';
  end if;

  if not exists (select 1 from public.squads where id = p_squad_id) then
    raise exception '스쿼드를 찾을 수 없어요.' using errcode = 'P0002';
  end if;

  if p_grant then
    insert into public.squad_leaders (squad_id, email, granted_by)
    values (p_squad_id, v_email, (select auth.uid()))
    on conflict (squad_id, email) do nothing;
  else
    delete from public.squad_leaders
     where squad_id = p_squad_id
       and email = v_email;
  end if;

  return jsonb_build_object(
    'squad_id', p_squad_id,
    'email', v_email,
    'granted', p_grant
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- 8. RPCs: Official Personal Score Submission & Grand Prix / Squad Ranking
-- ----------------------------------------------------------------------------

create or replace function private.gp_for_rank(p_rank integer, p_half boolean default false)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case
    when p_rank is null or p_rank <= 0 then 0
    when p_half then round((case p_rank
      when 1 then 100
      when 2 then 88
      when 3 then 78
      when 4 then 70
      when 5 then 63
      when 6 then 57
      when 7 then 52
      when 8 then 47
      when 9 then 43
      when 10 then 39
      when 11 then 35
      when 12 then 33
      when 13 then 31
      when 14 then 29
      when 15 then 27
      else 25
    end)::numeric * 0.5)::int
    else case p_rank
      when 1 then 100
      when 2 then 88
      when 3 then 78
      when 4 then 70
      when 5 then 63
      when 6 then 57
      when 7 then 52
      when 8 then 47
      when 9 then 43
      when 10 then 39
      when 11 then 35
      when 12 then 33
      when 13 then 31
      when 14 then 29
      when 15 then 27
      else 25
    end
  end;
$$;

revoke all on function private.gp_for_rank(integer, boolean) from public, anon, authenticated;

create or replace function public.submit_personal_score(
  p_game text,
  p_score integer,
  p_meta jsonb default '{}'::jsonb,
  p_client_id uuid default null,
  p_played_at timestamptz default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_client_id uuid := coalesce(p_client_id, gen_random_uuid());
  v_meta jsonb := '{}'::jsonb;
  v_roll jsonb;
  v_d1 int;
  v_d2 int;
  v_diff int;
  v_target_ms int;
  v_expected int;
  v_limit int;
  v_squad_id uuid;
  v_played timestamptz;
  v_existing_id bigint;
  v_prev_best int;
  v_id bigint;
  v_final_score int := p_score;
begin
  if not (select private.is_authenticated_dfluid()) then
    raise exception '로그인 후 공식 랭킹에 기록할 수 있어요.' using errcode = '42501';
  end if;

  if p_score is null then
    raise exception '점수 정보가 비어 있어요.' using errcode = '22023';
  end if;

  if p_game = 'target' then
    v_limit := 4;
    if p_score not between 0 and 60000 then
      raise exception '표적 터치 점수 범위를 벗어났어요.' using errcode = '22023';
    end if;
    if jsonb_typeof(p_meta -> 'combo') = 'number'
       and (p_meta ->> 'combo')::numeric between 0 and 999 then
      v_meta := jsonb_build_object('combo', round((p_meta ->> 'combo')::numeric)::int);
    end if;
  elsif p_game = 'timing' then
    v_limit := 18;
    if p_score not between 0 and 1000 then
      raise exception '정밀 타이밍 점수 범위를 벗어났어요.' using errcode = '22023';
    end if;
    if jsonb_typeof(p_meta -> 'diffMs') <> 'number'
       or (p_meta ->> 'diffMs')::numeric not between 0 and 120000 then
      raise exception '타이밍 오차 정보가 올바르지 않아요.' using errcode = '22023';
    end if;
    v_diff := round((p_meta ->> 'diffMs')::numeric)::int;
    v_expected := case
      when v_diff <= 15 then 1000
      else greatest(0, round(1000 - v_diff * 0.5)::int)
    end;
    if abs(p_score - v_expected) > 1 then
      raise exception '타이밍 점수와 오차가 일치하지 않아요.' using errcode = '22023';
    end if;
    v_final_score := v_expected;
    v_meta := jsonb_build_object('diffMs', v_diff);
    if jsonb_typeof(p_meta -> 'targetMs') = 'number'
       and (p_meta ->> 'targetMs')::numeric between 1000 and 60000 then
      v_target_ms := round((p_meta ->> 'targetMs')::numeric)::int;
      v_meta := v_meta || jsonb_build_object('targetMs', v_target_ms);
    end if;
    if jsonb_typeof(p_meta -> 'hard') = 'boolean' then
      v_meta := v_meta || jsonb_build_object('hard', (p_meta ->> 'hard')::boolean);
    end if;
  elsif p_game = 'dice' then
    v_limit := 25;
    v_roll := p_meta -> 'roll';
    if coalesce(jsonb_typeof(v_roll), '') <> 'array' then
      raise exception '주사위 눈 정보가 필요해요.' using errcode = '22023';
    end if;
    if jsonb_array_length(v_roll) <> 2
       or coalesce(jsonb_typeof(v_roll -> 0), '') <> 'number'
       or coalesce(jsonb_typeof(v_roll -> 1), '') <> 'number' then
      raise exception '주사위 눈 2개 정보가 올바르지 않아요.' using errcode = '22023';
    end if;
    if (v_roll ->> 0)::numeric not in (1, 2, 3, 4, 5, 6)
       or (v_roll ->> 1)::numeric not in (1, 2, 3, 4, 5, 6) then
      raise exception '주사위 눈은 1~6 사이여야 해요.' using errcode = '22023';
    end if;
    v_d1 := (v_roll ->> 0)::int;
    v_d2 := (v_roll ->> 1)::int;
    if v_d1 + v_d2 <> p_score then
      raise exception '주사위 눈의 합계가 점수와 일치하지 않아요.' using errcode = '22023';
    end if;
    v_meta := jsonb_build_object(
      'roll', jsonb_build_array(v_d1, v_d2),
      'double', (v_d1 = v_d2)
    );
  else
    raise exception '알 수 없는 게임이에요.' using errcode = '22023';
  end if;

  -- Serialize per user for exact idempotency and flood guard checks.
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 1));

  select r.id into v_existing_id
    from public.personal_score_runs r
   where r.user_id = v_uid
     and r.client_id = v_client_id;

  if found then
    return jsonb_build_object('id', v_existing_id, 'duplicate', true);
  end if;

  if (
    select count(*)
      from public.personal_score_runs r
     where r.user_id = v_uid
       and r.game = p_game
       and r.created_at > now() - interval '1 minute'
  ) >= v_limit then
    raise exception '기록이 너무 빠르게 제출되고 있어요. 잠시 후 다시 시도해 주세요.' using errcode = 'P0001';
  end if;

  select sm.squad_id into v_squad_id
    from public.profiles p
    join public.squad_members sm on sm.id = p.member_id
   where p.user_id = v_uid;

  select max(r.score) into v_prev_best
    from public.personal_score_runs r
   where r.user_id = v_uid
     and r.game = p_game;

  v_played := case
    when p_played_at is null
         or p_played_at > now() + interval '5 minutes'
         or p_played_at < now() - interval '30 days'
      then now()
    else least(p_played_at, now())
  end;

  insert into public.personal_score_runs (user_id, squad_id, game, score, meta, client_id, played_at)
  values (v_uid, v_squad_id, p_game, v_final_score, v_meta, v_client_id, v_played)
  returning id into v_id;

  return jsonb_build_object(
    'id', v_id,
    'duplicate', false,
    'score', v_final_score,
    'is_new_best', (v_prev_best is null or v_final_score > v_prev_best)
  );
end;
$$;

create or replace function public.master_delete_score_run(p_run_id bigint)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not (select private.is_master()) then
    raise exception '마스터 권한이 필요해요.' using errcode = '42501';
  end if;

  delete from public.personal_score_runs where id = p_run_id;
  return found;
end;
$$;

-- Single-roundtrip ranking snapshot:
-- Returns per-game aggregates, 250-GP overall rankings, Top-K + unity bonus squad standings,
-- and the caller's recent 15 official runs.
create or replace function public.get_ranking_snapshot(
  p_from timestamptz default null,
  p_to timestamptz default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_result jsonb;
begin
  if not (select private.is_authenticated_dfluid()) then
    raise exception '로그인 후 공식 랭킹을 볼 수 있어요.' using errcode = '42501';
  end if;

  with filtered_runs as (
    select r.*
    from public.personal_score_runs r
    where (p_from is null or r.played_at >= p_from)
      and (p_to is null or r.played_at < p_to)
  ),
  per_user_game as (
    select
      r.user_id,
      r.game,
      count(*)::int as plays,
      sum(r.score)::bigint as total,
      max(r.score)::int as best,
      (array_agg(r.score order by r.played_at desc, r.id desc))[1]::int as latest,
      coalesce(max((r.meta ->> 'combo')::int), 0)::int as best_combo,
      min((r.meta ->> 'diffMs')::int) as best_diff_ms,
      bool_or(coalesce((r.meta ->> 'hard')::boolean, false)) as has_hard,
      bool_or(coalesce((r.meta ->> 'hard')::boolean, false))
        filter (where r.score = (select max(r2.score) from filtered_runs r2 where r2.user_id = r.user_id and r2.game = r.game))
        as best_on_hard,
      count(*) filter (where coalesce((r.meta ->> 'double')::boolean, false))::int as double_count,
      (array_agg(r.meta -> 'roll' order by r.played_at desc, r.id desc) filter (where r.meta ? 'roll'))[1] as latest_roll,
      (array_agg(r.meta -> 'roll' order by r.score desc, r.played_at asc) filter (where r.meta ? 'roll'))[1] as best_roll
    from filtered_runs r
    group by r.user_id, r.game
  ),
  ranked_target as (
    select
      g.*,
      rank() over (order by g.best desc, g.best_combo desc)::int as rk,
      private.gp_for_rank(rank() over (order by g.best desc, g.best_combo desc)::int, false) as gp
    from per_user_game g
    where g.game = 'target'
  ),
  ranked_timing as (
    select
      g.*,
      rank() over (order by g.best desc, g.best_diff_ms asc nulls last)::int as rk,
      private.gp_for_rank(rank() over (order by g.best desc, g.best_diff_ms asc nulls last)::int, false) as gp
    from per_user_game g
    where g.game = 'timing'
  ),
  ranked_dice as (
    select
      g.*,
      rank() over (order by g.best desc, g.double_count desc)::int as rk,
      private.gp_for_rank(rank() over (order by g.best desc, g.double_count desc)::int, true) as gp
    from per_user_game g
    where g.game = 'dice'
  ),
  active_users as (
    select distinct user_id from per_user_game
  ),
  overall_raw as (
    select
      p.user_id,
      coalesce(sm.name, p.display_name) as player_name,
      sm.id as member_id,
      s.id as squad_id,
      s.name as squad_name,
      coalesce(t.gp, 0) as target_gp,
      t.rk as target_rank,
      t.best as target_best,
      coalesce(t.total, 0) as target_total,
      coalesce(t.plays, 0) as target_plays,
      coalesce(t.best_combo, 0) as target_best_combo,
      t.latest as target_latest,
      coalesce(m.gp, 0) as timing_gp,
      m.rk as timing_rank,
      m.best as timing_best,
      coalesce(m.total, 0) as timing_total,
      coalesce(m.plays, 0) as timing_plays,
      m.best_diff_ms as timing_best_diff_ms,
      coalesce(m.best_on_hard, false) as timing_best_hard,
      m.latest as timing_latest,
      coalesce(d.gp, 0) as dice_gp,
      d.rk as dice_rank,
      d.best as dice_best,
      coalesce(d.total, 0) as dice_total,
      coalesce(d.plays, 0) as dice_plays,
      coalesce(d.double_count, 0) as dice_double_count,
      d.best_roll as dice_best_roll,
      d.latest_roll as dice_latest_roll,
      d.latest as dice_latest,
      (coalesce(t.gp, 0) + coalesce(m.gp, 0) + coalesce(d.gp, 0))::int as total_gp,
      (coalesce(t.gp, 0) + coalesce(m.gp, 0))::int as skill_gp,
      ((coalesce(t.plays, 0) > 0)::int + (coalesce(m.plays, 0) > 0)::int + (coalesce(d.plays, 0) > 0)::int) as games_played,
      (coalesce(t.plays, 0) + coalesce(m.plays, 0) + coalesce(d.plays, 0))::int as total_plays
    from active_users au
    join public.profiles p on p.user_id = au.user_id
    left join public.squad_members sm on sm.id = p.member_id
    left join public.squads s on s.id = sm.squad_id
    left join ranked_target t on t.user_id = p.user_id
    left join ranked_timing m on m.user_id = p.user_id
    left join ranked_dice d on d.user_id = p.user_id
  ),
  overall_ranked as (
    select
      o.*,
      rank() over (
        order by o.total_gp desc, o.games_played desc, o.skill_gp desc, o.total_plays desc
      )::int as overall_rank
    from overall_raw o
  ),
  squad_roster_counts as (
    select
      s.id as squad_id,
      s.name as squad_name,
      s.sort_order,
      count(sm.id)::int as member_count
    from public.squads s
    left join public.squad_members sm on sm.squad_id = s.id
    group by s.id, s.name, s.sort_order
  ),
  k_param as (
    select coalesce(
      least(4, greatest(2, min(member_count) filter (where member_count >= 2))),
      greatest(1, coalesce(min(member_count) filter (where member_count >= 1), 1))
    )::int as top_k
    from squad_roster_counts
  ),
  squad_member_scores as (
    select
      sm.squad_id,
      sm.id as member_id,
      sm.name as member_name,
      coalesce(o.total_gp, 0)::int as total_gp,
      coalesce(o.target_gp, 0)::int as target_gp,
      coalesce(o.timing_gp, 0)::int as timing_gp,
      coalesce(o.dice_gp, 0)::int as dice_gp,
      coalesce(o.total_plays, 0)::int as total_plays,
      row_number() over (
        partition by sm.squad_id
        order by coalesce(o.total_gp, 0) desc, coalesce(o.skill_gp, 0) desc, coalesce(o.total_plays, 0) desc, sm.name asc
      )::int as rn
    from public.squad_members sm
    left join overall_ranked o on o.member_id = sm.id
  ),
  squad_agg as (
    select
      sc.squad_id,
      sc.squad_name,
      sc.sort_order,
      sc.member_count,
      kp.top_k,
      coalesce(count(sms.member_id) filter (where sms.total_plays > 0), 0)::int as active_members,
      coalesce(sum(sms.total_plays), 0)::int as total_plays,
      round(
        coalesce(sum(sms.total_gp) filter (where sms.rn <= kp.top_k), 0)::numeric
        / greatest(1, least(kp.top_k, greatest(sc.member_count, 1))),
        1
      ) as ace_avg_gp,
      round(
        case when sc.member_count > 0
          then (coalesce(count(sms.member_id) filter (where sms.total_plays > 0), 0)::numeric / sc.member_count) * 20
          else 0
        end,
        1
      ) as unity_bonus,
      round(coalesce(avg(sms.target_gp) filter (where sms.rn <= kp.top_k), 0), 1) as target_avg_gp,
      round(coalesce(avg(sms.timing_gp) filter (where sms.rn <= kp.top_k), 0), 1) as timing_avg_gp,
      round(coalesce(avg(sms.dice_gp) filter (where sms.rn <= kp.top_k), 0), 1) as dice_avg_gp,
      (array_agg(sms.member_name order by sms.rn asc) filter (where sms.total_plays > 0))[1] as mvp_name,
      (array_agg(sms.total_gp order by sms.rn asc) filter (where sms.total_plays > 0))[1] as mvp_gp
    from squad_roster_counts sc
    cross join k_param kp
    left join squad_member_scores sms on sms.squad_id = sc.squad_id
    group by sc.squad_id, sc.squad_name, sc.sort_order, sc.member_count, kp.top_k
  ),
  squad_ranked as (
    select
      sa.*,
      round(sa.ace_avg_gp + sa.unity_bonus, 1) as squad_score,
      rank() over (
        order by
          round(sa.ace_avg_gp + sa.unity_bonus, 1) desc,
          (case when sa.member_count > 0 then sa.active_members::numeric / sa.member_count else 0 end) desc,
          coalesce(sa.mvp_gp, 0) desc,
          sa.total_plays desc
      )::int as squad_rank
    from squad_agg sa
  ),
  my_recent_runs as (
    select
      r.id,
      r.game,
      r.score,
      r.meta,
      r.played_at
    from public.personal_score_runs r
    where r.user_id = v_uid
    order by r.played_at desc, r.id desc
    limit 15
  )
  select jsonb_build_object(
    'top_k', (select top_k from k_param),
    'players', coalesce(
      (select jsonb_agg(to_jsonb(o) order by o.overall_rank asc, o.player_name asc) from overall_ranked o),
      '[]'::jsonb
    ),
    'squads', coalesce(
      (select jsonb_agg(to_jsonb(sr) order by sr.squad_rank asc, sr.sort_order asc) from squad_ranked sr),
      '[]'::jsonb
    ),
    'my_recent', coalesce(
      (select jsonb_agg(to_jsonb(mr)) from my_recent_runs mr),
      '[]'::jsonb
    )
  ) into v_result;

  return v_result;
end;
$$;

-- ----------------------------------------------------------------------------
-- 9. Function Execute Permissions
-- ----------------------------------------------------------------------------

revoke all on function public.get_my_auth_context() from public, anon;
revoke all on function public.update_my_display_name(text) from public, anon;
revoke all on function public.master_set_squad_leader(uuid, text, boolean) from public, anon;
revoke all on function public.submit_personal_score(text, integer, jsonb, uuid, timestamptz) from public, anon;
revoke all on function public.master_delete_score_run(bigint) from public, anon;
revoke all on function public.get_ranking_snapshot(timestamptz, timestamptz) from public, anon;

grant execute on function public.get_my_auth_context() to authenticated;
grant execute on function public.update_my_display_name(text) to authenticated;
grant execute on function public.master_set_squad_leader(uuid, text, boolean) to authenticated;
grant execute on function public.submit_personal_score(text, integer, jsonb, uuid, timestamptz) to authenticated;
grant execute on function public.master_delete_score_run(bigint) to authenticated;
grant execute on function public.get_ranking_snapshot(timestamptz, timestamptz) to authenticated;
