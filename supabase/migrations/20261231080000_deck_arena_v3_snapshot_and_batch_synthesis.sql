-- ============================================================================
-- DFLUID ARCADE: All-Star Deck Arena v3.1
-- 1-Call User Snapshot RPC & Batch Surplus Synthesis RPC
-- ============================================================================
-- 1. public.get_deck_arena_user_snapshot()
--    Consolidates all 15 non-catalog user queries into 1 authenticated RPC call
--    and eliminates client full-table reads of profiles/squad_members.
-- 2. public.batch_synthesize_surplus_cards(p_source_rarity, p_series_id, p_max_batches)
--    Synthesizes multiple batches of surplus (quantity >= 2) cards in one atomic
--    transaction, prioritizing same-world grouping for 100% world resonance hits
--    while always preserving at least 1 copy of every owned card.
-- ============================================================================

create or replace function public.get_deck_arena_user_snapshot()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_kst_now timestamp := (now() at time zone 'Asia/Seoul');
  v_kst_date date := v_kst_now::date;
  v_week_start date := date_trunc('week', v_kst_now)::date;
  v_day_start timestamptz := (v_kst_date::timestamp at time zone 'Asia/Seoul');
  v_day_end timestamptz := ((v_kst_date + 1)::timestamp at time zone 'Asia/Seoul');
  v_week_start_ts timestamptz := (v_week_start::timestamp at time zone 'Asia/Seoul');
  v_week_end_ts timestamptz := ((v_week_start + 7)::timestamp at time zone 'Asia/Seoul');

  v_stats jsonb := null;
  v_cards jsonb := '[]'::jsonb;
  v_accs jsonb := '[]'::jsonb;
  v_my_deck jsonb := null;
  v_my_presets jsonb := '[]'::jsonb;
  v_claimed_today jsonb := '[]'::jsonb;
  v_week_packs integer := 0;
  v_attended_today boolean := false;
  v_week_attendance integer := 0;
  v_mission_claims jsonb := '[]'::jsonb;
  v_today_score_runs integer := 0;
  v_today_distinct_games integer := 0;
  v_week_score_runs integer := 0;
  v_today_battles integer := 0;
  v_today_wins integer := 0;
  v_ranked_used_today integer := 0;
  v_week_battles integer := 0;
  v_week_wins integer := 0;
  v_coworkers jsonb := '{}'::jsonb;
  v_recent_battles jsonb := '[]'::jsonb;
