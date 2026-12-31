-- ============================================================================
-- DFLUID ARCADE: Attendance, Daily/Weekly Missions, Tickets & Deck Accessories
-- ============================================================================
-- Safe additive migration preserving all existing 375 cards & user progress.
-- All new tables enforce RLS strictly for authenticated @dfluid.kr sessions.
-- ============================================================================

-- 1. Add data-driven synergy_key to deck_series (supports 30+ worlds cleanly)
alter table public.deck_series
  add column if not exists synergy_key text;

update public.deck_series
   set synergy_key = id
 where synergy_key is null;

-- 2. Add ticket / box / attendance progression columns to user_card_stats
alter table public.user_card_stats
  add column if not exists pack_tickets integer not null default 0 check (pack_tickets >= 0),
  add column if not exists premium_tickets integer not null default 0 check (premium_tickets >= 0),
  add column if not exists accessory_boxes integer not null default 0 check (accessory_boxes >= 0),
  add column if not exists attendance_streak integer not null default 0 check (attendance_streak >= 0),
  add column if not exists attendance_total_days integer not null default 0 check (attendance_total_days >= 0),
  add column if not exists last_attendance_date date;

-- 3. Allow ticket-based pack claims alongside daily capped sources
alter table public.user_pack_claims
  drop constraint if exists user_pack_claims_source_check;

alter table public.user_pack_claims
  add constraint user_pack_claims_source_check
  check (source in ('starter', 'daily_checkin', 'arcade_play_1', 'arcade_play_2', 'ticket_standard', 'ticket_premium'));

alter table public.user_pack_claims
  drop constraint if exists user_pack_claims_user_id_kst_date_source_key;

create unique index if not exists user_pack_claims_daily_unique_idx
  on public.user_pack_claims (user_id, kst_date, source)
  where source in ('starter', 'daily_checkin', 'arcade_play_1', 'arcade_play_2');

-- 4. Equip up to 2 collectible accessories per representative deck
alter table public.user_decks
  add column if not exists equipped_accessory_ids text[] not null default '{}'::text[];

alter table public.user_decks
  drop constraint if exists user_decks_equipped_accessory_ids_check;

alter table public.user_decks
  add constraint user_decks_equipped_accessory_ids_check
  check (cardinality(equipped_accessory_ids) <= 2);

-- 5. Collectible Deck Accessories catalog (24 Relics)
create table if not exists public.deck_accessories (
  id text primary key check (id ~ '^[a-z0-9_]+$'),
  name text not null,
  title text not null,
  rarity text not null check (rarity in ('SSR', 'SR', 'R', 'N')),
  emblem text not null default '💍',
  effect_key text not null check (
    effect_key in (
      'team_hp_pct', 'team_atk_pct', 'team_spd_pct', 'team_crit_pct',
      'team_shield_pct', 'start_ep_flat', 'team_lifesteal_pct', 'ult_power_pct',
      'front_dmg_red_pct', 'back_atk_pct', 'team_dodge_pct', 'crit_dmg_pct'
    )
  ),
  effect_value numeric not null check (effect_value > 0),
  effect_desc text not null,
  accent_hue integer not null default 250 check (accent_hue between 0 and 360),
  sort_order integer not null default 0
);

create index if not exists deck_accessories_sort_idx on public.deck_accessories (sort_order);

-- 6. User owned accessories
create table if not exists public.user_accessories (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  accessory_id text not null references public.deck_accessories (id) on delete cascade,
  quantity integer not null default 1 check (quantity >= 1),
  stars integer not null default 1 check (stars between 1 and 5),
  obtained_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, accessory_id)
);

create index if not exists user_accessories_acc_idx on public.user_accessories (accessory_id);

-- 7. Daily Attendance logs
create table if not exists public.user_attendance_logs (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  kst_date date not null,
  cycle_day integer not null check (cycle_day between 1 and 7),
  reward_summary text not null default '',
  created_at timestamptz not null default now(),
  primary key (user_id, kst_date)
);

create index if not exists user_attendance_logs_user_date_idx on public.user_attendance_logs (user_id, kst_date desc);

