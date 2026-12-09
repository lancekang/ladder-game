-- Team-code leaderboard for the score games (target / timing / dice).
--
-- Security model: the anon key ships inside the static site, so the tables are
-- closed to anon/authenticated entirely (RLS on, no policies, grants revoked).
-- All access goes through the SECURITY DEFINER functions below, which check the
-- team code and validate every value.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- tables

create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z2-9]{5}-[a-z2-9]{5}$'),
  name text not null check (char_length(name) between 1 and 40),
  created_at timestamptz not null default now()
);

create table if not exists public.score_runs (
  id bigint generated always as identity primary key,
  team_id uuid not null references public.teams (id) on delete cascade,
  player_name text not null check (char_length(player_name) between 1 and 20),
  game text not null check (game in ('target', 'timing', 'dice')),
  score integer not null,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists score_runs_team_game_time_idx on public.score_runs (team_id, game, created_at desc);
create index if not exists score_runs_team_player_time_idx on public.score_runs (team_id, player_name, game, created_at desc);

alter table public.teams enable row level security;
alter table public.score_runs enable row level security;
revoke all on table public.teams, public.score_runs from anon, authenticated;

-- ---------------------------------------------------------------- helpers

-- Readable random code like "k7m2q-x9tdp" (31-char alphabet, no 0/1/i/l/o).
create or replace function public._new_team_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  alphabet constant text := 'abcdefghjkmnpqrstuvwxyz23456789';
  bytes bytea := extensions.gen_random_bytes(10);
  out text := '';
  i int;
begin
  for i in 0..9 loop
    out := out || substr(alphabet, (get_byte(bytes, i) % 31) + 1, 1);
    if i = 4 then
      out := out || '-';
    end if;
  end loop;
  return out;
end;
$$;

create or replace function public._team_id(p_code text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.teams where code = lower(trim(p_code));
$$;

-- ---------------------------------------------------------------- RPC: teams

create or replace function public.create_team(p_name text)
returns table (code text, name text)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_name text := trim(coalesce(p_name, ''));
  v_code text;
begin
  if char_length(v_name) not between 1 and 40 then
    raise exception 'team name must be 1-40 characters' using errcode = '22023';
  end if;
  loop
    v_code := public._new_team_code();
    begin
      insert into public.teams (code, name) values (v_code, v_name);
      exit;
    exception when unique_violation then
      -- extremely unlikely; try another code
    end;
  end loop;
  return query select v_code, v_name;
end;
$$;

create or replace function public.join_team(p_code text)
returns table (code text, name text)
language sql
stable
security definer
set search_path = ''
as $$
  select t.code, t.name from public.teams t where t.code = lower(trim(p_code));
$$;

-- ---------------------------------------------------------------- RPC: scores

create or replace function public.submit_score(
  p_code text,
  p_player text,
  p_game text,
  p_score integer,
  p_meta jsonb default '{}'::jsonb
)
returns bigint
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_team uuid := public._team_id(p_code);
  v_player text := trim(coalesce(p_player, ''));
  v_meta jsonb := '{}'::jsonb;
  v_roll jsonb;
  v_id bigint;
begin
  if v_team is null then
    raise exception 'unknown team code' using errcode = 'P0002';
  end if;
  if char_length(v_player) not between 1 and 20 then
    raise exception 'player name must be 1-20 characters' using errcode = '22023';
  end if;
  if p_score is null then
    raise exception 'score is required' using errcode = '22023';
  end if;

  -- Per-game range checks; only known meta keys are kept.
  if p_game = 'target' then
    if p_score not between 0 and 60000 then
      raise exception 'target score out of range' using errcode = '22023';
    end if;
    if jsonb_typeof(p_meta -> 'combo') = 'number' and (p_meta ->> 'combo')::numeric between 0 and 999 then
      v_meta := jsonb_build_object('combo', (p_meta ->> 'combo')::int);
    end if;
  elsif p_game = 'timing' then
    if p_score not between 0 and 1000 then
      raise exception 'timing score out of range' using errcode = '22023';
    end if;
    if jsonb_typeof(p_meta -> 'diffMs') = 'number' and (p_meta ->> 'diffMs')::numeric between 0 and 120000 then
      v_meta := v_meta || jsonb_build_object('diffMs', round((p_meta ->> 'diffMs')::numeric)::int);
    end if;
    if jsonb_typeof(p_meta -> 'targetMs') = 'number' and (p_meta ->> 'targetMs')::numeric between 1000 and 60000 then
      v_meta := v_meta || jsonb_build_object('targetMs', (p_meta ->> 'targetMs')::int);
    end if;
  elsif p_game = 'dice' then
    v_roll := p_meta -> 'roll';
    -- Shape is checked first so the casts below only ever see two numbers.
    if coalesce(jsonb_typeof(v_roll), '') <> 'array' then
      raise exception 'dice roll must be two numbers' using errcode = '22023';
    end if;
    if jsonb_array_length(v_roll) <> 2
       or coalesce(jsonb_typeof(v_roll -> 0), '') <> 'number' or coalesce(jsonb_typeof(v_roll -> 1), '') <> 'number' then
      raise exception 'dice roll must be two numbers' using errcode = '22023';
    end if;
    if (v_roll ->> 0)::numeric not in (1, 2, 3, 4, 5, 6)
       or (v_roll ->> 1)::numeric not in (1, 2, 3, 4, 5, 6)
       or (v_roll ->> 0)::int + (v_roll ->> 1)::int <> p_score then
      raise exception 'dice roll must be two dice (1-6) that add up to the score' using errcode = '22023';
    end if;
    v_meta := jsonb_build_object('roll', jsonb_build_array((v_roll ->> 0)::int, (v_roll ->> 1)::int));
  else
    raise exception 'unknown game' using errcode = '22023';
  end if;

  -- Flood guard: at most 20 runs per player per game per minute.
  if (
    select count(*) from public.score_runs
    where team_id = v_team and player_name = v_player and game = p_game
      and created_at > now() - interval '1 minute'
  ) >= 20 then
    raise exception 'too many submissions, try again shortly' using errcode = 'P0001';
  end if;

  insert into public.score_runs (team_id, player_name, game, score, meta)
  values (v_team, v_player, p_game, p_score, v_meta)
  returning id into v_id;
  return v_id;
end;
$$;

-- Per player, per game aggregates in the same shape as the app's local records.
-- p_from / p_to (optional) restrict to a period, e.g. the current month.
create or replace function public.get_leaderboard(
  p_code text,
  p_from timestamptz default null,
  p_to timestamptz default null
)
returns table (
  game text,
  player_name text,
  plays integer,
  total bigint,
  best integer,
  latest integer,
  best_combo integer,
  best_diff_ms integer,
  latest_roll jsonb,
  best_roll jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    r.game,
    r.player_name,
    count(*)::int,
    sum(r.score)::bigint,
    max(r.score),
    (array_agg(r.score order by r.created_at desc))[1],
    coalesce(max((r.meta ->> 'combo')::int), 0),
    min((r.meta ->> 'diffMs')::int),
    (array_agg(r.meta -> 'roll' order by r.created_at desc) filter (where r.meta ? 'roll'))[1],
    (array_agg(r.meta -> 'roll' order by r.score desc, r.created_at asc) filter (where r.meta ? 'roll'))[1]
  from public.score_runs r
  where r.team_id = public._team_id(p_code)
    and (p_from is null or r.created_at >= p_from)
    and (p_to is null or r.created_at < p_to)
  group by r.game, r.player_name;
$$;

-- ---------------------------------------------------------------- grants

revoke all on function public._new_team_code() from public, anon, authenticated;
revoke all on function public._team_id(text) from public, anon, authenticated;
revoke all on function public.create_team(text) from public;
revoke all on function public.join_team(text) from public;
revoke all on function public.submit_score(text, text, text, integer, jsonb) from public;
revoke all on function public.get_leaderboard(text, timestamptz, timestamptz) from public;

grant execute on function public.create_team(text) to anon, authenticated;
grant execute on function public.join_team(text) to anon, authenticated;
grant execute on function public.submit_score(text, text, text, integer, jsonb) to anon, authenticated;
grant execute on function public.get_leaderboard(text, timestamptz, timestamptz) to anon, authenticated;
