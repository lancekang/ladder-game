-- ============================================================================
-- DFLUID ARCADE: All-Star Deck Arena (@dfluid.kr Private Deck-Building Autobattler)
-- ============================================================================
-- Run this migration in the Supabase Dashboard -> SQL Editor AFTER:
--   20261230000000_auth_squads_and_personal_ranking.sql
--   20261231000000_grant_private_rls_helpers.sql
--
-- Security architecture:
-- 1. Zero public/anon exposure: every table and storage object requires
--    `private.is_authenticated_dfluid()` (@dfluid.kr verified session).
-- 2. Pack RNG, daily caps (KST), shard crafting, 15-cost deck validation,
--    and ranked battle limits are enforced server-side via SECURITY DEFINER RPCs.
-- 3. Private Storage bucket `card-art`: @dfluid.kr users can read art;
--    only Masters (`private.is_master()`) can upload/replace card illustrations.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Master Tables: Series (10 Worlds) & Cards (100 Characters, extensible)
-- ----------------------------------------------------------------------------

create table if not exists public.deck_series (
  id text primary key check (id ~ '^[a-z0-9_]+$'),
  name text not null,
  emblem text not null default '✦',
  synergy_name text not null,
  synergy_desc text not null,
  accent_hue integer not null default 250 check (accent_hue between 0 and 360),
  sort_order integer not null default 0
);

create index if not exists deck_series_sort_idx on public.deck_series (sort_order);

create table if not exists public.deck_cards (
  id text primary key check (id ~ '^[a-z0-9_]+$'),
  series_id text not null references public.deck_series (id) on delete cascade,
  name text not null,
  title text not null,
  rarity text not null check (rarity in ('SSR', 'SR', 'R', 'N')),
  cost integer not null check (cost between 1 and 5),
  classes text[] not null check (
    cardinality(classes) between 1 and 2
    and classes <@ array['swordsman', 'brawler', 'caster', 'vanguard', 'tactician', 'support']::text[]
  ),
  base_hp integer not null check (base_hp > 0),
  base_atk integer not null check (base_atk > 0),
  base_spd integer not null check (base_spd > 0),
  skill_name text not null,
  skill_key text not null,
  skill_desc text not null,
  skill_param integer not null default 100,
  emblem text not null default '✦',
  image_path text,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

create index if not exists deck_cards_series_sort_idx on public.deck_cards (series_id, sort_order);
create index if not exists deck_cards_rarity_cost_idx on public.deck_cards (rarity, cost desc);

-- ----------------------------------------------------------------------------
-- 2. User Progression Tables: Stats, Collection, Pack Claims, Decks, Battles
-- ----------------------------------------------------------------------------

create table if not exists public.user_card_stats (
  user_id uuid primary key references public.profiles (user_id) on delete cascade,
  shards integer not null default 0 check (shards >= 0),
  starter_claimed boolean not null default false,
  rating integer not null default 1000,
  wins integer not null default 0 check (wins >= 0),
  losses integer not null default 0 check (losses >= 0),
  defense_wins integer not null default 0 check (defense_wins >= 0),
  defense_losses integer not null default 0 check (defense_losses >= 0),
  total_packs_opened integer not null default 0 check (total_packs_opened >= 0),
  updated_at timestamptz not null default now()
);

create index if not exists user_card_stats_rating_idx on public.user_card_stats (rating desc, wins desc);

create table if not exists public.user_cards (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  card_id text not null references public.deck_cards (id) on delete cascade,
  quantity integer not null default 1 check (quantity >= 1),
  stars integer not null default 1 check (stars between 1 and 5),
  has_foil boolean not null default false,
  obtained_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, card_id)
);

create index if not exists user_cards_card_id_idx on public.user_cards (card_id);

create table if not exists public.user_pack_claims (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  kst_date date not null,
  source text not null check (source in ('starter', 'daily_checkin', 'arcade_play_1', 'arcade_play_2')),
  cards_drawn jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  unique (user_id, kst_date, source)
);

create index if not exists user_pack_claims_user_date_idx on public.user_pack_claims (user_id, kst_date desc);

create table if not exists public.user_decks (
  user_id uuid primary key references public.profiles (user_id) on delete cascade,
  deck_name text not null default '대표 올스타 덱' check (char_length(trim(deck_name)) between 1 and 24),
  slot_card_ids text[] not null check (cardinality(slot_card_ids) = 5),
  total_cost integer not null check (total_cost between 5 and 15),
  power_score integer not null default 0,
  updated_at timestamptz not null default now()
);

create index if not exists user_decks_updated_idx on public.user_decks (updated_at desc);

create table if not exists public.deck_battles (
  id bigint generated always as identity primary key,
  attacker_id uuid not null references public.profiles (user_id) on delete cascade,
  defender_id uuid references public.profiles (user_id) on delete set null,
  defender_name text not null,
  is_ranked boolean not null default true,
  kst_date date not null,
  seed integer not null,
  attacker_won boolean not null,
  rating_delta integer not null default 0,
  summary text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists deck_battles_attacker_date_idx on public.deck_battles (attacker_id, kst_date desc, created_at desc);
create index if not exists deck_battles_defender_idx on public.deck_battles (defender_id, created_at desc);

-- ----------------------------------------------------------------------------
-- 3. Row-Level Security & Table Grants (Strictly @dfluid.kr Authenticated Only)
-- ----------------------------------------------------------------------------

alter table public.deck_series enable row level security;
alter table public.deck_cards enable row level security;
alter table public.user_card_stats enable row level security;
alter table public.user_cards enable row level security;
alter table public.user_pack_claims enable row level security;
alter table public.user_decks enable row level security;
alter table public.deck_battles enable row level security;

revoke all on public.deck_series from public, anon;
revoke all on public.deck_cards from public, anon;
revoke all on public.user_card_stats from public, anon;
revoke all on public.user_cards from public, anon;
revoke all on public.user_pack_claims from public, anon;
revoke all on public.user_decks from public, anon;
revoke all on public.deck_battles from public, anon;

-- Direct table access is read-only for authenticated @dfluid.kr users;
-- all mutations go through validated RPCs below (except master card image updates).
grant select on public.deck_series to authenticated;
grant select on public.deck_cards to authenticated;
grant select on public.user_card_stats to authenticated;
grant select on public.user_cards to authenticated;
grant select on public.user_pack_claims to authenticated;
grant select on public.user_decks to authenticated;
grant select on public.deck_battles to authenticated;

drop policy if exists "deck_series_select_dfluid" on public.deck_series;
create policy "deck_series_select_dfluid" on public.deck_series
  for select to authenticated
  using ((select private.is_authenticated_dfluid()));

drop policy if exists "deck_cards_select_dfluid" on public.deck_cards;
create policy "deck_cards_select_dfluid" on public.deck_cards
  for select to authenticated
  using ((select private.is_authenticated_dfluid()));

-- Arena leaderboard & opponent decks are visible to signed-in @dfluid.kr coworkers.
drop policy if exists "user_card_stats_select_dfluid" on public.user_card_stats;
create policy "user_card_stats_select_dfluid" on public.user_card_stats
  for select to authenticated
  using ((select private.is_authenticated_dfluid()));

-- Needed so signed-in coworkers can load an opponent deck's star/foil upgrade snapshot for async battle.
drop policy if exists "user_cards_select_dfluid" on public.user_cards;
create policy "user_cards_select_dfluid" on public.user_cards
  for select to authenticated
  using ((select private.is_authenticated_dfluid()));

-- Pack claim logs are strictly private to the owner.
drop policy if exists "user_pack_claims_select_own" on public.user_pack_claims;
create policy "user_pack_claims_select_own" on public.user_pack_claims
  for select to authenticated
  using ((select private.is_authenticated_dfluid()) and user_id = (select auth.uid()));

drop policy if exists "user_decks_select_dfluid" on public.user_decks;
create policy "user_decks_select_dfluid" on public.user_decks
  for select to authenticated
  using ((select private.is_authenticated_dfluid()));

drop policy if exists "deck_battles_select_dfluid" on public.deck_battles;
create policy "deck_battles_select_dfluid" on public.deck_battles
  for select to authenticated
  using ((select private.is_authenticated_dfluid()));

-- ----------------------------------------------------------------------------
-- 4. Private Storage Bucket (`card-art`) for Hybrid Card Illustrations
-- ----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'card-art',
  'card-art',
  false,
  5242880,
  array['image/webp', 'image/png', 'image/jpeg', 'image/avif']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "card_art_select_dfluid" on storage.objects;
create policy "card_art_select_dfluid" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'card-art'
    and (select private.is_authenticated_dfluid())
  );