begin
  if v_uid is null or not (select private.is_authenticated_dfluid()) then
    raise exception '사내 메일(@dfluid.kr) 로그인이 필요합니다.' using errcode = '42501';
  end if;

  select to_jsonb(st)
    into v_stats
    from public.user_card_stats st
   where st.user_id = v_uid;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'cardId', uc.card_id,
        'quantity', uc.quantity,
        'stars', uc.stars,
        'hasFoil', uc.has_foil,
        'obtainedAt', uc.obtained_at
      )
      order by uc.card_id asc
    ),
    '[]'::jsonb
  )
  into v_cards
  from public.user_cards uc
  where uc.user_id = v_uid;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'accessoryId', ua.accessory_id,
        'quantity', ua.quantity,
        'stars', ua.stars
      )
      order by ua.accessory_id asc
    ),
    '[]'::jsonb
  )
  into v_accs
  from public.user_accessories ua
  where ua.user_id = v_uid;

  select jsonb_build_object(
    'deckName', d.deck_name,
    'slotCardIds', d.slot_card_ids,
    'equippedAccessoryIds', coalesce(d.equipped_accessory_ids, '{}'::text[]),
    'totalCost', d.total_cost,
    'powerScore', d.power_score
  )
  into v_my_deck
  from public.user_decks d
  where d.user_id = v_uid
    and cardinality(d.slot_card_ids) = 5;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'presetSlot', p.preset_slot,
        'deckName', p.deck_name,
        'slotCardIds', p.slot_card_ids,
        'equippedAccessoryIds', coalesce(p.equipped_accessory_ids, '{}'::text[]),
        'totalCost', p.total_cost,
        'powerScore', p.power_score,
        'updatedAt', p.updated_at
      )
      order by p.preset_slot asc
    ),
    '[]'::jsonb
  )
  into v_my_presets
  from public.user_deck_presets p
  where p.user_id = v_uid
    and cardinality(p.slot_card_ids) = 5;

  select coalesce(jsonb_agg(c.source), '[]'::jsonb)
    into v_claimed_today
    from public.user_pack_claims c
   where c.user_id = v_uid
     and c.kst_date = v_kst_date;

  select count(*)::integer
    into v_week_packs
    from public.user_pack_claims c
   where c.user_id = v_uid
     and c.kst_date >= v_week_start;

  select
    coalesce(bool_or(a.kst_date = v_kst_date), false),
    count(*)::integer
    into v_attended_today, v_week_attendance
    from public.user_attendance_logs a
   where a.user_id = v_uid
     and a.kst_date >= v_week_start;

  select coalesce(jsonb_agg(m.period_key || ':' || m.mission_key), '[]'::jsonb)
    into v_mission_claims
    from public.user_mission_claims m
   where m.user_id = v_uid
     and m.period_key in ('D:' || v_kst_date::text, 'W:' || v_week_start::text);

  select
    count(*) filter (where r.played_at >= v_day_start and r.played_at < v_day_end)::integer,
    count(distinct r.game) filter (where r.played_at >= v_day_start and r.played_at < v_day_end)::integer,
    count(*)::integer
    into v_today_score_runs, v_today_distinct_games, v_week_score_runs
    from public.personal_score_runs r
   where r.user_id = v_uid
     and r.played_at >= v_week_start_ts
     and r.played_at < v_week_end_ts;

  select
    count(*) filter (where b.kst_date = v_kst_date)::integer,
    count(*) filter (where b.kst_date = v_kst_date and b.attacker_won)::integer,
    count(*) filter (where b.kst_date = v_kst_date and b.is_ranked)::integer,
    count(*)::integer,
    count(*) filter (where b.attacker_won)::integer
    into v_today_battles, v_today_wins, v_ranked_used_today, v_week_battles, v_week_wins
    from public.deck_battles b
   where b.attacker_id = v_uid
     and b.kst_date >= v_week_start;

  v_coworkers := public.get_arena_coworker_decks();

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', rb.id,
        'attackerId', rb.attacker_id,
        'attackerName', rb.attacker_name,
        'defenderId', rb.defender_id,
        'defenderName', rb.defender_name,
        'isRanked', rb.is_ranked,
        'attackerWon', rb.attacker_won,
        'ratingDelta', rb.rating_delta,
        'summary', rb.summary,
        'seasonYm', rb.season_ym,
        'battleReplay', rb.battle_replay,
        'createdAt', rb.created_at
      )
      order by rb.created_at desc
    ),
    '[]'::jsonb
  )
  into v_recent_battles
  from (
    select
      b.id,
      b.attacker_id,
      coalesce(sm_a.name, pa.display_name, '구성원') as attacker_name,
      b.defender_id,
      coalesce(nullif(b.defender_name, ''), sm_d.name, pd.display_name, '상대') as defender_name,
      b.is_ranked,
      b.attacker_won,
      b.rating_delta,
      coalesce(b.summary, '') as summary,
      b.season_ym,
      b.battle_replay,
      b.created_at
    from public.deck_battles b
    left join public.profiles pa on pa.user_id = b.attacker_id
    left join public.squad_members sm_a on sm_a.id = pa.member_id
    left join public.profiles pd on pd.user_id = b.defender_id
    left join public.squad_members sm_d on sm_d.id = pd.member_id
    where b.defender_id is not null
    order by b.created_at desc
    limit 35
  ) rb;

  return jsonb_build_object(
    'kstDate', v_kst_date::text,
    'weekStartDate', v_week_start::text,
    'stats', v_stats,
    'cards', v_cards,
    'accessories', v_accs,
    'myDeck', v_my_deck,
    'myPresets', v_my_presets,
    'claimedToday', v_claimed_today,
    'weekPacksOpened', v_week_packs,
    'attendedToday', v_attended_today,
    'weekAttendanceDays', v_week_attendance,
    'missionClaims', v_mission_claims,
    'todayScoreRuns', v_today_score_runs,
    'todayDistinctScoreGames', v_today_distinct_games,
    'rankedUsedToday', v_ranked_used_today,
    'weekScoreRuns', v_week_score_runs,
    'todayArenaBattles', v_today_battles,
    'todayArenaWins', v_today_wins,
    'weekArenaBattles', v_week_battles,
    'weekArenaWins', v_week_wins,
    'coworkers', v_coworkers,
    'recentBattles', v_recent_battles
  );
end;
$$;