-- 8. Daily & Weekly Mission claim logs
create table if not exists public.user_mission_claims (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  period_key text not null check (char_length(period_key) between 4 and 24),
  mission_key text not null check (mission_key ~ '^[a-z0-9_]+$'),
  reward_summary text not null default '',
  claimed_at timestamptz not null default now(),
  primary key (user_id, period_key, mission_key)
);

create index if not exists user_mission_claims_user_period_idx on public.user_mission_claims (user_id, period_key);

-- 9. RLS & Grants (strictly authenticated @dfluid.kr only)
alter table public.deck_accessories enable row level security;
alter table public.user_accessories enable row level security;
alter table public.user_attendance_logs enable row level security;
alter table public.user_mission_claims enable row level security;

revoke all on public.deck_accessories from public, anon;
revoke all on public.user_accessories from public, anon;
revoke all on public.user_attendance_logs from public, anon;
revoke all on public.user_mission_claims from public, anon;

grant select on public.deck_accessories to authenticated;
grant select on public.user_accessories to authenticated;
grant select on public.user_attendance_logs to authenticated;
grant select on public.user_mission_claims to authenticated;

drop policy if exists "deck_accessories_select_dfluid" on public.deck_accessories;
create policy "deck_accessories_select_dfluid" on public.deck_accessories
  for select to authenticated
  using ((select private.is_authenticated_dfluid()));

drop policy if exists "user_accessories_select_dfluid" on public.user_accessories;
create policy "user_accessories_select_dfluid" on public.user_accessories
  for select to authenticated
  using ((select private.is_authenticated_dfluid()));

drop policy if exists "user_attendance_logs_select_own" on public.user_attendance_logs;
create policy "user_attendance_logs_select_own" on public.user_attendance_logs
  for select to authenticated
  using ((select private.is_authenticated_dfluid()) and user_id = (select auth.uid()));

drop policy if exists "user_mission_claims_select_own" on public.user_mission_claims;
create policy "user_mission_claims_select_own" on public.user_mission_claims
  for select to authenticated
  using ((select private.is_authenticated_dfluid()) and user_id = (select auth.uid()));