drop policy if exists "card_art_insert_master" on storage.objects;
create policy "card_art_insert_master" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'card-art'
    and (select private.is_master())
  );

drop policy if exists "card_art_update_master" on storage.objects;
create policy "card_art_update_master" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'card-art'
    and (select private.is_master())
  )
  with check (
    bucket_id = 'card-art'
    and (select private.is_master())
  );

drop policy if exists "card_art_delete_master" on storage.objects;
create policy "card_art_delete_master" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'card-art'
    and (select private.is_master())
  );

-- ----------------------------------------------------------------------------
-- 5. Server-Authoritative RPCs (Packs, Crafting, Deck Validation, Battles, Art)
-- ----------------------------------------------------------------------------

-- Helper: grant a single drawn card to user, awarding shards on duplicate.
create or replace function private.grant_drawn_card(
  p_user_id uuid,
  p_card_id text,
  p_is_foil boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rarity text;
  v_prev_qty integer;
  v_prev_foil boolean;
  v_new_qty integer;
  v_new_stars integer;
  v_shards_gain integer := 0;
begin
  select c.rarity into v_rarity
    from public.deck_cards c
   where c.id = p_card_id;

  if v_rarity is null then
    raise exception '존재하지 않는 카드입니다.' using errcode = '22023';
  end if;

  select uc.quantity, uc.has_foil
    into v_prev_qty, v_prev_foil
    from public.user_cards uc
   where uc.user_id = p_user_id
     and uc.card_id = p_card_id
   for update;

  if v_prev_qty is null then
    v_new_qty := 1;
    v_new_stars := 1;
    insert into public.user_cards (user_id, card_id, quantity, stars, has_foil)
    values (p_user_id, p_card_id, 1, 1, p_is_foil);
  else
    v_new_qty := v_prev_qty + 1;
    v_new_stars := least(5, v_new_qty);
    v_shards_gain := case v_rarity
      when 'SSR' then 160
      when 'SR' then 70
      when 'R' then 30
      else 15
    end;
    if p_is_foil then
      v_shards_gain := round(v_shards_gain * 1.5)::integer;
    end if;

    update public.user_cards
       set quantity = v_new_qty,
           stars = v_new_stars,
           has_foil = (v_prev_foil or p_is_foil),
           updated_at = now()
     where user_id = p_user_id
       and card_id = p_card_id;
  end if;

  if v_shards_gain > 0 then
    update public.user_card_stats
       set shards = shards + v_shards_gain,
           updated_at = now()
     where user_id = p_user_id;
  end if;

  return jsonb_build_object(
    'cardId', p_card_id,
    'isNew', (v_prev_qty is null),
    'isFoil', p_is_foil,
    'newFoil', (p_is_foil and not coalesce(v_prev_foil, false)),
    'stars', v_new_stars,
    'quantity', v_new_qty,
    'shardsGained', v_shards_gain
  );
end;
$$;

revoke all on function private.grant_drawn_card(uuid, text, boolean) from public, anon, authenticated;

-- RPC 1: Claim and open a card pack ('starter' | 'daily_checkin' | 'arcade_play_1' | 'arcade_play_2')
create or replace function public.claim_and_open_pack(p_source text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_day_start timestamptz := (v_today::timestamp at time zone 'Asia/Seoul');
  v_day_end timestamptz := ((v_today + 1)::timestamp at time zone 'Asia/Seoul');
  v_stats public.user_card_stats%rowtype;
  v_distinct_games integer := 0;
  v_total_runs integer := 0;
  v_draw_count integer := 3;
  v_pack_increment integer := 1;
  v_i integer;
  v_roll numeric;
  v_target_rarity text;
  v_picked_id text;
  v_is_foil boolean;
  v_drawn jsonb := '[]'::jsonb;
  v_item jsonb;
begin
  if v_uid is null or not (select private.is_authenticated_dfluid()) then
    raise exception '사내 메일(@dfluid.kr) 로그인이 필요합니다.' using errcode = '42501';
  end if;

  if p_source not in ('starter', 'daily_checkin', 'arcade_play_1', 'arcade_play_2') then
    raise exception '잘못된 팩 수령 경로입니다.' using errcode = '22023';
  end if;

  insert into public.user_card_stats (user_id)
  values (v_uid)
  on conflict (user_id) do nothing;

  select * into v_stats
    from public.user_card_stats
   where user_id = v_uid
   for update;

  if p_source = 'starter' then
    if v_stats.starter_claimed then
      raise exception '스타터 팩은 이미 수령했어요.' using errcode = '23505';
    end if;
    v_draw_count := 15;
    v_pack_increment := 5;
  else
    if exists (
      select 1
        from public.user_pack_claims c
       where c.user_id = v_uid
         and c.kst_date = v_today
         and c.source = p_source
    ) then
      raise exception '오늘 해당 보너스 팩을 이미 개봉했어요.' using errcode = '23505';
    end if;

    if p_source in ('arcade_play_1', 'arcade_play_2') then
      select count(*), count(distinct r.game)
        into v_total_runs, v_distinct_games
        from public.personal_score_runs r
       where r.user_id = v_uid
         and r.played_at >= v_day_start
         and r.played_at < v_day_end;

      if p_source = 'arcade_play_1' and v_total_runs < 1 then
        raise exception '오늘 스코어 미니게임(공식 개인 모드)을 1판 이상 먼저 플레이해 주세요.' using errcode = '22023';
      end if;

      if p_source = 'arcade_play_2' and v_distinct_games < 2 then
        raise exception '오늘 서로 다른 스코어 미니게임 2종목 이상 플레이하면 열 수 있어요.' using errcode = '22023';
      end if;
    end if;
  end if;

  for v_i in 1..v_draw_count loop
    v_picked_id := null;
    v_is_foil := (random() < 0.12);

    -- Starter guarantees: slot 1 = SSR, slots 2-3 = SR, slots 4-8 = low-cost (1-2 cost) so any starter collection can form a legal <=15-cost 5-card deck immediately.
    if p_source = 'starter' and v_i = 1 then
      v_target_rarity := 'SSR';
      v_is_foil := true;
    elsif p_source = 'starter' and v_i in (2, 3) then
      v_target_rarity := 'SR';
    elsif p_source = 'starter' and v_i between 4 and 8 then
      select c.id into v_picked_id
        from public.deck_cards c
       where c.cost in (1, 2)
       order by random()
       limit 1;
    else
      v_roll := random();
      if (v_i % 3) = 0 then
        -- Every 3rd card in a pack is at least R!
        if v_roll < 0.10 then v_target_rarity := 'SSR';
        elsif v_roll < 0.40 then v_target_rarity := 'SR';
        else v_target_rarity := 'R';
        end if;
      else
        if v_roll < 0.06 then v_target_rarity := 'SSR';
        elsif v_roll < 0.24 then v_target_rarity := 'SR';
        elsif v_roll < 0.60 then v_target_rarity := 'R';
        else v_target_rarity := 'N';
        end if;
      end if;
    end if;

    if v_picked_id is null then
      select c.id into v_picked_id
        from public.deck_cards c
       where c.rarity = v_target_rarity
       order by random()
       limit 1;
    end if;

    if v_picked_id is null then
      select c.id into v_picked_id
        from public.deck_cards c
       order by random()
       limit 1;
    end if;

    v_item := private.grant_drawn_card(v_uid, v_picked_id, v_is_foil);
    v_drawn := v_drawn || jsonb_build_array(v_item);
  end loop;

  update public.user_card_stats
     set starter_claimed = case when p_source = 'starter' then true else starter_claimed end,
         total_packs_opened = total_packs_opened + v_pack_increment,
         updated_at = now()
   where user_id = v_uid
   returning * into v_stats;

  insert into public.user_pack_claims (user_id, kst_date, source, cards_drawn)
  values (v_uid, v_today, p_source, v_drawn);

  return jsonb_build_object(
    'source', p_source,
    'drawn', v_drawn,
    'shards', v_stats.shards,
    'totalPacksOpened', v_stats.total_packs_opened
  );
end;
$$;

revoke all on function public.claim_and_open_pack(text) from public, anon, authenticated;
grant execute on function public.claim_and_open_pack(text) to authenticated;

-- RPC 2: Craft a specific card using shards
create or replace function public.craft_deck_card(p_card_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_rarity text;
  v_cost_shards integer;
  v_current_shards integer;
  v_cur_qty integer;
  v_new_qty integer;
  v_new_stars integer;
begin
  if v_uid is null or not (select private.is_authenticated_dfluid()) then
    raise exception '사내 메일(@dfluid.kr) 로그인이 필요합니다.' using errcode = '42501';
  end if;

  select c.rarity into v_rarity
    from public.deck_cards c
   where c.id = p_card_id;

  if v_rarity is null then
    raise exception '존재하지 않는 카드입니다.' using errcode = '22023';
  end if;

  v_cost_shards := case v_rarity
    when 'SSR' then 600
    when 'SR' then 280
    when 'R' then 120
    else 60
  end;

  insert into public.user_card_stats (user_id)
  values (v_uid)
  on conflict (user_id) do nothing;

  select s.shards into v_current_shards
    from public.user_card_stats s
   where s.user_id = v_uid
   for update;

  if v_current_shards < v_cost_shards then
    raise exception '아케이드 파편이 부족해요. (필요: % / 보유: %)', v_cost_shards, v_current_shards using errcode = '22023';
  end if;

  select uc.quantity into v_cur_qty
    from public.user_cards uc
   where uc.user_id = v_uid
     and uc.card_id = p_card_id
   for update;

  if coalesce(v_cur_qty, 0) >= 5 then
    raise exception '이미 최대 성급(★5)에 도달한 카드예요.' using errcode = '22023';
  end if;

  update public.user_card_stats
     set shards = shards - v_cost_shards,
         updated_at = now()
   where user_id = v_uid
   returning shards into v_current_shards;

  if v_cur_qty is null then
    v_new_qty := 1;
    v_new_stars := 1;
    insert into public.user_cards (user_id, card_id, quantity, stars, has_foil)
    values (v_uid, p_card_id, 1, 1, false);
  else
    v_new_qty := v_cur_qty + 1;
    v_new_stars := least(5, v_new_qty);
    update public.user_cards
       set quantity = v_new_qty,
           stars = v_new_stars,
           updated_at = now()
     where user_id = v_uid
       and card_id = p_card_id;
  end if;

  return jsonb_build_object(
    'cardId', p_card_id,
    'quantity', v_new_qty,
    'stars', v_new_stars,
    'shardsRemaining', v_current_shards
  );
end;
$$;

revoke all on function public.craft_deck_card(text) from public, anon, authenticated;
grant execute on function public.craft_deck_card(text) to authenticated;

-- RPC 3: Validate ownership + 5 unique slots + <=15 total cost and save representative deck
create or replace function public.save_user_deck(
  p_deck_name text,
  p_slot_card_ids text[]
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_clean_name text := coalesce(nullif(trim(p_deck_name), ''), '대표 올스타 덱');
  v_distinct_count integer;
  v_owned_count integer;
  v_total_cost integer;
  v_power integer;
begin
  if v_uid is null or not (select private.is_authenticated_dfluid()) then
    raise exception '사내 메일(@dfluid.kr) 로그인이 필요합니다.' using errcode = '42501';
  end if;

  if char_length(v_clean_name) > 24 then
    v_clean_name := left(v_clean_name, 24);
  end if;

  if p_slot_card_ids is null or cardinality(p_slot_card_ids) <> 5 then
    raise exception '덱은 정확히 5장의 카드로 편성해야 해요.' using errcode = '22023';
  end if;

  select count(distinct x)
    into v_distinct_count
    from unnest(p_slot_card_ids) as x;

  if v_distinct_count <> 5 then
    raise exception '같은 카드를 중복해서 배치할 수 없어요.' using errcode = '22023';
  end if;

  select count(*), coalesce(sum(c.cost), 0), coalesce(sum(c.base_hp + c.base_atk * 3 + c.base_spd * 2 + uc.stars * 18), 0)
    into v_owned_count, v_total_cost, v_power
    from unnest(p_slot_card_ids) as slot_id
    join public.deck_cards c on c.id = slot_id
    join public.user_cards uc on uc.user_id = v_uid and uc.card_id = c.id;

  if v_owned_count <> 5 then
    raise exception '보유하지 않은 카드가 포함되어 있어요.' using errcode = '22023';
  end if;

  if v_total_cost > 15 then
    raise exception '덱 총 코스트가 15를 초과했어요. (현재 %코스트)', v_total_cost using errcode = '22023';
  end if;

  insert into public.user_card_stats (user_id)
  values (v_uid)
  on conflict (user_id) do nothing;

  insert into public.user_decks (user_id, deck_name, slot_card_ids, total_cost, power_score, updated_at)
  values (v_uid, v_clean_name, p_slot_card_ids, v_total_cost, v_power, now())
  on conflict (user_id) do update
    set deck_name = excluded.deck_name,
        slot_card_ids = excluded.slot_card_ids,
        total_cost = excluded.total_cost,
        power_score = excluded.power_score,
        updated_at = now();

  return jsonb_build_object(
    'deckName', v_clean_name,
    'totalCost', v_total_cost,
    'powerScore', v_power
  );
end;
$$;

revoke all on function public.save_user_deck(text, text[]) from public, anon, authenticated;
grant execute on function public.save_user_deck(text, text[]) to authenticated;

-- RPC 4: Record async battle outcome (enforces saved decks, daily 5 ranked cap, Elo delta)
create or replace function public.record_async_deck_battle(
  p_defender_id uuid,
  p_defender_name text,
  p_is_ranked boolean,
  p_seed integer,
  p_attacker_won boolean,
  p_summary text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_ranked_today integer := 0;
  v_att_rating integer := 1000;
  v_def_rating integer := 1000;
  v_expected numeric;
  v_delta integer := 0;
  v_def_delta integer := 0;
begin
  if v_uid is null or not (select private.is_authenticated_dfluid()) then
    raise exception '사내 메일(@dfluid.kr) 로그인이 필요합니다.' using errcode = '42501';
  end if;

  if not exists (select 1 from public.user_decks d where d.user_id = v_uid) then
    raise exception '먼저 내 대표 5인 덱을 저장해 주세요.' using errcode = '22023';
  end if;

  if p_defender_id is not null then
    if p_defender_id = v_uid then
      raise exception '본인 덱에는 공식 도전을 할 수 없어요.' using errcode = '22023';
    end if;
    if not exists (select 1 from public.user_decks d where d.user_id = p_defender_id) then
      raise exception '상대방의 대표 덱 정보를 찾을 수 없어요.' using errcode = '22023';
    end if;
  end if;

  insert into public.user_card_stats (user_id)
  values (v_uid)
  on conflict (user_id) do nothing;

  if p_is_ranked then
    if p_defender_id is null then
      raise exception '스파링 봇과의 대결은 친선 모의전으로만 진행돼요.' using errcode = '22023';
    end if;

    select count(*)
      into v_ranked_today
      from public.deck_battles b
     where b.attacker_id = v_uid
       and b.kst_date = v_today
       and b.is_ranked = true;

    if v_ranked_today >= 5 then
      raise exception '오늘의 공식 아레나 도전(5회)을 모두 마쳤어요. 친선 모의전은 무제한으로 즐길 수 있어요!' using errcode = '22023';
    end if;

    insert into public.user_card_stats (user_id)
    values (p_defender_id)
    on conflict (user_id) do nothing;

    select s.rating into v_att_rating from public.user_card_stats s where s.user_id = v_uid for update;
    select s.rating into v_def_rating from public.user_card_stats s where s.user_id = p_defender_id for update;

    v_expected := 1.0 / (1.0 + power(10.0, (v_def_rating - v_att_rating)::numeric / 400.0));
    if p_attacker_won then
      v_delta := greatest(8, round(28 * (1.0 - v_expected))::integer);
      v_def_delta := -greatest(4, round(v_delta * 0.5)::integer);
    else
      v_delta := -greatest(6, round(20 * v_expected)::integer);
      v_def_delta := greatest(4, round(abs(v_delta) * 0.5)::integer);
    end if;

    update public.user_card_stats
       set rating = greatest(800, rating + v_delta),
           wins = wins + case when p_attacker_won then 1 else 0 end,
           losses = losses + case when p_attacker_won then 0 else 1 end,
           updated_at = now()
     where user_id = v_uid
     returning rating into v_att_rating;

    update public.user_card_stats
       set rating = greatest(800, rating + v_def_delta),
           defense_wins = defense_wins + case when p_attacker_won then 0 else 1 end,
           defense_losses = defense_losses + case when p_attacker_won then 1 else 0 end,
           updated_at = now()
     where user_id = p_defender_id;

    v_ranked_today := v_ranked_today + 1;
  else
    select s.rating into v_att_rating from public.user_card_stats s where s.user_id = v_uid;
    select count(*)
      into v_ranked_today
      from public.deck_battles b
     where b.attacker_id = v_uid
       and b.kst_date = v_today
       and b.is_ranked = true;
  end if;

  insert into public.deck_battles (
    attacker_id,
    defender_id,
    defender_name,
    is_ranked,
    kst_date,
    seed,
    attacker_won,
    rating_delta,
    summary
  )
  values (
    v_uid,
    p_defender_id,
    left(coalesce(nullif(trim(p_defender_name), ''), '스파링 상대'), 32),
    p_is_ranked,
    v_today,
    p_seed,
    p_attacker_won,
    v_delta,
    left(coalesce(p_summary, ''), 160)
  );

  return jsonb_build_object(
    'newRating', v_att_rating,
    'ratingDelta', v_delta,
    'rankedUsedToday', v_ranked_today
  );
end;
$$;

revoke all on function public.record_async_deck_battle(uuid, text, boolean, integer, boolean, text) from public, anon, authenticated;
grant execute on function public.record_async_deck_battle(uuid, text, boolean, integer, boolean, text) to authenticated;

-- RPC 5: Master-only card illustration path binding
create or replace function public.set_deck_card_image(
  p_card_id text,
  p_image_path text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select private.is_master()) then
    raise exception '카드 일러스트 관리는 마스터만 할 수 있어요.' using errcode = '42501';
  end if;

  update public.deck_cards
     set image_path = nullif(trim(coalesce(p_image_path, '')), ''),
         updated_at = now()
   where id = p_card_id;
end;
$$;

revoke all on function public.set_deck_card_image(text, text) from public, anon, authenticated;
grant execute on function public.set_deck_card_image(text, text) to authenticated;

-- ----------------------------------------------------------------------------
-- 6. Seed Data: 10 Worlds & 100 All-Star Characters (10 per World)
-- ----------------------------------------------------------------------------

insert into public.deck_series (id, name, emblem, synergy_name, synergy_desc, accent_hue, sort_order)
values
  ('jjk', '주술회전', '🤞', '주력', '2/3/5인: 치명타 확률 +14%/+24%/+38% 및 스킬 방어 관통', 265, 1),
  ('aot', '진격의 거인', '⚔️', '결의', '2/3/5인: 고체력 적 추가 피해 +15%/+28%/+42% 및 아군 전사 시 남은 아군 공격력 상승', 22, 2),
  ('naruto', '나루토', '🍥', '차크라', '2/3/5인: 개막 속도 +12%/+22%/+35% 및 첫 피격 분신 회피율 증가', 36, 3),
  ('onepiece', '원피스', '🏴‍☠️', '패기', '2/3/5인: 개막 적 전체 공격력 -8%/-14%/-22% 위압 및 연타 확률 상승', 352, 4),
  ('bleach', '블리치', '🌙', '영압', '2/3/5인: 체력 55% 이하 진입 시 만해 각성(공격력 +18%/+30%/+45% · 보호막 획득)', 205, 5),
  ('berserk', '베르세르크', '🩸', '낙인', '2/3/5인: 잃은 체력 비례 공격력 증폭 및 피해량의 12%/20%/30% 흡혈', 338, 6),
  ('dragonball', '드래곤볼', '🐉', '기공', '2/3/5인: 매 라운드 공격력·속도 +6%/+10%/+16% 누적 초각성', 45, 7),
  ('opm', '원펀맨', '👊', '히어로', '2/3/5인: 전열 받는 피해 -10%/-18%/-26% 및 후열 필살 일격 피해 증폭', 14, 8),
  ('demonslayer', '귀멸의 칼날', '🔥', '호흡', '2/3/5인: 속도 +10%/+18%/+28% 및 치명타 적중 시 추가 참격', 168, 9),
  ('mha', '나의 히어로 아카데미아', '⚡', '개성', '2/3/5인: 개막 보호막 +12%/+22%/+35% 및 위기 아군 연계 화력 지원', 142, 10)
on conflict (id) do update
  set name = excluded.name,
      emblem = excluded.emblem,
      synergy_name = excluded.synergy_name,
      synergy_desc = excluded.synergy_desc,
      accent_hue = excluded.accent_hue,
      sort_order = excluded.sort_order;

insert into public.deck_cards (
  id, series_id, name, title, rarity, cost, classes,
  base_hp, base_atk, base_spd, skill_name, skill_key, skill_desc, skill_param, emblem, sort_order
)
values
  -- 1. 주술회전 (10)
  ('jjk_gojo', 'jjk', '고죠 사토루', '현대의 최강 주술사', 'SSR', 5, array['caster','tactician'], 520, 148, 128, '무량공처 · 허식 자', 'infinity_barrier', '개막 무하한 배리어(피해 2회 무효) + 2턴마다 적 전체 방어 무시 폭격', 135, '♾️', 1),
  ('jjk_sukuna', 'jjk', '료멘 스쿠나', '저주의 왕', 'SSR', 5, array['caster','swordsman'], 550, 156, 122, '복마어주자 · 팔(捌)', 'malevolent_cleave', '2턴마다 적 전체 연속 참격 및 최대 체력 비례 출혈 부여', 140, '⛩️', 2),
  ('jjk_yuta', 'jjk', '옷코츠 유타', '특급 과주원령 리카', 'SR', 4, array['swordsman','caster'], 470, 128, 115, '순애포 · 모방 술식', 'copy_counter', '피격 시 확률적 흘리기 후 반격 + 아군 최저 체력 소폭 치유', 125, '💍', 3),
  ('jjk_toji', 'jjk', '후시구로 토우지', '천여주박 피지컬 기프티드', 'SR', 4, array['tactician','swordsman'], 455, 138, 134, '천역모 · 주력 제로 기습', 'giant_slayer', '적 보호막·배리어를 무시하고 고체력 에이스를 2연속 추격', 130, '🗡️', 4),
  ('jjk_yuji', 'jjk', '이타도리 유지', '흑섬의 연쇄', 'R', 3, array['brawler'], 430, 114, 112, '연속 흑섬', 'eight_gates_burst', '높은 치명타 확률로 정면 강타 및 적중 시 자신의 공격력 누적', 118, '⚡', 5),
  ('jjk_megumi', 'jjk', '후시구로 메구미', '십종영법술사', 'R', 3, array['tactician','caster'], 380, 106, 110, '감합암예정 · 식신 소환', 'shadow_summon', '개막 그림자 보호막 전개 및 아군 전체 치명타율 상승', 110, '🐺', 6),
  ('jjk_kenjaku', 'jjk', '켄자쿠', '천년의 주물 설계자', 'R', 3, array['caster','tactician'], 395, 108, 106, '주령조술 · 소용돌이', 'decay_erosion', '적 보호막 제거 및 받는 피해를 늘리는 취약 저주 부여', 115, '🌀', 7),
  ('jjk_nanami', 'jjk', '나나미 켄토', '1급 주술사의 칼퇴 본능', 'N', 2, array['swordsman','tactician'], 335, 94, 102, '십획주법 · 시간외 노동', 'resonance_strike', '전열과 후열 약점을 동시 타격하고 아군 속도 상승', 105, '👔', 8),
  ('jjk_todo', 'jjk', '토도 아오이', '불의유희 브라더', 'N', 2, array['brawler','support'], 365, 88, 104, '불의유희 박수 교대', 'iron_fortress', '인접 아군에게 보호막을 씌우고 전열 피해를 분담', 105, '👏', 9),
  ('jjk_nobara', 'jjk', '쿠기사키 노바라', '추령주법 공명', 'N', 1, array['caster','support'], 255, 76, 98, '비녀 · 공명', 'resonance_strike', '적 전·후열 2인에게 공명 피해를 입히는 1코스트 핵심 딜포터', 95, '🔨', 10),

  -- 2. 진격의 거인 (10)
  ('aot_eren', 'aot', '에렌 예거', '진격과 시조의 거인', 'SSR', 5, array['vanguard','brawler'], 640, 142, 106, '거인화 · 땅울림의 진격', 'titan_rampage', '개막 거대 추가 체력 획득 + 피격될 때마다 적 전열 반격', 140, '🔥', 1),
  ('aot_levi', 'aot', '리바이 아커만', '인류 최강의 병사', 'SSR', 5, array['swordsman','tactician'], 475, 162, 142, '초고속 회전 입체기동 베기', 'giant_slayer', '최대 체력이 가장 높은 적을 표적으로 방어 무시 2연속 참격', 145, '⚔️', 2),
  ('aot_mikasa', 'aot', '미카사 아커만', '아커만의 수호검', 'SR', 4, array['swordsman','brawler'], 455, 134, 128, '뇌창 · 일섬 추격', 'flash_assassin', '첫 행동 시 적 후열 핵심 딜러에게 기습 치명타 일격', 128, '🧣', 3),
  ('aot_zeke', 'aot', '지크 예거', '짐승 거인의 투석', 'SR', 4, array['caster','tactician'], 480, 126, 104, '완벽한 투석 포격', 'meteor_aoe', '2턴마다 적 다수에게 원거리 암석 파편 광역 폭격', 125, '🪨', 4),
  ('aot_erwin', 'aot', '엘빈 스미스', '심장을 바쳐라', 'R', 3, array['tactician','support'], 405, 98, 108, '최후의 돌격 명령', 'undying_rider', '개막 아군 사기 진작 + 전사 시 남은 아군 전원 공격력·속도 대폭 상승', 125, '🚩', 5),
  ('aot_reiner', 'aot', '라이너 브라운', '갑옷 거인의 방패', 'R', 3, array['vanguard'], 510, 92, 88, '경질화 장갑 수호', 'iron_fortress', '개막 두꺼운 갑옷 보호막 획득 및 인접 아군 피해 흡수', 120, '🛡️', 6),
  ('aot_annie', 'aot', '애니 레온하트', '여성형 거인의 격투술', 'R', 3, array['brawler','swordsman'], 425, 112, 116, '경질화 하이킥 카운터', 'copy_counter', '피격 시 확률적 회피 후 날카로운 경질화 반격', 115, '💎', 7),
  ('aot_armin', 'aot', '아르민 알레르토', '초대형 지략가', 'N', 2, array['tactician','caster'], 320, 88, 102, '건곤일척의 작전', 'shadow_summon', '아군 전체 치명타 확률 지원 및 열풍 보호막 부여', 105, '📖', 8),
  ('aot_hange', 'aot', '한지 조에', '거인 연구의 광기', 'N', 2, array['tactician','support'], 330, 90, 106, '뇌창 포획 작전', 'decay_erosion', '적 전열 장갑(보호막)을 해체하고 취약 상태 부여', 105, '🥽', 9),
  ('aot_sasha', 'aot', '사샤 브라우스', '백발백중 사냥꾼', 'N', 1, array['tactician','support'], 250, 78, 108, '명사수의 보급 화살', 'undying_rider', '후열 저격 지원 및 퇴장 시 아군 사기 충전', 95, '🏹', 10),

  -- 3. 나루토 (10)
  ('naruto_naruto', 'naruto', '우즈마키 나루토', '육도선인 · 구미 차크라 모드', 'SSR', 5, array['brawler','caster'], 565, 150, 126, '육도 초대옥 나선수리검', 'super_awakening', '라운드마다 구미 차크라 공·속 상승 + 위기 시 체력 회복 후 각성 강타', 140, '🍥', 1),
  ('naruto_madara', 'naruto', '우치하 마다라', '완전체 스사노오', 'SSR', 5, array['caster','vanguard'], 580, 154, 118, '천애진성 · 윤회안의 위압', 'conqueror_haki', '개막 적 전체 위압 약화 + 2턴마다 거대 운석 낙하 강타', 140, '👁️', 2),
  ('naruto_sasuke', 'naruto', '우치하 사스케', '윤회사륜안의 뇌광', 'SR', 4, array['swordsman','caster'], 450, 138, 132, '인드라의 화살 · 치도리', 'flash_assassin', '적 후열 핵심 표적을 천수력으로 끌어당겨 초고속 치명타 타격', 130, '⚡', 3),
  ('naruto_itachi', 'naruto', '우치하 이타치', '만화경 사륜안의 환영', 'SR', 4, array['tactician','caster'], 435, 130, 128, '츠쿠요미 · 아마테라스', 'quirk_erase', '적 최고 공격력 에이스를 환술로 봉인하고 흑염 지속 피해', 128, '🐦‍⬛', 4),
  ('naruto_kakashi', 'naruto', '하타케 카카시', '카피 닌자 사륜안', 'R', 3, array['tactician','swordsman'], 395, 112, 120, '뇌절 · 카무이 흘리기', 'copy_counter', '적 공격을 흘려보내고 약점을 꿰뚫는 카운터 뇌절', 118, '🎭', 5),
  ('naruto_guy', 'naruto', '마이트 가이', '푸른 맹수 팔문둔갑', 'R', 3, array['brawler'], 420, 126, 130, '팔문둔갑의 진 · 밤가이', 'eight_gates_burst', '체력을 일부 태워 초반 3턴 폭발적인 속도와 체술 연타 퍼붓기', 128, '🐉', 6),
  ('naruto_pain', 'naruto', '페인', '윤회안 신라천정', 'R', 3, array['caster'], 410, 110, 104, '신라천정', 'meteor_aoe', '2턴마다 중력 파동으로 적 다수를 동시에 타격', 116, '🌀', 7),
  ('naruto_gaara', 'naruto', '가아라', '절대방어 모래 방패', 'N', 2, array['vanguard','caster'], 380, 82, 92, '모래의 절대방어', 'iron_fortress', '개막 자동 모래 보호막 전개 및 전열 아군 보호', 110, '🏜️', 8),
  ('naruto_shikamaru', 'naruto', '나라 시카마루', 'IQ 200 그림자 포박', 'N', 2, array['tactician'], 315, 84, 108, '그림자 흉내술 봉쇄', 'quirk_erase', '적 핵심 에이스의 행동을 둔화시키고 스킬 발동 억제', 105, '♟️', 9),
  ('naruto_sakura', 'naruto', '하루노 사쿠라', '백호의 인 의료닌자', 'N', 1, array['support','brawler'], 270, 74, 98, '창조재생 · 백호의 술', 'healing_blossom', '매 턴 부상당한 아군을 치유하는 든든한 1코스트 의무관', 100, '🌸', 10),

  -- 4. 원피스 (10)
  ('op_luffy', 'onepiece', '몽키 D. 루피', '태양의 신 니카 · 기어 5', 'SSR', 5, array['brawler'], 575, 152, 126, '고무고무 바즈랑 건', 'super_awakening', '라운드마다 자유의 고동으로 강해지며 위기 시 니카 각성 반전타', 142, '👒', 1),
  ('op_kaido', 'onepiece', '카이도', '지상 최강의 생물 청룡', 'SSR', 5, array['vanguard','brawler'], 660, 146, 108, '뇌명팔괘 · 화룡대거', 'titan_rampage', '압도적 체력과 용린 보호막으로 버티며 공격자에게 뇌명팔괘 반격', 140, '🐲', 2),
  ('op_shanks', 'onepiece', '샹크스', '붉은 머리 패왕색의 극치', 'SR', 4, array['swordsman','tactician'], 465, 140, 126, '카무사리 · 패왕색 견문살해', 'conqueror_haki', '개막 적 전체 패왕색 위압 약화 및 저체력 적 일격 제압', 132, '🗡️', 3),
  ('op_zoro', 'onepiece', '롤로노아 조로', '삼도류 염왕 아수라', 'SR', 4, array['swordsman'], 475, 138, 116, '염왕삼도류 · 일천삼백만 세계', 'berserker_rage', '체력이 깎일수록 검기가 폭증하며 치명상 시 1회 불굴로 버팀', 128, '⚔️', 4),
  ('op_sanji', 'onepiece', '상디', '마신풍각 푸른 불꽃', 'R', 3, array['brawler'], 415, 116, 128, '이프리트 잠브 연격', 'eight_gates_burst', '초고속 공중 기동으로 연속 발차기 치명타', 118, '🔥', 5),
  ('op_law', 'onepiece', '트라팔가 로', '오페오페 열매 K·ROOM', 'R', 3, array['tactician','swordsman'], 390, 110, 114, '룸 · 감마 나이프', 'decay_erosion', '적 보호막을 무시해 내부를 타격하고 취약 상태로 만듦', 118, '💠', 6),
  ('op_ace', 'onepiece', '포트거스 D. 에이스', '이글이글 열매 화권', 'R', 3, array['caster','brawler'], 400, 114, 112, '대염계 · 염제', 'meteor_aoe', '2턴마다 타오르는 화염구로 적 다수를 광역 소각', 116, '☀️', 7),
  ('op_robin', 'onepiece', '니코 로빈', '꽃꽃 열매 고고학자', 'N', 2, array['tactician','support'], 325, 88, 104, '시엔 플뢰르 클러치', 'resonance_strike', '전열과 후열 적을 동시에 꺾고 아군 전술 속도 지원', 105, '🌺', 8),
  ('op_jinbe', 'onepiece', '징베', '바다의 협객 어인공수도', 'N', 2, array['vanguard','brawler'], 390, 86, 92, '어인공수도 매화피', 'iron_fortress', '해류 방벽으로 전열을 지키며 인접 동료를 보호', 108, '🌊', 9),
  ('op_chopper', 'onepiece', '토니토니 쵸파', '만능약 선의', 'N', 1, array['support'], 275, 70, 96, '럼블볼 응급 치료', 'healing_blossom', '매 행동 가장 위험한 동료의 체력을 회복시키는 선의', 102, '🩺', 10),

  -- 5. 블리치 (10)
  ('bl_ichigo', 'bleach', '쿠로사키 이치고', '진 천쇄참월 · 호로화', 'SSR', 5, array['swordsman'], 555, 155, 128, '무월 · 최후의 월아천충', 'super_awakening', '라운드마다 영압이 폭증하며 체력 위기 시 각성 월아천충 폭발', 142, '🌙', 1),
  ('bl_aizen', 'bleach', '아이젠 소스케', '경화수월 · 붕옥 융합', 'SSR', 5, array['caster','tactician'], 540, 148, 124, '완전최면 · 흑관(90번 파도)', 'infinity_barrier', '개막 경화수월 완전최면(피해 2회 무효) + 적 전체 흑관 강타', 136, '🦋', 2),
  ('bl_yamamoto', 'bleach', '야마모토 겐류사이', '류인약화 잔화태도', 'SR', 4, array['swordsman','caster'], 460, 142, 112, '잔화태도 · 동서남북', 'conqueror_haki', '개막 태양열 영압으로 적 전체 위압 약화 및 압도적 화염 참격', 130, '🔥', 3),
  ('bl_kenpachi', 'bleach', '자라키 켄파치', '11번대 안대 해제', 'SR', 4, array['swordsman','vanguard'], 505, 138, 106, '야치루 · 일도양단', 'berserker_rage', '안대를 벗어 체력이 낮을수록 공격력이 폭증하고 1회 불굴로 생존', 132, '👹', 4),
  ('bl_byakuya', 'bleach', '쿠치키 바쿠야', '천본앵경엄', 'R', 3, array['swordsman','caster'], 405, 112, 116, '천본앵경엄 · 섬경', 'meteor_aoe', '수억 개의 벚꽃 칼날로 적 다수를 우아하게 베어냄', 116, '🌸', 5),
  ('bl_toshiro', 'bleach', '히츠가야 토시로', '대홍련빙륜환 완성', 'R', 3, array['swordsman','caster'], 395, 110, 118, '사계빙결', 'resonance_strike', '빙결 검기로 적 2인을 동시 타격하고 행동 리듬 견제', 115, '❄️', 6),
  ('bl_ulquiorra', 'bleach', '우르키오라 시퍼', '세군다 에타파', 'R', 3, array['caster','brawler'], 415, 114, 120, '란사 델 렐람파고', 'decay_erosion', '초고속 영압 창으로 보호막을 꿰뚫고 취약 부여', 118, '🦇', 7),
  ('bl_urahara', 'bleach', '우라하라 키스케', '관음개 홍희 개조', 'N', 2, array['tactician','support'], 335, 88, 110, '관음개 홍희 재구축', 'quirk_erase', '적 에이스의 전술을 봉쇄하고 아군 빈틈을 보완', 106, '🎋', 8),
  ('bl_rukia', 'bleach', '쿠치키 루키아', '백하벌 절대영도', 'N', 2, array['swordsman','support'], 325, 90, 108, '수백설 · 백하벌', 'shadow_summon', '아군 서리 방벽 전개 및 치명타 감각 보조', 105, '🌨️', 9),
  ('bl_orihime', 'bleach', '이노우에 오리히메', '순순육화 현상거절', 'N', 1, array['support'], 280, 68, 96, '삼천결순 · 쌍천귀순', 'healing_blossom', '사상을 거절해 부상 아군을 회복시키는 핵심 1코스트 수호자', 104, '🛡️', 10),

  -- 6. 베르세르크 (10)
  ('bk_guts', 'berserk', '가츠', '광전사의 갑주 · 드래곤 슬레이어', 'SSR', 5, array['swordsman','vanguard'], 590, 160, 114, '광전사의 갑주 폭주 참격', 'berserker_rage', '피를 흘릴수록 공격력이 극한까지 폭증하며 치명상 시 절대 불굴 1회', 150, '🗡️', 1),
  ('bk_griffith', 'berserk', '그리피스', '매의 단 · 빛의 매 페무토', 'SSR', 5, array['tactician','caster'], 525, 148, 132, '공간 왜곡 · 절대 카리스마', 'infinity_barrier', '개막 공간 왜곡 배리어(2회 무효) 및 적 진영 중력 붕괴 타격', 136, '🦅', 2),
  ('bk_skull', 'berserk', '해골기사', '환수의 검 · 천년의 숙적', 'SR', 4, array['swordsman','vanguard'], 490, 132, 118, '환수의 검 공간 절단', 'flash_assassin', '차원의 틈을 갈라 적 후열 핵심 표적에게 기습 참격', 128, '💀', 3),
  ('bk_zodd', 'berserk', '불사신 조드', '전장의 사도 노스페라투', 'SR', 4, array['vanguard','brawler'], 545, 130, 108, '사도 각성 야수 난투', 'titan_rampage', '불사신의 재생 체력으로 전열을 압도하며 피격 시 맹렬히 반격', 128, '🐂', 4),
  ('bk_serpico', 'berserk', '세르피코', '실페의 검과 망토', 'R', 3, array['swordsman','tactician'], 385, 112, 126, '바람의 정령 참격', 'copy_counter', '가벼운 바람 망토로 공격을 흘리고 빈틈을 찌르는 역습', 116, '🍃', 5),
  ('bk_farnese', 'berserk', '파르네제', '은제 단검과 사방 수호진', 'R', 3, array['support','caster'], 400, 92, 102, '사방 정령의 수호진', 'iron_fortress', '아군 전열에 수호 결계를 펼쳐 받는 피해를 경감', 118, '🕯️', 6),
  ('bk_grunbeld', 'berserk', '그룬벨드', '화룡의 수정 장갑', 'R', 3, array['vanguard'], 505, 98, 86, '강옥 화룡의 방패', 'iron_fortress', '단단한 수정 비늘 보호막으로 아군 앞열을 지키는 중장갑', 120, '🐉', 7),
  ('bk_schierke', 'berserk', '시르케', '숲의 견습 마녀', 'N', 2, array['caster','support'], 315, 96, 104, '사대정령 소환 화차', 'meteor_aoe', '정령 마법으로 적 다수를 타격하는 가성비 광역 술사', 108, '🧙‍♀️', 8),
  ('bk_casca', 'berserk', '캐스커', '매의 단 천인장', 'N', 2, array['swordsman','tactician'], 340, 90, 112, '매의 단 선봉 지휘', 'resonance_strike', '날렵한 연계 검술로 적 2인을 견제하고 아군 속도 보조', 105, '⚔️', 9),
  ('bk_puck', 'berserk', '퍽', '엘프의 인광 가루', 'N', 1, array['support'], 255, 68, 110, '엘프 가루 응급 치유', 'healing_blossom', '상처 입은 전사를 매 턴 보살피는 1코스트 요정 파트너', 102, '✨', 10),

  -- 7. 드래곤볼 (10)
  ('db_goku', 'dragonball', '손오공', '무의식의 극의', 'SSR', 5, array['brawler'], 560, 156, 134, '무의식의 극의 · 신 에네르기파', 'super_awakening', '매 라운드 초각성으로 공·속이 치솟고 위기 시 극의 각성 폭발', 145, '🐉', 1),
  ('db_frieza', 'dragonball', '프리저', '우주의 제왕 블랙/골든', 'SSR', 5, array['caster','tactician'], 535, 154, 128, '슈퍼노바 · 데스 빔', 'conqueror_haki', '개막 제왕의 공포로 적 전체 약화 및 빈사 적 무자비 처형타', 140, '🪐', 2),
  ('db_vegeta', 'dragonball', '베지터', '사이어인의 긍지 자의식의 극의', 'SR', 4, array['brawler','caster'], 485, 140, 120, '파이널 플래시', 'berserker_rage', '맞을수록 투지가 타올라 공격력이 상승하며 자존심으로 1회 버팀', 130, '👑', 3),
  ('db_gohan', 'dragonball', '손오반', '비스트 각성 마관광살포', 'SR', 4, array['brawler','caster'], 470, 136, 122, '비스트 마관광살포', 'plus_ultra_smash', '아군이 위기에 처하면 분노가 폭발해 보호막 지원 및 220% 관통포', 132, '⚡', 4),
  ('db_piccolo', 'dragonball', '피콜로', '오렌지 나메크의 지략', 'R', 3, array['vanguard','tactician'], 465, 102, 104, '오렌지 거대화 수호', 'iron_fortress', '재생력과 단단한 가드로 동료를 대신해 충격을 흡수', 120, '🟢', 5),
  ('db_trunks', 'dragonball', '미래 트랭크스', '희망의 소드 오브 호프', 'R', 3, array['swordsman'], 405, 118, 122, '샤이닝 슬래시', 'giant_slayer', '강대한 적을 일격에 베어 넘기는 연속 기공 검술', 118, '🗡️', 6),
  ('db_buu', 'dragonball', '마인 부우', '무한 재생의 마인', 'R', 3, array['vanguard','caster'], 490, 104, 96, '초재생 · 과자 광선', 'titan_rampage', '풍부한 체력으로 전열을 버티며 피격 시 탄력 반격', 118, '🍬', 7),
  ('db_18', 'dragonball', '인조인간 18호', '무한 에너지 영구기관', 'N', 2, array['brawler'], 350, 94, 114, '기원참 연속 기탄', 'resonance_strike', '지치지 않는 무한 동력으로 전·후열 2인 동시 타격', 106, '♾️', 8),
  ('db_roshi', 'dragonball', '무천도사', '거북선류 만국경천장', 'N', 2, array['caster','tactician'], 330, 88, 100, '만국경천장 · 마봉파', 'quirk_erase', '노련한 마봉파로 적 에이스의 기세를 봉인', 106, '🐢', 9),
  ('db_krillin', 'dragonball', '크리링', '태양권 · 지구인 최강', 'N', 1, array['support','tactician'], 260, 74, 106, '태양권 엄호 · 동료 각성', 'undying_rider', '전열 엄호 후 쓰러질 때 아군 전체의 분노(공·속 +25%)를 폭발시킴', 110, '☀️', 10),

  -- 8. 원펀맨 (10)
  ('opm_saitama', 'opm', '사이타마', '취미로 히어로를 하는 사람', 'SSR', 5, array['brawler'], 620, 175, 95, '진심 시리즈 · 진심 펀치', 'late_one_punch', '첫 2턴은 느긋하게 지각 대기(피해 감면) 후 3턴부터 압도적 원펀치 강타', 165, '👊', 1),
  ('opm_garou', 'opm', '가로우', '유수암쇄권 · 괴인화 극치', 'SSR', 5, array['brawler','tactician'], 540, 152, 136, '교살아살권 · 유수 반사', 'copy_counter', '적의 공격을 유수암쇄권으로 흘려내고 위력을 배가해 되돌려줌', 140, '🐺', 2),
  ('opm_tatsumaki', 'opm', '타츠마키', '전율의 타츠마키 S급 2위', 'SR', 4, array['caster'], 430, 144, 126, '초능력 운석 염동 폭격', 'meteor_aoe', '개막 염동 배리어 및 2턴마다 적 진영 전체를 짓누르는 광역 폭격', 132, '🌪️', 3),
  ('opm_boros', 'opm', '보로스', '전 우주의 패자 메테오릭 버스트', 'SR', 4, array['brawler','caster'], 495, 142, 124, '붕성포효포', 'eight_gates_burst', '생명력을 불태워 폭발적 속도와 파괴력으로 적 전열을 분쇄', 132, '☄️', 4),
  ('opm_genos', 'opm', '제노스', '사이보그 소각포 풀파워', 'R', 3, array['caster','brawler'], 395, 118, 120, '나선 소각포', 'meteor_aoe', '고화력 소각포로 적 다수에게 직선 화염 포격', 118, '🤖', 5),
  ('opm_bang', 'opm', '실버팽', '유수암쇄권의 달인 S급 3위', 'R', 3, array['brawler','vanguard'], 430, 108, 116, '유수암쇄권 오의', 'copy_counter', '노련한 무술로 적 공격을 받아넘기며 안정적 카운터', 116, '🌊', 6),
  ('opm_sonic', 'opm', '음속의 소닉', '최속의 닌자 풍인각', 'R', 3, array['swordsman','tactician'], 375, 114, 138, '십영장 · 음속 기습', 'flash_assassin', '전장 최고 속도로 적 최후열 서포터·딜러를 개막 기습', 118, '💨', 7),
  ('opm_atomic', 'opm', '아토믹 사무라이', 'S급 4위 아토믹 슬래시', 'N', 2, array['swordsman'], 335, 98, 110, '아토믹 슬래시', 'giant_slayer', '찰나의 발도로 거대 체력 적을 잘게 베어냄', 108, '⚔️', 8),
  ('opm_metalbat', 'opm', '금속배트', '기합의 무한 투지', 'N', 2, array['vanguard','brawler'], 380, 92, 98, '기합 충전 풀스윙', 'berserker_rage', '체력이 깎일수록 기합으로 강해지는 가성비 2코스트 선봉장', 110, '🏏', 9),
  ('opm_mumen', 'opm', '무면허 라이더', '정의의 자전거 C급 1위', 'N', 1, array['vanguard','support'], 295, 62, 96, '정의의 태클 · 굴하지 않는 마음', 'undying_rider', '온몸으로 앞열을 막고 쓰러질 때 히어로 동료 전원의 투지를 깨움', 112, '🚲', 10),

  -- 9. 귀멸의 칼날 (10)
  ('ds_tanjiro', 'demonslayer', '카마도 탄지로', '히노카미 카구라 · 내비치는 세계', 'SSR', 5, array['swordsman'], 545, 152, 130, '히노카미 카구라 13형 · 원무일섬', 'super_awakening', '호흡이 이어질수록 검격이 빨라지며 위기 시 반점 각성 연격', 140, '☀️', 1),
  ('ds_muzan', 'demonslayer', '키부츠지 무잔', '혈귀의 시조 흑혈지극', 'SSR', 5, array['caster','brawler'], 585, 150, 124, '흑혈지극 · 충격파 난타', 'malevolent_cleave', '2턴마다 전방위 촉수 참격으로 적 전체를 베고 출혈 흡수', 138, '🩸', 2),
  ('ds_rengoku', 'demonslayer', '렌고쿠 쿄쥬로', '염주 · 마음을 불태워라', 'SR', 4, array['swordsman','vanguard'], 480, 138, 120, '화염의 호흡 오의 · 연옥', 'plus_ultra_smash', '동료가 위험할 때 화염 방벽으로 지키고 220% 연옥 돌진 일격', 132, '🔥', 3),
  ('ds_akaza', 'demonslayer', '아카자', '상현 3 · 파괴살 나침', 'SR', 4, array['brawler'], 475, 136, 128, '파괴살 · 종식 청은난잔광', 'giant_slayer', '강자의 투기를 감지해 고체력 에이스에게 연속 격투 콤보', 128, '❄️', 4),
  ('ds_giyu', 'demonslayer', '토미오카 기유', '수주 · 제11형 잔잔한 물결', 'R', 3, array['swordsman','vanguard'], 425, 108, 118, '물의 호흡 11형 · 잔잔한 물결', 'copy_counter', '적의 맹공을 고요한 수면처럼 흘려내고 예리하게 반격', 118, '🌊', 5),
  ('ds_shinobu', 'demonslayer', '코쵸우 시노부', '충주 · 등꽃 독 자돌', 'R', 3, array['tactician','support'], 370, 106, 132, '벌레의 호흡 · 나비의 춤', 'decay_erosion', '민첩한 찌르기로 보호막을 무시하고 등꽃 맹독(취약) 주입', 116, '🦋', 6),
  ('ds_tengen', 'demonslayer', '우즈이 텐겐', '음주 · 화려한 악보 완성', 'R', 3, array['swordsman','tactician'], 430, 112, 124, '소리의 호흡 · 명현주주', 'resonance_strike', '폭약 쌍검으로 전·후열을 화려하게 폭발시키고 아군 템포 가속', 116, '🎵', 7),
  ('ds_nezuko', 'demonslayer', '카마도 네즈코', '폭혈 · 해를 극복한 혈귀', 'N', 2, array['support','brawler'], 355, 86, 104, '혈귀술 폭혈 정화', 'healing_blossom', '폭혈 불꽃으로 아군을 치유하고 약화 효과를 씻어냄', 108, '🎋', 8),
  ('ds_zenitsu', 'demonslayer', '아가츠마 젠이츠', '번개의 호흡 벽력일섬 신속', 'N', 2, array['swordsman'], 315, 98, 134, '벽력일섬 · 육연', 'flash_assassin', '개막 번개 같은 발도로 적 최후열을 단숨에 베어냄', 110, '⚡', 9),
  ('ds_inosuke', 'demonslayer', '하시비라 이노스케', '짐승의 호흡 저돌맹진', 'N', 1, array['swordsman','brawler'], 275, 80, 106, '저돌맹진 쌍검 난무', 'eight_gates_burst', '1코스트 이상의 화력으로 앞뒤 안 가리고 몰아치는 쌍검 돌격', 100, '🐗', 10),

  -- 10. 나의 히어로 아카데미아 (10)
  ('mha_allmight', 'mha', '올마이트', '평화의 상징 원 포 올', 'SSR', 5, array['brawler','vanguard'], 585, 158, 124, '유나이티드 스테이츠 오브 스매시', 'plus_ultra_smash', '위기에 빠진 아군을 즉시 수호하고 220% 플러스 울트라 결정타 작렬', 148, '🦅', 1),
  ('mha_shigaraki', 'mha', '시가라키 토무라', '붕괴 각성 · 올 포 원 계승', 'SSR', 5, array['caster','tactician'], 545, 154, 126, '전방위 연쇄 붕괴', 'decay_erosion', '적 보호막을 흔적 없이 붕괴시키고 강력한 방어 침식 확산', 142, '🖐️', 2),
  ('mha_deku', 'mha', '미도리야 이즈쿠', '원 포 올 풀 카울 · 다중 개성', 'SR', 4, array['brawler','tactician'], 465, 138, 130, '기어 시프트 · 디트로이트 스매시', 'super_awakening', '변속과 발경으로 매 라운드 가속하며 한계를 넘는 스매시 연타', 132, '💚', 3),
  ('mha_bakugo', 'mha', '바쿠고 카츠키', '대폭살신 다이너마이트', 'SR', 4, array['brawler','caster'], 450, 140, 132, '하우저 임팩트 · 클러스터 폭파', 'eight_gates_burst', '클러스터 연속 폭발로 초고속 기동 및 폭발적 연쇄 화력', 130, '💥', 4),
  ('mha_todoroki', 'mha', '토도로키 쇼토', '반냉반열 인화 동결', 'R', 3, array['caster'], 415, 114, 114, '혁작열권 · 빙벽 광역파', 'meteor_aoe', '냉기와 화염을 교차해 적 다수를 타격하고 전열 열기를 제어', 118, '❄️', 5),
  ('mha_endeavor', 'mha', '엔데버', 'No.1 히어로 헬플레임', 'R', 3, array['caster','brawler'], 435, 118, 110, '프로미넌스 번', 'giant_slayer', '초고열 화염 광선으로 적 거대 탱커의 방어를 녹여버림', 118, '🔥', 6),
  ('mha_dabi', 'mha', '다비', '창염의 업화 크레메이션', 'R', 3, array['caster'], 380, 124, 116, '창염 지옥거미', 'malevolent_cleave', '자신의 열기를 한계까지 끌어올려 적 전체에 푸른 화염 방사', 120, '🔵', 7),
  ('mha_aizawa', 'mha', '아이자와 쇼타', '이레이저 헤드 말소', 'N', 2, array['tactician','support'], 335, 86, 116, '개성 말소 · 포박천', 'quirk_erase', '적 최고 에이스의 스킬·개성을 말소시키는 최고의 2코스트 조커', 112, '🧣', 8),
  ('mha_hawks', 'mha', '호크스', '강철 날개 너무 빠른 남자', 'N', 2, array['tactician','swordsman'], 320, 94, 136, '강익의 초고속 깃털 검격', 'flash_assassin', '눈보다 빠른 속도로 적 후열을 찌르고 아군 기동을 보조', 108, '🪶', 9),
  ('mha_uraraka', 'mha', '우라라카 오차코', '제로 그래비티 구원', 'N', 1, array['support'], 270, 70, 104, '무중력 부유 엄호', 'shadow_summon', '아군 전체에 가벼운 무중력 보호막과 회피·치명 보조 부여', 100, '🪐', 10)
on conflict (id) do update
  set series_id = excluded.series_id,
      name = excluded.name,
      title = excluded.title,
      rarity = excluded.rarity,
      cost = excluded.cost,
      classes = excluded.classes,
      base_hp = excluded.base_hp,
      base_atk = excluded.base_atk,
      base_spd = excluded.base_spd,
      skill_name = excluded.skill_name,
      skill_key = excluded.skill_key,
      skill_desc = excluded.skill_desc,
      skill_param = excluded.skill_param,
      emblem = excluded.emblem,
      sort_order = excluded.sort_order,
      updated_at = now();