revoke all on function public.get_deck_arena_user_snapshot() from public, anon, authenticated;
grant execute on function public.get_deck_arena_user_snapshot() to authenticated;

create or replace function public.batch_synthesize_surplus_cards(
  p_source_rarity text,
  p_series_id text default null,
  p_max_batches integer default 10
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_target_rarity text;
  v_required integer;
  v_limit integer := least(20, greatest(1, coalesce(p_max_batches, 10)));
  v_filter_series text := nullif(btrim(coalesce(p_series_id, '')), '');
  v_pool text[] := '{}'::text[];
  v_batches integer := 0;
  v_idx integer;
  v_slice text[];
  v_one jsonb;
  v_results jsonb := '[]'::jsonb;
  v_shards integer := 0;
  v_deck_power integer := null;
  v_preset_powers jsonb := '{}'::jsonb;
begin
  if v_uid is null or not (select private.is_authenticated_dfluid()) then
    raise exception '사내 메일(@dfluid.kr) 로그인이 필요합니다.' using errcode = '42501';
  end if;

  if v_filter_series = 'all' then
    v_filter_series := null;
  end if;

  case p_source_rarity
    when 'N' then v_required := 3; v_target_rarity := 'R';
    when 'R' then v_required := 4; v_target_rarity := 'SR';
    when 'SR' then v_required := 5; v_target_rarity := 'SSR';
    when 'SSR' then v_required := 6; v_target_rarity := 'UR';
    else
      raise exception '합성 가능한 등급(N/R/SR/SSR)만 선택할 수 있어요.' using errcode = '22023';
  end case;

  -- Lock owned surplus rows in deterministic order, then group same-world surplus
  -- batches first so single-world resonance triggers automatically whenever possible.
  with surplus_rows as (
    select
      uc.card_id,
      dc.series_id,
      (uc.quantity - 1) as avail_cnt
    from public.user_cards uc
    join public.deck_cards dc on dc.id = uc.card_id
    where uc.user_id = v_uid
      and uc.quantity >= 2
      and dc.rarity = p_source_rarity
      and (v_filter_series is null or dc.series_id = v_filter_series)
    order by uc.card_id asc
    for update of uc
  ),
  grouped as (
    select
      sr.card_id,
      sr.series_id,
      sr.avail_cnt,
      sum(sr.avail_cnt) over (partition by sr.series_id) as world_surplus
    from surplus_rows sr
  ),
  expanded as (
    select
      g.card_id,
      g.series_id,
      g.world_surplus
    from grouped g
    cross join lateral generate_series(1, g.avail_cnt) as gs(n)
    order by (g.world_surplus >= v_required) desc, g.world_surplus desc, g.series_id asc, g.card_id asc
  )
  select coalesce(array_agg(e.card_id), '{}'::text[])
    into v_pool
    from expanded e;

  v_batches := least(v_limit, coalesce(cardinality(v_pool), 0) / v_required);
  if v_batches < 1 then
    raise exception '여분(2장 이상) % 등급 카드가 부족해요. (최소 %장 필요)', p_source_rarity, v_required using errcode = '22023';
  end if;

  for v_idx in 1..v_batches loop
    v_slice := v_pool[((v_idx - 1) * v_required + 1):(v_idx * v_required)];
    v_one := public.synthesize_deck_cards(p_source_rarity, v_slice);
    v_results := v_results || jsonb_build_array(v_one);
    v_shards := coalesce((v_one->>'shards')::integer, v_shards);
    if v_one ? 'deckPowerScore' and jsonb_typeof(v_one->'deckPowerScore') = 'number' then
      v_deck_power := (v_one->>'deckPowerScore')::integer;
    end if;
    if v_one ? 'presetPowerScores' and jsonb_typeof(v_one->'presetPowerScores') = 'object' then
      v_preset_powers := v_one->'presetPowerScores';
    end if;
  end loop;

  return jsonb_build_object(
    'batchCount', v_batches,
    'sourceRarity', p_source_rarity,
    'targetRarity', v_target_rarity,
    'requiredCount', v_required,
    'results', v_results,
    'shards', v_shards,
    'deckPowerScore', v_deck_power,
    'presetPowerScores', v_preset_powers
  );
end;
$$;

revoke all on function public.batch_synthesize_surplus_cards(text, text, integer) from public, anon, authenticated;
grant execute on function public.batch_synthesize_surplus_cards(text, text, integer) to authenticated;

notify pgrst, 'reload schema';