-- 10. Seed 24 Collectible Deck Accessories (4 SSR, 6 SR, 7 R, 7 N)
insert into public.deck_accessories (
  id, name, title, rarity, emblem, effect_key, effect_value, effect_desc, accent_hue, sort_order
)
values
  ('acc_sovereign_crown', '패왕의 황금 왕관', '전군 공세의 상징', 'SSR', '👑', 'team_atk_pct', 0.08, '아군 전체 공격력 +8% (★승급당 효과 상승)', 42, 1),
  ('acc_eternal_hourglass', '영원의 모래시계', '개막 필살 가속기', 'SSR', '⏳', 'start_ep_flat', 18, '아군 전체 개막 필살기 게이지(EP) +18', 210, 2),
  ('acc_phoenix_emblem', '불사조의 성배', '끝없는 재생과 수호', 'SSR', '🏆', 'team_hp_pct', 0.12, '아군 전체 최대 체력 +12% (★승급당 효과 상승)', 12, 3),
  ('acc_infinity_ring', '천공의 인장 반지', '필살기 위력 극대화', 'SSR', '💠', 'ult_power_pct', 0.14, '아군 전체 필살기 위력 +14% (★승급당 효과 상승)', 272, 4),

  ('acc_crimson_fang', '진홍빛 송곳니 부적', '피를 부르는 계약', 'SR', '🩸', 'team_lifesteal_pct', 0.08, '아군 전체 타격 흡혈 +8% (★승급당 효과 상승)', 352, 5),
  ('acc_tempest_feather', '질풍의 청록 깃털', '선제 턴 장악', 'SR', '🪶', 'team_spd_pct', 0.09, '아군 전체 속도 +9% (★승급당 효과 상승)', 176, 6),
  ('acc_eagle_monocle', '매의 눈 단안경', '급소 정밀 포착', 'SR', '🧐', 'team_crit_pct', 0.08, '아군 전체 치명타 확률 +8% (★승급당 효과 상승)', 48, 7),
  ('acc_aegis_brooch', '이지스 철벽 브로치', '전열 피해 감소', 'SR', '🛡️', 'front_dmg_red_pct', 0.10, '전열(1~2번) 받는 피해 -10% 경감', 200, 8),
  ('acc_moonlight_veil', '달빛 환영의 베일', '유연한 회피 기동', 'SR', '🌙', 'team_dodge_pct', 0.07, '아군 전체 회피율 +7% (★승급당 효과 상승)', 235, 9),
  ('acc_duelist_crest', '결투가의 쌍검 휘장', '치명타 피해 증폭', 'SR', '⚔️', 'crit_dmg_pct', 0.18, '아군 전체 치명타 피해 +18% (★승급당 효과 상승)', 24, 10),

  ('acc_sniper_scope', '저격수의 황동 렌즈', '후열 화력 집중', 'R', '🔭', 'back_atk_pct', 0.09, '후열(4~5번) 공격력 +9% (★승급당 효과 상승)', 155, 11),
  ('acc_barrier_crystal', '결계의 수정 구슬', '개막 보호막 형성', 'R', '🔮', 'team_shield_pct', 0.08, '아군 전체 개막 최대 체력 8% 보호막', 285, 12),
  ('acc_gale_anklet', '산들바람 발목 고리', '민첩한 기동 보강', 'R', '💨', 'team_spd_pct', 0.06, '아군 전체 속도 +6% (★승급당 효과 상승)', 168, 13),
  ('acc_ember_pendant', '불꽃의 호박 펜던트', '공격 본능 각성', 'R', '🔥', 'team_atk_pct', 0.05, '아군 전체 공격력 +5% (★승급당 효과 상승)', 18, 14),
  ('acc_mana_prism', '마력의 각면 프리즘', '개막 에너지 충전', 'R', '🔷', 'start_ep_flat', 10, '아군 전체 개막 필살기 게이지(EP) +10', 220, 15),
  ('acc_vital_amber', '생명의 호박석', '기초 체력 증진', 'R', '💚', 'team_hp_pct', 0.07, '아군 전체 최대 체력 +7% (★승급당 효과 상승)', 136, 16),
  ('acc_obsidian_charm', '흑요석 결속 부적', '필살 일격 강화', 'R', '🖤', 'ult_power_pct', 0.08, '아군 전체 필살기 위력 +8% (★승급당 효과 상승)', 260, 17),

  ('acc_iron_badge', '철제 수호 휘장', '기본 전열 보호', 'N', '🪙', 'front_dmg_red_pct', 0.05, '전열(1~2번) 받는 피해 -5% 경감', 210, 18),
  ('acc_lucky_coin', '행운의 구리 동전', '미세한 급소 감각', 'N', '🍀', 'team_crit_pct', 0.04, '아군 전체 치명타 확률 +4% (★승급당 효과 상승)', 105, 19),
  ('acc_cotton_scarf', '붉은 다짐 머플러', '체력 단련의 증표', 'N', '🧣', 'team_hp_pct', 0.04, '아군 전체 최대 체력 +4% (★승급당 효과 상승)', 355, 20),
  ('acc_brass_buckle', '황동 훈련 벨트', '근력 보조 장비', 'N', '🎗️', 'team_atk_pct', 0.03, '아군 전체 공격력 +3% (★승급당 효과 상승)', 38, 21),
  ('acc_wooden_shield', '참나무 부적 방패', '소량의 개막 결계', 'N', '🪵', 'team_shield_pct', 0.05, '아군 전체 개막 최대 체력 5% 보호막', 28, 22),
  ('acc_training_band', '집중력 머리띠', '치명타 기본 훈련', 'N', '🎀', 'crit_dmg_pct', 0.10, '아군 전체 치명타 피해 +10% (★승급당 효과 상승)', 325, 23),
  ('acc_wind_bell', '바람의 작은 방울', '가벼운 발걸음', 'N', '🔔', 'team_dodge_pct', 0.03, '아군 전체 회피율 +3% (★승급당 효과 상승)', 190, 24)
on conflict (id) do update
  set name = excluded.name,
      title = excluded.title,
      rarity = excluded.rarity,
      emblem = excluded.emblem,
      effect_key = excluded.effect_key,
      effect_value = excluded.effect_value,
      effect_desc = excluded.effect_desc,
      accent_hue = excluded.accent_hue,
      sort_order = excluded.sort_order;

