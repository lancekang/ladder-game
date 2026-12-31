-- ============================================================================
-- DFLUID ARCADE: All-Star Deck Arena v2 Overhaul
-- ============================================================================
-- Additive migration preserving all 30 worlds, 1,050 cards (incl. custom
-- Master Storage image_path), accessories, and existing user progression.
--
-- Changes:
-- 1. deck_cards.character_key (+ backfill & index) for duplicate-character rule
-- 2. user_deck_presets table (3 tactical presets per user, Zero-Anon RLS)
-- 3. deck_battles.battle_replay & deck_battles.season_ym (+ index)
-- 4. private.compute_deck_power_score (synced 1:1 with client estimateDeckPower)
-- 5. public.get_arena_coworker_decks (compact snapshot RPC, eliminates full scan)
-- 6. save_user_deck / set_deck_accessories / save_user_deck_preset (UR<=1, unique char)
-- 7. claim_and_open_pack (equalized world drop, KST daily pickup boost, multi-open, SR+ buff)
-- 8. claim_all_arena_missions (one-click batch mission claim RPC)
-- 9. record_async_deck_battle (anti-abuse seed/sparring checks & replay persistence)
-- ============================================================================

-- 1. deck_cards.character_key
alter table public.deck_cards
  add column if not exists character_key text;

update public.deck_cards
   set character_key = series_id || ':' || trim(regexp_replace(name, '\s*\([^)]+\)\s*$', ''))
 where character_key is null;

create index if not exists deck_cards_character_key_idx
  on public.deck_cards (character_key);

-- 2. user_deck_presets (max 3 presets per user, strictly private to owner)
create table if not exists public.user_deck_presets (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  preset_slot smallint not null check (preset_slot between 1 and 3),
  deck_name text not null default '전술 프리셋' check (char_length(trim(deck_name)) between 1 and 24),
  slot_card_ids text[] not null check (cardinality(slot_card_ids) = 5),
  equipped_accessory_ids text[] not null default '{}'::text[] check (cardinality(equipped_accessory_ids) <= 2),
  total_cost integer not null check (total_cost between 5 and 15),
  power_score integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, preset_slot)
);

alter table public.user_deck_presets enable row level security;
revoke all on public.user_deck_presets from public, anon;
grant select on public.user_deck_presets to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'public'
       and tablename = 'user_deck_presets'
       and policyname = 'user_deck_presets_select_own'
  ) then
    create policy "user_deck_presets_select_own" on public.user_deck_presets
      for select to authenticated
      using ((select private.is_authenticated_dfluid()) and user_id = (select auth.uid()));
  end if;
end;
$$;

-- 3. deck_battles replay & monthly KST season columns
alter table public.deck_battles
  add column if not exists battle_replay jsonb;

alter table public.deck_battles
  add column if not exists season_ym text not null default to_char((now() at time zone 'Asia/Seoul'), 'YYYY-MM');

create index if not exists deck_battles_season_idx
  on public.deck_battles (season_ym, is_ranked, created_at desc);

