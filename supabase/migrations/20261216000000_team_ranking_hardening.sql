-- Hardening for the team leaderboard (run after 20261209000000_team_ranking.sql).
--
-- 1. Idempotent uploads: the app sends each run's UUID as p_client_id, so a
--    retried upload (lost response, two tabs) is stored once.
-- 2. Play time: p_played_at records when the game was played, so a score played
--    offline on the 30th still counts in that month.
-- 3. Flood guards that a changing player name cannot bypass, checked under a
--    per-team lock so parallel requests cannot all slip past the count.
-- 4. A limit on anonymous team creation.
--
-- Safe to run on a database that already has data. Older app versions keep
-- working: the new submit_score arguments have defaults.

-- ---------------------------------------------------------------- columns

alter table public.score_runs add column if not exists client_id uuid;
alter table public.score_runs add column if not exists played_at timestamptz;
create unique index if not exists score_runs_team_client_idx
  on public.score_runs (team_id, client_id) where client_id is not null;
create index if not exists score_runs_team_game_played_idx
  on public.score_runs (team_id, game, (coalesce(played_at, created_at)));

alter table public.teams add column if not exists creator_hash text;
create index if not exists teams_creator_time_idx on public.teams (creator_hash, created_at desc);
create index if not exists teams_created_at_idx on public.teams (created_at desc);

-- ---------------------------------------------------------------- helpers

-- Hash of the caller's address (first X-Forwarded-For hop, as set by the
-- Supabase gateway). Only the hash is stored.
create or replace function public._requester_hash()
returns text
language sql
stable
set search_path = ''
as $$
  select encode(
    extensions.digest(
      coalesce(
        nullif(trim(split_part(coalesce(current_setting('request.headers', true), '{}')::json ->> 'x-forwarded-for', ',', 1)), ''),
        'unknown'
      ),
      'sha256'
    ),
    'hex'
  );
$$;

revoke all on function public._requester_hash() from public, anon, authenticated;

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
  v_creator text := public._requester_hash();
  v_code text;
begin
  if char_length(v_name) not between 1 and 40 then
    raise exception 'team name must be 1-40 characters' using errcode = '22023';
  end if;

  -- Serialise creations so the counts below are exact.
  perform pg_advisory_xact_lock(hashtextextended('create_team', 0));
  if (select count(*) from public.teams t
      where t.creator_hash = v_creator and t.created_at > now() - interval '1 hour') >= 5 then
    raise exception 'too many teams created, try again later' using errcode = 'P0001';
  end if;
  if (select count(*) from public.teams t where t.created_at > now() - interval '1 hour') >= 200 then
    raise exception 'too many teams created, try again later' using errcode = 'P0001';
  end if;

  loop
    v_code := public._new_team_code();
    begin
      insert into public.teams (code, name, creator_hash) values (v_code, v_name, v_creator);
      exit;
    exception when unique_violation then
      -- extremely unlikely; try another code
    end;
  end loop;
  return query select v_code, v_name;
end;
$$;

-- ---------------------------------------------------------------- RPC: scores

-- Replaced (not overloaded): two submit_score functions would make the
-- five-argument call from older app versions ambiguous.
drop function if exists public.submit_score(text, text, text, integer, jsonb);

create or replace function public.submit_score(
  p_code text,
  p_player text,
  p_game text,
  p_score integer,
  p_meta jsonb default '{}'::jsonb,
  p_client_id uuid default null,
  p_played_at timestamptz default null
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
  v_played timestamptz;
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
      v_meta := jsonb_build_object('combo', round((p_meta ->> 'combo')::numeric)::int);
    end if;
  elsif p_game = 'timing' then
    if p_score not between 0 and 1000 then
      raise exception 'timing score out of range' using errcode = '22023';
    end if;
    if jsonb_typeof(p_meta -> 'diffMs') = 'number' and (p_meta ->> 'diffMs')::numeric between 0 and 120000 then
      v_meta := v_meta || jsonb_build_object('diffMs', round((p_meta ->> 'diffMs')::numeric)::int);
    end if;
    if jsonb_typeof(p_meta -> 'targetMs') = 'number' and (p_meta ->> 'targetMs')::numeric between 1000 and 60000 then
      v_meta := v_meta || jsonb_build_object('targetMs', round((p_meta ->> 'targetMs')::numeric)::int);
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

  -- One upload at a time per team: makes the duplicate check and the flood
  -- guard below exact even when requests arrive in parallel.
  perform pg_advisory_xact_lock(hashtextextended(v_team::text, 0));

  if p_client_id is not null then
    select r.id into v_id from public.score_runs r where r.team_id = v_team and r.client_id = p_client_id;
    if found then
      return v_id; -- already stored by an earlier attempt
    end if;
  end if;

  -- Flood guards: 20 runs per player per game per minute, and 120 per game per
  -- team per minute (changing the player name does not get around this one).
  if (
    select count(*) from public.score_runs r
    where r.team_id = v_team and r.player_name = v_player and r.game = p_game
      and r.created_at > now() - interval '1 minute'
  ) >= 20 or (
    select count(*) from public.score_runs r
    where r.team_id = v_team and r.game = p_game
      and r.created_at > now() - interval '1 minute'
  ) >= 120 then
    raise exception 'too many submissions, try again shortly' using errcode = 'P0001';
  end if;

  -- Trust the client's play time only within a sane window (queued offline for
  -- up to 30 days); otherwise use the upload time.
  v_played := case
    when p_played_at is null or p_played_at > now() + interval '5 minutes' or p_played_at < now() - interval '30 days'
      then now()
    else least(p_played_at, now())
  end;

  insert into public.score_runs (team_id, player_name, game, score, meta, client_id, played_at)
  values (v_team, v_player, p_game, p_score, v_meta, p_client_id, v_played)
  returning id into v_id;
  return v_id;
end;
$$;

-- Same result shape as before; periods and "latest" now follow the play time.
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
    (array_agg(r.score order by coalesce(r.played_at, r.created_at) desc, r.id desc))[1],
    coalesce(max((r.meta ->> 'combo')::int), 0),
    min((r.meta ->> 'diffMs')::int),
    (array_agg(r.meta -> 'roll' order by coalesce(r.played_at, r.created_at) desc, r.id desc) filter (where r.meta ? 'roll'))[1],
    (array_agg(r.meta -> 'roll' order by r.score desc, coalesce(r.played_at, r.created_at) asc) filter (where r.meta ? 'roll'))[1]
  from public.score_runs r
  where r.team_id = public._team_id(p_code)
    and (p_from is null or coalesce(r.played_at, r.created_at) >= p_from)
    and (p_to is null or coalesce(r.played_at, r.created_at) < p_to)
  group by r.game, r.player_name;
$$;

-- ---------------------------------------------------------------- grants

revoke all on function public.submit_score(text, text, text, integer, jsonb, uuid, timestamptz) from public;
grant execute on function public.submit_score(text, text, text, integer, jsonb, uuid, timestamptz) to anon, authenticated;