-- 11. Update claim_and_open_pack to also support ticket_standard & ticket_premium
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

  if p_source not in ('starter', 'daily_checkin', 'arcade_play_1', 'arcade_play_2', 'ticket_standard', 'ticket_premium') then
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
    v_draw_count := 10;
    v_pack_increment := 3;
  elsif p_source = 'ticket_standard' then
    if v_stats.pack_tickets < 1 then
      raise exception '일반 팩 티켓이 부족해요.' using errcode = '22023';
    end if;
    update public.user_card_stats
       set pack_tickets = pack_tickets - 1,
           updated_at = now()
     where user_id = v_uid;
  elsif p_source = 'ticket_premium' then
    if v_stats.premium_tickets < 1 then
      raise exception 'SR+ 프리미엄 티켓이 부족해요.' using errcode = '22023';
    end if;
    update public.user_card_stats
       set premium_tickets = premium_tickets - 1,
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

  for v_i in 1..v_draw_count loop
    v_picked_id := null;
    v_is_foil := (random() < 0.05);

    if p_source = 'starter' and v_i = 1 then
      v_target_rarity := 'SR';
    elsif p_source = 'starter' and v_i between 2 and 6 then
      select c.id into v_picked_id
        from public.deck_cards c
       where c.rarity = 'N'
         and c.cost in (1, 2)
       order by random()
       limit 1;
    elsif p_source = 'ticket_premium' and (v_i % 3) = 0 then
      v_roll := random();
      if v_roll < 0.02 then v_target_rarity := 'UR';
      elsif v_roll < 0.08 then v_target_rarity := 'SSR';
      else v_target_rarity := 'SR';
      end if;
    else
      v_roll := random();
      if p_source <> 'starter' and (v_i % 3) = 0 then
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
    'packTickets', v_stats.pack_tickets,
    'premiumTickets', v_stats.premium_tickets,
    'totalPacksOpened', v_stats.total_packs_opened
  );
end;
$$;

revoke all on function public.claim_and_open_pack(text) from public, anon, authenticated;
grant execute on function public.claim_and_open_pack(text) to authenticated;

-- 12. RPC: Claim Daily 7-Day Attendance Stamp
create or replace function public.claim_daily_attendance()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_stats public.user_card_stats%rowtype;
  v_new_total integer;
  v_new_streak integer;
  v_cycle_day integer;
  v_add_shards integer := 0;
  v_add_tickets integer := 0;
  v_add_premium integer := 0;
  v_add_boxes integer := 0;
  v_summary text;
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

  if exists (
    select 1 from public.user_attendance_logs l
     where l.user_id = v_uid and l.kst_date = v_today
  ) then
    raise exception '오늘 출석 체크를 이미 완료했어요.' using errcode = '23505';
  end if;

  v_new_total := v_stats.attendance_total_days + 1;
  if v_stats.last_attendance_date = (v_today - 1) then
    v_new_streak := v_stats.attendance_streak + 1;
  else
    v_new_streak := 1;
  end if;
  v_cycle_day := ((v_new_total - 1) % 7) + 1;

  case v_cycle_day
    when 1 then
      v_add_shards := 40;
      v_summary := '파편 +40';
    when 2 then
      v_add_tickets := 1;
      v_summary := '일반 팩 티켓 +1';
    when 3 then
      v_add_shards := 60;
      v_summary := '파편 +60';
    when 4 then
      v_add_boxes := 1;
      v_summary := '악세서리 상자 +1';
    when 5 then
      v_add_shards := 90;
      v_summary := '파편 +90';
    when 6 then
      v_add_tickets := 1;
      v_summary := '일반 팩 티켓 +1';
    else
      v_add_premium := 1;
      v_add_shards := 120;
      v_summary := 'SR+ 프리미엄 티켓 +1 · 파편 +120';
  end case;

  insert into public.user_attendance_logs (user_id, kst_date, cycle_day, reward_summary)
  values (v_uid, v_today, v_cycle_day, v_summary);

  update public.user_card_stats
     set shards = shards + v_add_shards,
         pack_tickets = pack_tickets + v_add_tickets,
         premium_tickets = premium_tickets + v_add_premium,
         accessory_boxes = accessory_boxes + v_add_boxes,
         attendance_streak = v_new_streak,
         attendance_total_days = v_new_total,
         last_attendance_date = v_today,
         updated_at = now()
   where user_id = v_uid
   returning * into v_stats;

  return jsonb_build_object(
    'cycleDay', v_cycle_day,
    'streak', v_new_streak,
    'totalDays', v_new_total,
    'rewardSummary', v_summary,
    'shards', v_stats.shards,
    'packTickets', v_stats.pack_tickets,
    'premiumTickets', v_stats.premium_tickets,
    'accessoryBoxes', v_stats.accessory_boxes
  );