-- 4. Unified deck power score helper (synced 1:1 with TS estimateDeckPower)
create or replace function private.compute_deck_power_score(
  p_user_id uuid,
  p_slot_card_ids text[],
  p_accessory_ids text[] default '{}'::text[]
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_base integer := 0;
  v_series_bonus integer := 0;
  v_class_bonus integer := 0;
  v_acc_bonus integer := 0;
begin
  if p_slot_card_ids is null or cardinality(p_slot_card_ids) = 0 then
    return 0;
  end if;

  -- Card base stats * star multiplier (+5% per star) + foil bonus (+18)
  select coalesce(
    sum(
      round(
        (c.base_hp + c.base_atk * 3 + c.base_spd * 2)::numeric *
        (1.0 + (least(5, greatest(1, coalesce(uc.stars, 1))) - 1) * 0.05)
      )::integer
      + case when coalesce(uc.has_foil, false) then 18 else 0 end
    ),
    0
  )
  into v_base
  from unnest(p_slot_card_ids) as slot_id
  join public.deck_cards c on c.id = slot_id
  left join public.user_cards uc on uc.user_id = p_user_id and uc.card_id = c.id;

  -- Series synergy bonus: 2/3/5 -> T1/T2/T3 * 85
  select coalesce(
    sum(
      case
        when cnt >= 5 then 3
        when cnt >= 3 then 2
        when cnt >= 2 then 1
        else 0
      end * 85
    ),
    0
  )
  into v_series_bonus
  from (
    select c.series_id, count(*)::integer as cnt
      from unnest(p_slot_card_ids) as slot_id
      join public.deck_cards c on c.id = slot_id
     group by c.series_id
  ) s;

  -- Class synergy bonus: tier * 65
  select coalesce(
    sum(
      case
        when cls in ('swordsman', 'brawler', 'caster') then
          case when cnt >= 5 then 3 when cnt >= 4 then 2 when cnt >= 2 then 1 else 0 end
        when cls in ('vanguard', 'tactician') then
          case when cnt >= 4 then 3 when cnt >= 3 then 2 when cnt >= 2 then 1 else 0 end
        when cls = 'support' then
          case when cnt >= 3 then 2 when cnt >= 2 then 1 else 0 end
        else 0
      end * 65
    ),
    0
  )
  into v_class_bonus
  from (
    select cls, count(*)::integer as cnt
      from unnest(p_slot_card_ids) as slot_id
      join public.deck_cards c on c.id = slot_id
      cross join lateral unnest(c.classes) as cls
     group by cls
  ) cl;

  -- Accessory bonus: tierScore * (1 + (stars - 1) * 0.15)
  if p_accessory_ids is not null and cardinality(p_accessory_ids) > 0 then
    select coalesce(
      sum(
        round(
          (case a.rarity
            when 'SSR' then 180
            when 'SR' then 130
            when 'R' then 90
            else 55
          end)::numeric *
          (1.0 + (least(5, greatest(1, coalesce(ua.stars, 1))) - 1) * 0.15)
        )::integer
      ),
      0
    )
    into v_acc_bonus
    from unnest(p_accessory_ids) as aid
    join public.deck_accessories a on a.id = aid
    join public.user_accessories ua on ua.user_id = p_user_id and ua.accessory_id = a.id;
  end if;

  return v_base + v_series_bonus + v_class_bonus + v_acc_bonus;
end;
$$;

revoke all on function private.compute_deck_power_score(uuid, text[], text[]) from public, anon, authenticated;

-- Backfill existing saved decks' power_score with unified formula
update public.user_decks d
   set power_score = private.compute_deck_power_score(
     d.user_id,
     d.slot_card_ids,
     coalesce(d.equipped_accessory_ids, '{}'::text[])
   );

-- 5. Compact coworker decks + equipped snapshots RPC (replaces full-table user_cards scan)
create or replace function public.get_arena_coworker_decks()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_decks jsonb := '[]'::jsonb;
  v_cards jsonb := '{}'::jsonb;
  v_accs jsonb := '{}'::jsonb;
begin
  if (select auth.uid()) is null or not (select private.is_authenticated_dfluid()) then
    raise exception '사내 메일(@dfluid.kr) 로그인이 필요합니다.' using errcode = '42501';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'userId', d.user_id,
        'displayName', coalesce(sm.name, p.display_name, '구성원'),
        'squadId', sm.squad_id,
        'squadName', sq.name,
        'deckName', d.deck_name,
        'slotCardIds', d.slot_card_ids,
        'equippedAccessoryIds', coalesce(d.equipped_accessory_ids, '{}'::text[]),
        'totalCost', d.total_cost,
        'powerScore', d.power_score,
        'rating', coalesce(st.rating, 1000),
        'wins', coalesce(st.wins, 0),
        'losses', coalesce(st.losses, 0),
        'defenseWins', coalesce(st.defense_wins, 0),
        'defenseLosses', coalesce(st.defense_losses, 0),
        'updatedAt', d.updated_at
      )
      order by coalesce(st.rating, 1000) desc, d.power_score desc, d.updated_at desc
    ),
    '[]'::jsonb
  )
  into v_decks
  from public.user_decks d
  left join public.profiles p on p.user_id = d.user_id
  left join public.squad_members sm on sm.id = p.member_id
  left join public.squads sq on sq.id = sm.squad_id
  left join public.user_card_stats st on st.user_id = d.user_id
  where cardinality(d.slot_card_ids) = 5;

  select coalesce(jsonb_object_agg(user_id::text, card_map), '{}'::jsonb)
    into v_cards
    from (
      select
        uc.user_id,
        jsonb_object_agg(
          uc.card_id,
          jsonb_build_object(
            'cardId', uc.card_id,
            'quantity', uc.quantity,
            'stars', uc.stars,
            'hasFoil', uc.has_foil
          )
        ) as card_map
      from public.user_decks d
      join public.user_cards uc
        on uc.user_id = d.user_id
       and uc.card_id = any(d.slot_card_ids)
      group by uc.user_id
    ) sub;

  select coalesce(jsonb_object_agg(user_id::text, acc_map), '{}'::jsonb)
    into v_accs
    from (
      select
        ua.user_id,
        jsonb_object_agg(
          ua.accessory_id,
          jsonb_build_object(
            'accessoryId', ua.accessory_id,
            'quantity', ua.quantity,
            'stars', ua.stars
          )
        ) as acc_map
      from public.user_decks d
      join public.user_accessories ua
        on ua.user_id = d.user_id
       and ua.accessory_id = any(coalesce(d.equipped_accessory_ids, '{}'::text[]))
      group by ua.user_id
    ) sub;

  return jsonb_build_object(
    'decks', v_decks,
    'cardProgress', v_cards,
    'accessoryProgress', v_accs
  );