end;
$$;

revoke all on function public.claim_daily_attendance() from public, anon, authenticated;
grant execute on function public.claim_daily_attendance() to authenticated;

-- 13. RPC: Claim Daily / Weekly Arena Mission
create or replace function public.claim_arena_mission(p_mission_key text)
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
  v_period_key text;
  v_add_shards integer := 0;
  v_add_tickets integer := 0;
  v_add_premium integer := 0;
  v_add_boxes integer := 0;
  v_summary text;
  v_count integer := 0;
  v_stats public.user_card_stats%rowtype;
begin
  if v_uid is null or not (select private.is_authenticated_dfluid()) then
    raise exception '사내 메일(@dfluid.kr) 로그인이 필요합니다.' using errcode = '42501';
  end if;

  if p_mission_key in ('daily_arena_1', 'daily_arena_win_1', 'daily_score_3', 'daily_deck_ready') then
    v_period_key := 'D:' || to_char(v_today, 'YYYY-MM-DD');
  elsif p_mission_key in ('weekly_checkin_5', 'weekly_score_10', 'weekly_arena_5', 'weekly_arena_win_3', 'weekly_packs_10') then
    v_period_key := 'W:' || to_char(v_week_start, 'YYYY-MM-DD');
  else
    raise exception '알 수 없는 미션입니다.' using errcode = '22023';
  end if;

  insert into public.user_card_stats (user_id)
  values (v_uid)
  on conflict (user_id) do nothing;

  select * into v_stats
    from public.user_card_stats
   where user_id = v_uid
   for update;

  if exists (
    select 1 from public.user_mission_claims mc
     where mc.user_id = v_uid
       and mc.period_key = v_period_key
       and mc.mission_key = p_mission_key
  ) then
    raise exception '이미 수령한 미션 보상이에요.' using errcode = '23505';
  end if;

  case p_mission_key
    when 'daily_arena_1' then
      select count(*) into v_count from public.deck_battles b
       where b.attacker_id = v_uid and b.kst_date = v_today;
      if v_count < 1 then raise exception '오늘 아레나 대결을 1회 이상 먼저 진행해 주세요.' using errcode = '22023'; end if;
      v_add_shards := 45; v_summary := '파편 +45';
    when 'daily_arena_win_1' then
      select count(*) into v_count from public.deck_battles b
       where b.attacker_id = v_uid and b.kst_date = v_today and b.attacker_won = true;
      if v_count < 1 then raise exception '오늘 아레나에서 1승 이상 달성해 주세요.' using errcode = '22023'; end if;
      v_add_shards := 65; v_summary := '파편 +65';
    when 'daily_score_3' then
      select count(*) into v_count from public.personal_score_runs r
       where r.user_id = v_uid and r.played_at >= v_day_start and r.played_at < v_day_end;
      if v_count < 3 then raise exception '오늘 스코어 게임을 3판 이상 플레이해 주세요.' using errcode = '22023'; end if;
      v_add_tickets := 1; v_summary := '일반 팩 티켓 +1';
    when 'daily_deck_ready' then
      if not exists (select 1 from public.user_decks d where d.user_id = v_uid) then
        raise exception '대표 5인 덱을 먼저 저장해 주세요.' using errcode = '22023';
      end if;
      v_add_shards := 30; v_summary := '파편 +30';
    when 'weekly_checkin_5' then
      select count(*) into v_count from public.user_attendance_logs l
       where l.user_id = v_uid and l.kst_date >= v_week_start and l.kst_date < (v_week_start + 7);
      if v_count < 5 then raise exception '이번 주 출석 체크를 5일 이상 완료해 주세요.' using errcode = '22023'; end if;
      v_add_tickets := 2; v_add_shards := 150; v_summary := '일반 팩 티켓 +2 · 파편 +150';
    when 'weekly_score_10' then
      select count(*) into v_count from public.personal_score_runs r
       where r.user_id = v_uid and r.played_at >= v_week_start_ts and r.played_at < v_week_end_ts;
      if v_count < 10 then raise exception '이번 주 스코어 게임을 10판 이상 플레이해 주세요.' using errcode = '22023'; end if;
      v_add_boxes := 1; v_add_shards := 120; v_summary := '악세서리 상자 +1 · 파편 +120';
    when 'weekly_arena_5' then
      select count(*) into v_count from public.deck_battles b
       where b.attacker_id = v_uid and b.kst_date >= v_week_start and b.kst_date < (v_week_start + 7);
      if v_count < 5 then raise exception '이번 주 아레나 대결을 5회 이상 진행해 주세요.' using errcode = '22023'; end if;
      v_add_shards := 180; v_summary := '파편 +180';
    when 'weekly_arena_win_3' then
      select count(*) into v_count from public.deck_battles b
       where b.attacker_id = v_uid and b.kst_date >= v_week_start and b.kst_date < (v_week_start + 7) and b.attacker_won = true;
      if v_count < 3 then raise exception '이번 주 아레나에서 3승 이상 달성해 주세요.' using errcode = '22023'; end if;
      v_add_premium := 1; v_summary := 'SR+ 프리미엄 티켓 +1';
    when 'weekly_packs_10' then
      select count(*) into v_count from public.user_pack_claims c
       where c.user_id = v_uid and c.kst_date >= v_week_start and c.kst_date < (v_week_start + 7);
      if v_count < 10 then raise exception '이번 주 카드 팩을 10회 이상 개봉해 주세요.' using errcode = '22023'; end if;
      v_add_boxes := 1; v_add_shards := 200; v_summary := '악세서리 상자 +1 · 파편 +200';
  end case;

  insert into public.user_mission_claims (user_id, period_key, mission_key, reward_summary)
  values (v_uid, v_period_key, p_mission_key, v_summary);

  update public.user_card_stats
     set shards = shards + v_add_shards,
         pack_tickets = pack_tickets + v_add_tickets,
         premium_tickets = premium_tickets + v_add_premium,
         accessory_boxes = accessory_boxes + v_add_boxes,
         updated_at = now()
   where user_id = v_uid
   returning * into v_stats;

  return jsonb_build_object(
    'missionKey', p_mission_key,
    'periodKey', v_period_key,
    'rewardSummary', v_summary,
    'shards', v_stats.shards,
    'packTickets', v_stats.pack_tickets,
    'premiumTickets', v_stats.premium_tickets,
    'accessoryBoxes', v_stats.accessory_boxes
  );
end;
$$;

revoke all on function public.claim_arena_mission(text) from public, anon, authenticated;
grant execute on function public.claim_arena_mission(text) to authenticated;

-- 14. RPC: Open Accessory Box (SSR 5% / SR 20% / R 35% / N 40%)
create or replace function public.open_accessory_box()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_stats public.user_card_stats%rowtype;
  v_roll numeric := random();
  v_target_rarity text;
  v_acc_id text;
  v_prev_qty integer;
  v_new_qty integer;
  v_new_stars integer;
  v_shards_gain integer := 0;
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

  if v_stats.accessory_boxes < 1 then
    raise exception '보유한 악세서리 상자가 없어요.' using errcode = '22023';
  end if;

  if v_roll < 0.05 then v_target_rarity := 'SSR';
  elsif v_roll < 0.25 then v_target_rarity := 'SR';
  elsif v_roll < 0.60 then v_target_rarity := 'R';
  else v_target_rarity := 'N';
  end if;

  select a.id into v_acc_id
    from public.deck_accessories a
   where a.rarity = v_target_rarity
   order by random()
   limit 1;

  if v_acc_id is null then
    select a.id into v_acc_id
      from public.deck_accessories a
     order by random()
     limit 1;
  end if;

  select ua.quantity into v_prev_qty
    from public.user_accessories ua
   where ua.user_id = v_uid
     and ua.accessory_id = v_acc_id
   for update;

  if v_prev_qty is null then
    v_new_qty := 1;
    v_new_stars := 1;
    insert into public.user_accessories (user_id, accessory_id, quantity, stars)
    values (v_uid, v_acc_id, 1, 1);
  else
    v_new_qty := v_prev_qty + 1;
    v_new_stars := least(5, v_new_qty);
    v_shards_gain := case v_target_rarity
      when 'SSR' then 120
      when 'SR' then 55
      when 'R' then 25
      else 12
    end;
    update public.user_accessories
       set quantity = v_new_qty,
           stars = v_new_stars,
           updated_at = now()
     where user_id = v_uid
       and accessory_id = v_acc_id;
  end if;

  update public.user_card_stats
     set accessory_boxes = accessory_boxes - 1,
         shards = shards + v_shards_gain,
         updated_at = now()
   where user_id = v_uid
   returning * into v_stats;

  return jsonb_build_object(
    'accessoryId', v_acc_id,
    'isNew', (v_prev_qty is null),
    'stars', v_new_stars,
    'quantity', v_new_qty,
    'shardsGained', v_shards_gain,
    'boxesRemaining', v_stats.accessory_boxes,
    'shards', v_stats.shards
  );