end;
$$;

revoke all on function public.get_arena_coworker_decks() from public, anon, authenticated;
grant execute on function public.get_arena_coworker_decks() to authenticated;

-- 6. Strengthen deck save rules (unique character_key, max 1 UR, unified power_score)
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
  v_distinct_char_count integer;
  v_ur_count integer;
  v_total_cost integer;
  v_existing_accs text[] := '{}'::text[];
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

  select
    count(*),
    count(distinct coalesce(c.character_key, c.series_id || ':' || trim(regexp_replace(c.name, '\s*\([^)]+\)\s*$', '')))),
    count(*) filter (where c.rarity = 'UR'),
    coalesce(sum(c.cost), 0)
  into v_owned_count, v_distinct_char_count, v_ur_count, v_total_cost
  from unnest(p_slot_card_ids) as slot_id
  join public.deck_cards c on c.id = slot_id
  join public.user_cards uc on uc.user_id = v_uid and uc.card_id = c.id;

  if v_owned_count <> 5 then
    raise exception '보유하지 않은 카드가 포함되어 있어요.' using errcode = '22023';
  end if;

  if v_distinct_char_count <> 5 then
    raise exception '같은 캐릭터의 다른 버전(각성·폼 체인지)은 한 덱에 동시에 배치할 수 없어요.' using errcode = '22023';
  end if;

  if v_ur_count > 1 then
    raise exception 'UR 신화 등급 에이스는 한 덱에 최대 1장까지만 편성할 수 있어요.' using errcode = '22023';
  end if;

  if v_total_cost > 15 then
    raise exception '덱 총 코스트가 15를 초과했어요. (현재 %코스트)', v_total_cost using errcode = '22023';
  end if;

  select coalesce(d.equipped_accessory_ids, '{}'::text[])
    into v_existing_accs
    from public.user_decks d
   where d.user_id = v_uid;

  v_power := private.compute_deck_power_score(v_uid, p_slot_card_ids, coalesce(v_existing_accs, '{}'::text[]));

  insert into public.user_card_stats (user_id)
  values (v_uid)
  on conflict (user_id) do nothing;

  insert into public.user_decks (user_id, deck_name, slot_card_ids, equipped_accessory_ids, total_cost, power_score, updated_at)
  values (v_uid, v_clean_name, p_slot_card_ids, coalesce(v_existing_accs, '{}'::text[]), v_total_cost, v_power, now())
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