end;
$$;

revoke all on function public.open_accessory_box() from public, anon, authenticated;
grant execute on function public.open_accessory_box() to authenticated;

-- 15. RPC: Equip up to 2 owned accessories on saved representative deck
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
begin
  if v_uid is null or not (select private.is_authenticated_dfluid()) then
    raise exception '사내 메일(@dfluid.kr) 로그인이 필요합니다.' using errcode = '42501';
  end if;

  if not exists (select 1 from public.user_decks d where d.user_id = v_uid) then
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

  update public.user_decks
     set equipped_accessory_ids = v_clean,
         updated_at = now()
   where user_id = v_uid;

  return jsonb_build_object('equippedAccessoryIds', v_clean);
end;
$$;

revoke all on function public.set_deck_accessories(text[]) from public, anon, authenticated;
grant execute on function public.set_deck_accessories(text[]) to authenticated;

-- 16. RPC: Shard Exchange Shop (pack_ticket: 120, accessory_box: 220)
create or replace function public.exchange_shards_for_item(p_item text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_cost integer;
  v_stats public.user_card_stats%rowtype;
begin
  if v_uid is null or not (select private.is_authenticated_dfluid()) then
    raise exception '사내 메일(@dfluid.kr) 로그인이 필요합니다.' using errcode = '42501';
  end if;

  if p_item = 'pack_ticket' then
    v_cost := 120;
  elsif p_item = 'accessory_box' then
    v_cost := 220;
  else
    raise exception '교환할 수 없는 항목이에요.' using errcode = '22023';
  end if;

  insert into public.user_card_stats (user_id)
  values (v_uid)
  on conflict (user_id) do nothing;

  select * into v_stats
    from public.user_card_stats
   where user_id = v_uid
   for update;

  if v_stats.shards < v_cost then
    raise exception '아케이드 파편이 부족해요. (필요: % / 보유: %)', v_cost, v_stats.shards using errcode = '22023';
  end if;

  update public.user_card_stats
     set shards = shards - v_cost,
         pack_tickets = pack_tickets + case when p_item = 'pack_ticket' then 1 else 0 end,
         accessory_boxes = accessory_boxes + case when p_item = 'accessory_box' then 1 else 0 end,
         updated_at = now()
   where user_id = v_uid
   returning * into v_stats;

  return jsonb_build_object(
    'item', p_item,
    'cost', v_cost,
    'shards', v_stats.shards,
    'packTickets', v_stats.pack_tickets,
    'accessoryBoxes', v_stats.accessory_boxes
  );
end;
$$;

revoke all on function public.exchange_shards_for_item(text) from public, anon, authenticated;
grant execute on function public.exchange_shards_for_item(text) to authenticated;