-- Update set_deck_accessories to also refresh power_score
create or replace function public.set_deck_accessories(p_accessory_ids text[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_clean text[] := coalesce(p_accessory_ids, '{}'::text[]);
  v_distinct_count integer;
  v_owned_count integer;
  v_slots text[];
  v_power integer;
begin
  if v_uid is null or not (select private.is_authenticated_dfluid()) then
    raise exception '사내 메일(@dfluid.kr) 로그인이 필요합니다.' using errcode = '42501';
  end if;

  select d.slot_card_ids
    into v_slots
    from public.user_decks d
   where d.user_id = v_uid
   for update;

  if v_slots is null then
    raise exception '먼저 대표 5인 덱을 저장해 주세요.' using errcode = '22023';
  end if;

  if cardinality(v_clean) > 2 then
    raise exception '악세서리는 최대 2개까지 장착할 수 있어요.' using errcode = '22023';
  end if;

  select count(distinct x) into v_distinct_count from unnest(v_clean) as x;
  if v_distinct_count <> cardinality(v_clean) then
    raise exception '같은 악세서리를 중복 장착할 수 없어요.' using errcode = '22023';
  end if;

  if cardinality(v_clean) > 0 then
    select count(*) into v_owned_count
      from unnest(v_clean) as aid
      join public.user_accessories ua
        on ua.user_id = v_uid and ua.accessory_id = aid;
    if v_owned_count <> cardinality(v_clean) then
      raise exception '보유하지 않은 악세서리가 포함되어 있어요.' using errcode = '22023';
    end if;
  end if;

  v_power := private.compute_deck_power_score(v_uid, v_slots, v_clean);

  update public.user_decks
     set equipped_accessory_ids = v_clean,
         power_score = v_power,
         updated_at = now()
   where user_id = v_uid;

  return jsonb_build_object(
    'equippedAccessoryIds', v_clean,
    'powerScore', v_power
  );
end;
$$;

revoke all on function public.set_deck_accessories(text[]) from public, anon, authenticated;
grant execute on function public.set_deck_accessories(text[]) to authenticated;

-- Save a tactical deck preset (slot 1..3)
create or replace function public.save_user_deck_preset(
  p_preset_slot integer,
  p_deck_name text,
  p_slot_card_ids text[],
  p_accessory_ids text[] default '{}'::text[]
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_clean_name text := coalesce(nullif(trim(p_deck_name), ''), '전술 프리셋 ' || p_preset_slot);
  v_clean_accs text[] := coalesce(p_accessory_ids, '{}'::text[]);
  v_distinct_count integer;
  v_owned_count integer;
  v_distinct_char_count integer;
  v_ur_count integer;
  v_total_cost integer;
  v_acc_distinct integer;
  v_acc_owned integer;
  v_power integer;
begin
  if v_uid is null or not (select private.is_authenticated_dfluid()) then
    raise exception '사내 메일(@dfluid.kr) 로그인이 필요합니다.' using errcode = '42501';
  end if;

  if p_preset_slot is null or p_preset_slot not between 1 and 3 then
    raise exception '프리셋 슬롯은 1~3번만 사용할 수 있어요.' using errcode = '22023';
  end if;

  if char_length(v_clean_name) > 24 then
    v_clean_name := left(v_clean_name, 24);
  end if;

  if p_slot_card_ids is null or cardinality(p_slot_card_ids) <> 5 then
    raise exception '프리셋은 정확히 5장의 카드로 편성해야 해요.' using errcode = '22023';
  end if;

  select count(distinct x) into v_distinct_count from unnest(p_slot_card_ids) as x;
  if v_distinct_count <> 5 then
    raise exception '같은 카드를 중복해서 배치할 수 없어요.' using errcode = '22023';
  end if;

  select
    count(*),
    count(distinct coalesce(c.character_key, c.series_id || ':' || trim(regexp_replace(c.name, '\s*\([^)]+\)\s*$', '')))),
    count(*) filter (where c.rarity = 'UR'),
    coalesce(sum(c.cost), 0)
  into v_owned_count, v_distinct_char_count, v_ur_count, v_total_cost
  from unnest(p_slot_card_ids) as slot_id
  join public.deck_cards c on c.id = slot_id
  join public.user_cards uc on uc.user_id = v_uid and uc.card_id = c.id;

  if v_owned_count <> 5 then
    raise exception '보유하지 않은 카드가 포함되어 있어요.' using errcode = '22023';
  end if;

  if v_distinct_char_count <> 5 then
    raise exception '같은 캐릭터의 다른 버전(각성·폼 체인지)은 한 덱에 동시에 배치할 수 없어요.' using errcode = '22023';
  end if;

  if v_ur_count > 1 then
    raise exception 'UR 신화 등급 에이스는 한 덱에 최대 1장까지만 편성할 수 있어요.' using errcode = '22023';
  end if;

  if v_total_cost > 15 then
    raise exception '덱 총 코스트가 15를 초과했어요. (현재 %코스트)', v_total_cost using errcode = '22023';
  end if;

  if cardinality(v_clean_accs) > 2 then
    raise exception '악세서리는 최대 2개까지 장착할 수 있어요.' using errcode = '22023';
  end if;

  select count(distinct x) into v_acc_distinct from unnest(v_clean_accs) as x;
  if v_acc_distinct <> cardinality(v_clean_accs) then
    raise exception '같은 악세서리를 중복 장착할 수 없어요.' using errcode = '22023';
  end if;

  if cardinality(v_clean_accs) > 0 then
    select count(*) into v_acc_owned
      from unnest(v_clean_accs) as aid
      join public.user_accessories ua on ua.user_id = v_uid and ua.accessory_id = aid;
    if v_acc_owned <> cardinality(v_clean_accs) then
      raise exception '보유하지 않은 악세서리가 포함되어 있어요.' using errcode = '22023';
    end if;
  end if;

  v_power := private.compute_deck_power_score(v_uid, p_slot_card_ids, v_clean_accs);

  insert into public.user_deck_presets (
    user_id, preset_slot, deck_name, slot_card_ids, equipped_accessory_ids, total_cost, power_score, updated_at
  )
  values (v_uid, p_preset_slot::smallint, v_clean_name, p_slot_card_ids, v_clean_accs, v_total_cost, v_power, now())
  on conflict (user_id, preset_slot) do update
    set deck_name = excluded.deck_name,
        slot_card_ids = excluded.slot_card_ids,
        equipped_accessory_ids = excluded.equipped_accessory_ids,
        total_cost = excluded.total_cost,
        power_score = excluded.power_score,
        updated_at = now();

  return jsonb_build_object(
    'presetSlot', p_preset_slot,
    'deckName', v_clean_name,
    'slotCardIds', p_slot_card_ids,
    'equippedAccessoryIds', v_clean_accs,
    'totalCost', v_total_cost,
    'powerScore', v_power
  );
end;
$$;

revoke all on function public.save_user_deck_preset(integer, text, text[], text[]) from public, anon, authenticated;
grant execute on function public.save_user_deck_preset(integer, text, text[], text[]) to authenticated;

-- 7. Upgraded claim_and_open_pack (zero-DROP: 3-arg body + 1-arg compatibility wrapper)
create or replace function public.claim_and_open_pack(
  p_source text,
  p_count integer,
  p_pickup_boost boolean
)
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
  v_pack_count integer := 1;
  v_cards_per_pack integer := 3;
  v_series_all text[];
  v_series_len integer := 0;
  v_day_idx integer := 0;
  v_pickup_series text[] := '{}'::text[];
  v_p integer;
  v_slot integer;
  v_roll numeric;
  v_target_rarity text;
  v_target_series text;
  v_picked_id text;
  v_is_foil boolean;
  v_pack_drawn jsonb;
  v_all_drawn jsonb := '[]'::jsonb;
  v_item jsonb;
begin
  if v_uid is null or not (select private.is_authenticated_dfluid()) then
    raise exception '사내 메일(@dfluid.kr) 로그인이 필요합니다.' using errcode = '42501';
  end if;

  if p_source not in ('starter', 'daily_checkin', 'arcade_play_1', 'arcade_play_2', 'ticket_standard', 'ticket_premium') then
    raise exception '잘못된 팩 수령 경로입니다.' using errcode = '22023';
  end if;

  if p_source in ('ticket_standard', 'ticket_premium') then
    v_pack_count := least(5, greatest(1, coalesce(p_count, 1)));
  else
    v_pack_count := 1;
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
    v_cards_per_pack := 10;
  elsif p_source = 'ticket_standard' then
    if v_stats.pack_tickets < v_pack_count then
      raise exception '일반 팩 티켓이 부족해요. (필요: % / 보유: %)', v_pack_count, v_stats.pack_tickets using errcode = '22023';
    end if;
    update public.user_card_stats
       set pack_tickets = pack_tickets - v_pack_count,
           updated_at = now()
     where user_id = v_uid;
  elsif p_source = 'ticket_premium' then
    if v_stats.premium_tickets < v_pack_count then
      raise exception 'SR+ 프리미엄 티켓이 부족해요. (필요: % / 보유: %)', v_pack_count, v_stats.premium_tickets using errcode = '22023';
    end if;
    update public.user_card_stats
       set premium_tickets = premium_tickets - v_pack_count,
           updated_at = now()
     where user_id = v_uid;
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

  -- Build deterministic KST daily 3-world pickup rotation (matches TS getDailyPickupSeries)
  select coalesce(array_agg(s.id order by s.sort_order asc, s.id asc), '{}'::text[])
    into v_series_all
    from public.deck_series s;
  v_series_len := coalesce(cardinality(v_series_all), 0);
  if v_series_len > 0 then
    v_day_idx := greatest(0, (v_today - date '2026-01-01'));
    v_pickup_series := array[
      v_series_all[((v_day_idx * 3) % v_series_len) + 1],
      v_series_all[((v_day_idx * 3 + 1) % v_series_len) + 1],
      v_series_all[((v_day_idx * 3 + 2) % v_series_len) + 1]
    ];
  end if;

  for v_p in 1..v_pack_count loop
    v_pack_drawn := '[]'::jsonb;

    for v_slot in 1..v_cards_per_pack loop
      v_picked_id := null;
      v_target_series := null;
      v_is_foil := (random() < case when p_source = 'ticket_premium' then 0.10 else 0.05 end);

      if p_source = 'starter' and v_slot = 1 then
        v_target_rarity := 'SR';
      elsif p_source = 'starter' and v_slot between 2 and 6 then
        select c.id into v_picked_id
          from public.deck_cards c
         where c.rarity = 'N'
           and c.cost in (1, 2)
         order by random()
         limit 1;
      elsif p_source = 'ticket_premium' then
        v_roll := random();
        if v_slot = 3 then
          -- Climax slot: 100% SR+ (UR 3% / SSR 12% / SR 85%)
          if v_roll < 0.03 then v_target_rarity := 'UR';
          elsif v_roll < 0.15 then v_target_rarity := 'SSR';
          else v_target_rarity := 'SR';
          end if;
        else
          -- Slots 1-2: 100% R+ (UR 1.6% / SSR 6.4% / SR 27% / R 65%)
          if v_roll < 0.016 then v_target_rarity := 'UR';
          elsif v_roll < 0.080 then v_target_rarity := 'SSR';
          elsif v_roll < 0.350 then v_target_rarity := 'SR';
          else v_target_rarity := 'R';
          end if;
        end if;
      else
        v_roll := random();
        if p_source <> 'starter' and v_slot = 3 then
          if v_roll < 0.008 then v_target_rarity := 'UR';
          elsif v_roll < 0.033 then v_target_rarity := 'SSR';
          elsif v_roll < 0.133 then v_target_rarity := 'SR';
          else v_target_rarity := 'R';
          end if;
        else
          if v_roll < 0.008 then v_target_rarity := 'UR';
          elsif v_roll < 0.033 then v_target_rarity := 'SSR';
          elsif v_roll < 0.133 then v_target_rarity := 'SR';
          elsif v_roll < 0.433 then v_target_rarity := 'R';
          else v_target_rarity := 'N';
          end if;
        end if;
      end if;

      -- Equalized world selection (plus optional 35% daily pickup world boost)
      if v_picked_id is null then
        if p_pickup_boost and cardinality(v_pickup_series) > 0 and random() < 0.35 then
          select c.series_id into v_target_series
            from public.deck_cards c
           where c.rarity = v_target_rarity
             and c.series_id = any(v_pickup_series)
           group by c.series_id
           order by random()
           limit 1;
        end if;

        if v_target_series is null then
          select c.series_id into v_target_series
            from public.deck_cards c
           where c.rarity = v_target_rarity
           group by c.series_id
           order by random()
           limit 1;
        end if;

        if v_target_series is not null then
          select c.id into v_picked_id
            from public.deck_cards c
           where c.rarity = v_target_rarity
             and c.series_id = v_target_series
           order by random()
           limit 1;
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
      v_pack_drawn := v_pack_drawn || jsonb_build_array(v_item);
      v_all_drawn := v_all_drawn || jsonb_build_array(v_item);
    end loop;

    insert into public.user_pack_claims (user_id, kst_date, source, cards_drawn)
    values (v_uid, v_today, p_source, v_pack_drawn);
  end loop;

  update public.user_card_stats
     set starter_claimed = case when p_source = 'starter' then true else starter_claimed end,
         total_packs_opened = total_packs_opened + case when p_source = 'starter' then 3 else v_pack_count end,
         updated_at = now()
   where user_id = v_uid
   returning * into v_stats;

  return jsonb_build_object(
    'source', p_source,
    'count', v_pack_count,
    'drawn', v_all_drawn,
    'shards', v_stats.shards,
    'packTickets', v_stats.pack_tickets,
    'premiumTickets', v_stats.premium_tickets,
    'totalPacksOpened', v_stats.total_packs_opened
  );
end;
$$;

revoke all on function public.claim_and_open_pack(text, integer, boolean) from public, anon, authenticated;
grant execute on function public.claim_and_open_pack(text, integer, boolean) to authenticated;

create or replace function public.claim_and_open_pack(p_source text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  return public.claim_and_open_pack(p_source, 1, false);
end;
$$;

revoke all on function public.claim_and_open_pack(text) from public, anon, authenticated;
grant execute on function public.claim_and_open_pack(text) to authenticated;

-- 8. One-click batch claim for all eligible daily & weekly missions
create or replace function public.claim_all_arena_missions()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_week_start date := date_trunc('week', v_today::timestamp)::date;
  v_day_start timestamptz := (v_today::timestamp at time zone 'Asia/Seoul');
  v_day_end timestamptz := ((v_today + 1)::timestamp at time zone 'Asia/Seoul');
  v_week_start_ts timestamptz := (v_week_start::timestamp at time zone 'Asia/Seoul');
  v_week_end_ts timestamptz := ((v_week_start + 7)::timestamp at time zone 'Asia/Seoul');
  v_daily_key text := 'D:' || to_char(v_today, 'YYYY-MM-DD');
  v_weekly_key text := 'W:' || to_char(v_week_start, 'YYYY-MM-DD');
  v_has_deck boolean := false;
  v_today_battles integer := 0;
  v_today_wins integer := 0;
  v_today_score integer := 0;
  v_week_att integer := 0;
  v_week_score integer := 0;
  v_week_battles integer := 0;
  v_week_wins integer := 0;
  v_week_packs integer := 0;
  v_claimed_keys text[] := '{}'::text[];
  v_add_shards integer := 0;
  v_add_tickets integer := 0;
  v_add_premium integer := 0;
  v_add_boxes integer := 0;
  v_rec record;
  v_stats public.user_card_stats%rowtype;
begin
  if v_uid is null or not (select private.is_authenticated_dfluid()) then
    raise exception '사내 메일(@dfluid.kr) 로그인이 필요합니다.' using errcode = '42501';
  end if;

  insert into public.user_card_stats (user_id)
  values (v_uid)
  on conflict (user_id) do nothing;

  select * into v_stats
    from public.user_card_stats
   where user_id = v_uid
   for update;

  select exists (select 1 from public.user_decks d where d.user_id = v_uid) into v_has_deck;

  select count(*), count(*) filter (where b.attacker_won = true)
    into v_today_battles, v_today_wins
    from public.deck_battles b
   where b.attacker_id = v_uid and b.kst_date = v_today;

  select count(*) into v_today_score
    from public.personal_score_runs r
   where r.user_id = v_uid and r.played_at >= v_day_start and r.played_at < v_day_end;

  select count(*) into v_week_att
    from public.user_attendance_logs l
   where l.user_id = v_uid and l.kst_date >= v_week_start and l.kst_date < (v_week_start + 7);

  select count(*) into v_week_score
    from public.personal_score_runs r
   where r.user_id = v_uid and r.played_at >= v_week_start_ts and r.played_at < v_week_end_ts;

  select count(*), count(*) filter (where b.attacker_won = true)
    into v_week_battles, v_week_wins
    from public.deck_battles b
   where b.attacker_id = v_uid and b.kst_date >= v_week_start and b.kst_date < (v_week_start + 7);

  select count(*) into v_week_packs
    from public.user_pack_claims c
   where c.user_id = v_uid and c.kst_date >= v_week_start and c.kst_date < (v_week_start + 7);

  for v_rec in
    select *
      from (values
        (v_daily_key,  'daily_deck_ready',  v_has_deck,            30,  0, 0, 0, '파편 +30'),
        (v_daily_key,  'daily_arena_1',     v_today_battles >= 1,  45,  0, 0, 0, '파편 +45'),
        (v_daily_key,  'daily_arena_win_1', v_today_wins >= 1,     65,  0, 0, 0, '파편 +65'),
        (v_daily_key,  'daily_score_3',     v_today_score >= 3,    0,   1, 0, 0, '일반 팩 티켓 +1'),
        (v_weekly_key, 'weekly_checkin_5',  v_week_att >= 5,       150, 2, 0, 0, '일반 팩 티켓 +2 · 파편 +150'),
        (v_weekly_key, 'weekly_score_10',   v_week_score >= 10,    120, 0, 0, 1, '악세서리 상자 +1 · 파편 +120'),
        (v_weekly_key, 'weekly_arena_5',    v_week_battles >= 5,   180, 0, 0, 0, '파편 +180'),
        (v_weekly_key, 'weekly_arena_win_3',v_week_wins >= 3,      0,   0, 1, 0, 'SR+ 프리미엄 티켓 +1'),
        (v_weekly_key, 'weekly_packs_10',   v_week_packs >= 10,    200, 0, 0, 1, '악세서리 상자 +1 · 파편 +200')
      ) as m(period_key, mission_key, eligible, shards, tickets, premium, boxes, summary)
     where m.eligible = true
  loop
    if not exists (
      select 1 from public.user_mission_claims mc
       where mc.user_id = v_uid
         and mc.period_key = v_rec.period_key
         and mc.mission_key = v_rec.mission_key
    ) then
      insert into public.user_mission_claims (user_id, period_key, mission_key, reward_summary)
      values (v_uid, v_rec.period_key, v_rec.mission_key, v_rec.summary);

      v_claimed_keys := array_append(v_claimed_keys, v_rec.period_key || ':' || v_rec.mission_key);
      v_add_shards := v_add_shards + v_rec.shards;
      v_add_tickets := v_add_tickets + v_rec.tickets;
      v_add_premium := v_add_premium + v_rec.premium;
      v_add_boxes := v_add_boxes + v_rec.boxes;
    end if;
  end loop;

  if cardinality(v_claimed_keys) > 0 then
    update public.user_card_stats
       set shards = shards + v_add_shards,
           pack_tickets = pack_tickets + v_add_tickets,
           premium_tickets = premium_tickets + v_add_premium,
           accessory_boxes = accessory_boxes + v_add_boxes,
           updated_at = now()
     where user_id = v_uid
     returning * into v_stats;
  end if;

  return jsonb_build_object(
    'claimedKeys', v_claimed_keys,
    'count', cardinality(v_claimed_keys),
    'shardsAdded', v_add_shards,
    'ticketsAdded', v_add_tickets,
    'premiumAdded', v_add_premium,
    'boxesAdded', v_add_boxes,
    'shards', v_stats.shards,
    'packTickets', v_stats.pack_tickets,
    'premiumTickets', v_stats.premium_tickets,
    'accessoryBoxes', v_stats.accessory_boxes
  );
end;
$$;

revoke all on function public.claim_all_arena_missions() from public, anon, authenticated;
grant execute on function public.claim_all_arena_missions() to authenticated;

-- 9. record_async_deck_battle (zero-DROP: 7-arg body + 6-arg compatibility wrapper)
create or replace function public.record_async_deck_battle(
  p_defender_id uuid,
  p_defender_name text,
  p_is_ranked boolean,
  p_seed integer,
  p_attacker_won boolean,
  p_summary text,
  p_replay jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_season_ym text := to_char((now() at time zone 'Asia/Seoul'), 'YYYY-MM');
  v_ranked_today integer := 0;
  v_att_rating integer := 1000;
  v_def_rating integer := 1000;
  v_expected numeric;
  v_delta integer := 0;
  v_def_delta integer := 0;
  v_clean_replay jsonb := null;
  v_battle_id bigint;
  v_created_at timestamptz;
  v_other_decks_exist boolean := false;
begin
  if v_uid is null or not (select private.is_authenticated_dfluid()) then
    raise exception '사내 메일(@dfluid.kr) 로그인이 필요합니다.' using errcode = '42501';
  end if;

  if p_seed is null or p_seed <= 0 then
    raise exception '유효하지 않은 전투 시드예요.' using errcode = '22023';
  end if;

  if not exists (select 1 from public.user_decks d where d.user_id = v_uid) then
    raise exception '먼저 내 대표 5인 덱을 저장해 주세요.' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.deck_battles b
     where b.attacker_id = v_uid
       and b.kst_date = v_today
       and b.seed = p_seed
  ) then
    raise exception '이미 기록된 전투 결과예요.' using errcode = '23505';
  end if;

  if p_defender_id is not null then
    if p_defender_id = v_uid then
      raise exception '본인 덱에는 공식 도전을 할 수 없어요.' using errcode = '22023';
    end if;
    if not exists (select 1 from public.user_decks d where d.user_id = p_defender_id) then
      raise exception '상대방의 대표 덱 정보를 찾을 수 없어요.' using errcode = '22023';
    end if;
  else
    if p_is_ranked then
      raise exception '스파링 봇과의 대결은 친선 모의전으로만 진행돼요.' using errcode = '22023';
    end if;
    select exists (select 1 from public.user_decks d where d.user_id <> v_uid)
      into v_other_decks_exist;
    if v_other_decks_exist and trim(coalesce(p_defender_name, '')) <> '올스타 그랜드마스터' then
      raise exception '입문·숙련 스파링은 순수 전략 연습 전용입니다. 동료 대표 덱이나 올스타 그랜드마스터와 대결해 주세요.' using errcode = '22023';
    end if;
  end if;

  if p_replay is not null then
    if jsonb_typeof(p_replay) <> 'object' then
      raise exception '전투 리플레이 형식이 올바르지 않아요.' using errcode = '22023';
    end if;
    if coalesce((p_replay->>'rounds')::integer, 0) not between 1 and 10 then
      raise exception '리플레이 라운드 수가 유효하지 않아요.' using errcode = '22023';
    end if;
    if jsonb_array_length(coalesce(p_replay->'actions', '[]'::jsonb)) not between 1 and 140 then
      raise exception '리플레이 액션 수가 유효하지 않아요.' using errcode = '22023';
    end if;
    v_clean_replay := p_replay;
  end if;

  insert into public.user_card_stats (user_id)
  values (v_uid)
  on conflict (user_id) do nothing;

  if p_is_ranked then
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
    season_ym,
    seed,
    attacker_won,
    rating_delta,
    summary,
    battle_replay
  )
  values (
    v_uid,
    p_defender_id,
    left(coalesce(nullif(trim(p_defender_name), ''), '스파링 상대'), 32),
    p_is_ranked,
    v_today,
    v_season_ym,
    p_seed,
    p_attacker_won,
    v_delta,
    left(coalesce(p_summary, ''), 160),
    v_clean_replay
  )
  returning id, created_at into v_battle_id, v_created_at;

  return jsonb_build_object(
    'battleId', v_battle_id,
    'createdAt', v_created_at,
    'newRating', v_att_rating,
    'ratingDelta', v_delta,
    'rankedUsedToday', v_ranked_today
  );
end;
$$;

revoke all on function public.record_async_deck_battle(uuid, text, boolean, integer, boolean, text, jsonb) from public, anon, authenticated;
grant execute on function public.record_async_deck_battle(uuid, text, boolean, integer, boolean, text, jsonb) to authenticated;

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
begin
  return public.record_async_deck_battle(p_defender_id, p_defender_name, p_is_ranked, p_seed, p_attacker_won, p_summary, null);
end;
$$;

revoke all on function public.record_async_deck_battle(uuid, text, boolean, integer, boolean, text) from public, anon, authenticated;
grant execute on function public.record_async_deck_battle(uuid, text, boolean, integer, boolean, text) to authenticated;

notify pgrst, 'reload schema';
