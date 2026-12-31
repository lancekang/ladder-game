-- ============================================================================
-- DFLUID ARCADE: Form-Distinct Card Art Overhaul & Canon Transformation Ladders
-- 1. Insert 6 canon transformation ladder cards (1,094 -> 1,100 cards across 30 worlds)
-- 2. Replace all 27 duplicate-image groups + 5 base-form single cards with
--    visually verified, HTTP-200 form-accurate portraits (0 duplicate URLs!)
-- 3. Normalize missing form_tag/title/name metadata on multi-form cards
-- 4. Reset portrait_crop = null on updated/kept base forms for natural framing
-- 5. Preserve any custom non-HTTP Master Storage image_path values
-- ============================================================================

-- 1. Upsert 6 new canon transformation ladder cards
insert into public.deck_cards (
  id, series_id, character_key, name, title, rarity, cost, classes,
  base_hp, base_atk, base_spd, skill_name, skill_key, skill_desc, skill_param,
  emblem, image_path, sort_order, form_tag, aura_hue, portrait_crop, partner_keys
)
values
  ('op_luffy_gear3', 'onepiece', 'onepiece:몽키 D. 루피', '몽키 D. 루피 (기어 3)', '뼈에 공기를 불어넣어 거인의 주먹으로 부수는 기어 3', 'R', 3, array['brawler', 'vanguard']::text[], 422, 120, 112, '고무고무 기간트 피스톨', 'plus_ultra_smash', '몽키 D. 루피 (기어 3) — 거대화한 팔에 패기를 실어 아군 위기(체력 52% 이하) 시 보호막 지원 & +35 EP 충전, [고무고무 기간트 피스톨]로 아군 보호막 12% 부여 후 235% 일격', 116, '👊', 'https://safebooru.org/images/1294/65e5b5d1d53ddb3ea22bc086f577c55e20a8d4eb.jpg', 59, '기어 3 거인의 주먹', 16, null, array['onepiece:롤로노아 조로', 'onepiece:상디']::text[]),
  ('op_zoro_enma', 'onepiece', 'onepiece:롤로노아 조로', '롤로노아 조로 (염왕 삼도류)', '염마와 패왕색을 두른 지옥의 왕 삼도류 검호', 'SSR', 5, array['swordsman']::text[], 548, 168, 131, '염왕 삼도룡 · 일백삼정 비룡시극', 'giant_slayer', '롤로노아 조로 (염왕 삼도류) — 염마에 패왕색을 휘감아 고체력 적에게 추가 피해, [염왕 삼도룡 · 일백삼정 비룡시극] 발동 시 도발을 뚫고 보호막 반감 관통·치명타 +38% 강타', 142, '⚔️', 'https://safebooru.org/samples/4059/sample_91454f22e0d9064f95286f8c1ba54705b39da26e.jpg', 60, '염왕·패왕색', 145, null, array['onepiece:몽키 D. 루피', 'onepiece:상디']::text[]),
  ('op_sanji_ifrit', 'onepiece', 'onepiece:상디', '상디 (마신풍각)', '푸른 불꽃 이프리트 잠브로 하늘과 바다를 가르는 요리사', 'SR', 4, array['brawler', 'tactician']::text[], 478, 143, 132, '마신풍각 · 뵈프 버스트', 'eight_gates_burst', '상디 (마신풍각) — 외골격과 무장색으로 끌어올린 푸른 화염을 실어 [마신풍각 · 뵈프 버스트] 발동 시 공격력 +20% 영구 각성과 함께 보호막 반감 관통·치명타 +25%의 235% 연타 일격', 128, '🔥', 'https://safebooru.org/images/4187/e1f60a32eddea16f209c1bbc418cc3333ce90b82.jpg', 61, '이프리트 잠브', 205, null, array['onepiece:몽키 D. 루피', 'onepiece:롤로노아 조로']::text[]),
  ('naruto_naruto_rasengan', 'naruto', 'naruto:우즈마키 나루토', '우즈마키 나루토 (나선환)', '포기하지 않는 닌자의 길로 차크라 구체를 빚는 영웅', 'R', 3, array['brawler', 'tactician']::text[], 410, 118, 118, '풍둔 · 나선환 연격', 'resonance_strike', '우즈마키 나루토 (나선환) — 그림자 분신과 함께 차크라를 회전시켜 [풍둔 · 나선환 연격] 발동 시 도발을 무시하고 조준 표적과 양옆 인접 적(최대 3인)에게 156% 공명 타격', 116, '🌀', 'https://s4.anilist.co/file/anilistcdn/character/large/b17-phjcWCkRuIhu.png', 59, '나선환', 32, null, array['naruto:우치하 사스케', 'naruto:하타케 카카시']::text[]),
  ('bl_ichigo_shikai', 'bleach', 'bleach:쿠로사키 이치고', '쿠로사키 이치고 (사신 대행)', '거대한 참월 시해를 어깨에 메고 소울 소사이어티로 향하는 검사', 'R', 3, array['swordsman']::text[], 406, 124, 124, '월아천충 · 초격', 'giant_slayer', '쿠로사키 이치고 (사신 대행) — 시해 참월에 영압을 집중해 고체력 적에게 추가 피해, [월아천충 · 초격] 발동 시 도발을 뚫고 보호막 반감 관통·치명타 +38% 강타', 116, '🗡️', 'https://s4.anilist.co/file/anilistcdn/character/large/b5-a7bkJgjhhigE.png', 57, '참월 시해', 22, null, array['bleach:쿠치키 루키아', 'bleach:아바라이 렌지']::text[]),
  ('ds_tanjiro_mark', 'demonslayer', 'demonslayer:카마도 탄지로', '카마도 탄지로 (반점 각성)', '이마의 반점과 물·불의 이중 호흡으로 혈귀를 베는 검사', 'SR', 4, array['swordsman', 'brawler']::text[], 472, 146, 128, '폭혈도 · 물과 불의 연무', 'super_awakening', '카마도 탄지로 (반점 각성) — 반점을 개방하고 혁도로 일륜도를 달궈 [폭혈도 · 물과 불의 연무] 발동 시 체력 20% 자가 회복과 공격력 +20% 영구 각성 후 보호막 반감 관통 235% 결정타', 128, '🔥', 'https://safebooru.org/images/1321/09899db2136c5743ee205afd22381c532eecb7a0.jpg', 47, '반점·폭혈도', 8, null, array['demonslayer:카마도 네즈코', 'demonslayer:아가츠마 젠이츠']::text[])
on conflict (id) do update set
  series_id = excluded.series_id,
  character_key = excluded.character_key,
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
  image_path = case
    when public.deck_cards.image_path is not null
     and public.deck_cards.image_path <> ''
     and public.deck_cards.image_path not like 'http%'
    then public.deck_cards.image_path
    else excluded.image_path
  end,
  sort_order = excluded.sort_order,
  form_tag = excluded.form_tag,
  aura_hue = excluded.aura_hue,
  portrait_crop = excluded.portrait_crop,
  partner_keys = excluded.partner_keys,
  updated_at = now();

-- 2. Update 40 existing cards with visually verified, form-accurate unique portraits
update public.deck_cards as c
   set image_path = case
         when c.image_path is not null
          and c.image_path <> ''
          and c.image_path not like 'http%'
         then c.image_path
         else v.image_path
       end,
       name = coalesce(v.name, c.name),
       form_tag = coalesce(v.form_tag, c.form_tag),
       aura_hue = coalesce(v.aura_hue, c.aura_hue),
       portrait_crop = null,
       updated_at = now()
  from (
    values
  ('op_luffy', 'https://safebooru.org/samples/1031/sample_76427339675ce5a57e96fcadafc62e6588008d53.jpg', null, null, null::smallint),
  ('op_luffy_gear4', 'https://safebooru.org/samples/571/sample_84a9d8378615b4bd611eb813b1b747f52c2cccb6.jpg', null, null, null::smallint),
  ('op_luffy_gear5', 'https://safebooru.org/samples/290/sample_1b25b0a089dac6a50314c49b893fd203889b90fd.jpg', null, null, null::smallint),
  ('op_jinbe_helmsman', 'https://cdn.myanimelist.net/images/characters/6/76426.jpg', null, null, null::smallint),
  ('naruto_naruto_sage', 'https://safebooru.org/images/383/07fe359d436f0536d011de11dee058d26abf331a.jpeg', null, null, null::smallint),
  ('naruto_naruto_sixpaths', 'https://safebooru.org/images/1840/b08dd9a7a7922b15a54a0f989b0d03dbb6eae0c3.jpeg', null, null, null::smallint),
  ('naruto_naruto', 'https://safebooru.org/samples/4619/sample_351dacf098cdf163de4ac277c31eb0793683de36.jpg', null, null, null::smallint),
  ('naruto_sasuke_ems', 'https://safebooru.org/samples/4365/sample_a907f99148bceb5bd73ec9fe2d8a36b19dfe5758.jpg', null, null, null::smallint),
  ('naruto_sasuke', 'https://safebooru.org/samples/21/sample_6bb19c5672b7082f787f051a9f2c178a232bb65d.jpg', '우치하 사스케 (윤회안)', '윤회사륜안', 265::smallint),
  ('naruto_kakashi_dms', 'https://cdn.myanimelist.net/images/characters/5/62968.jpg', null, null, null::smallint),
  ('naruto_guy', 'https://safebooru.org/samples/1897/sample_ab06b7835218e4cf9c4f25beda85038201e2e7df.jpg', null, null, null::smallint),
  ('bl_ichigo_bankai', 'https://safebooru.org/samples/595/sample_f7e0b8a42318d2e54eb7b147e7e5aedef4160eae.jpg', null, null, null::smallint),
  ('bl_ichigo_dangai', 'https://safebooru.org/samples/312/sample_5d1d8e48ef8ce55e22e2f307e16a24f4685dc888.jpg', null, null, null::smallint),
  ('bl_ichigo', 'https://safebooru.org/samples/4619/sample_646eaa6ed6ea2ae4473a9e77249c112d5b9166ff.jpg', null, null, null::smallint),
  ('bl_aizen_tybw', 'https://safebooru.org/samples/569/sample_fbd5712a6578f16358c2fcc817e582ba0f5ba7ad.jpg', null, null, null::smallint),
  ('bl_rukia', 'https://safebooru.org/images/4426/860b154b323ed7f5753280937194583ce51a4599.jpg', null, null, null::smallint),
  ('ds_tanjiro', 'https://safebooru.org/samples/568/sample_fbba48cf57f2c8b9e5cf6826085b4276e015dea9.jpg', null, null, null::smallint),
  ('ds_tanjiro_sun', 'https://safebooru.org/images/3124/325ce05637b52c6142b985c2155f35c1ffea8c0a.jpg', null, null, null::smallint),
  ('ds_nezuko_berserk', 'https://safebooru.org/samples/3642/sample_74b6218422a5cf471c038fe0397261964759b085.jpg', null, null, null::smallint),
  ('ds_zenitsu_seventh', 'https://safebooru.org/samples/1104/sample_f0437bd03ec37119a86a374ee9fcdb9c9be307b3.jpg', null, null, null::smallint),
  ('jjk_gojo_awakened', 'https://safebooru.org/samples/299/sample_2ee81f732c43da42850e94ac0cf0732beeb92e58.jpg', null, null, null::smallint),
  ('jjk_sukuna_heian', 'https://safebooru.org/samples/4619/sample_9a8bd10798c305d8ae519a1dd67cb9c78beeddd5.jpg', null, null, null::smallint),
  ('jjk_yuji_awakened', 'https://safebooru.org/samples/3885/sample_10b55d46ff206e5fe866a928328010d17733c478.jpg', null, null, null::smallint),
  ('aot_eren', 'https://safebooru.org/samples/3804/sample_e9827b7efd109d5aad363c14874b6f78fd1e6a4e.jpg', null, null, null::smallint),
  ('aot_eren_founding', 'https://safebooru.org/samples/4602/sample_bef8faeeed71c2aeb352578ea6da6d5298a342ab.jpg', null, null, null::smallint),
  ('aot_armin_colossal', 'https://safebooru.org/samples/3330/sample_f55246af4b3b54461a8169adf1a488362e405019.jpg', null, null, null::smallint),
  ('aot_mikasa_final', 'https://safebooru.org/samples/4465/sample_3388ffa1dc468e691cc4bacffdf0480175fca3c1.jpg', null, null, null::smallint),
  ('bk_guts_berserk', 'https://safebooru.org/images/4212/b1d5bdc049e4df3dda1fb87eb67738feaabe964c.jpg', null, null, null::smallint),
  ('csm_denji_hero', 'https://safebooru.org/images/596/1248a720e703c15f924a90261a3e80de33229db2.jpg', null, null, null::smallint),
  ('fma_mustang_flame', 'https://safebooru.org/images/4426/4d1d48469f4938e358cfbb4e96507298c9db9597.jpg', null, null, null::smallint),
  ('fr_frieren_pinnacle', 'https://safebooru.org/samples/1842/sample_bec11307c958611d72c6fed802aded5ce72bdc2b.jpg', null, null, null::smallint),
  ('hxh_gon_adult', 'https://safebooru.org/samples/388/sample_4888a4415372dd23f55213e13b034e7b61198f88.jpg', null, null, null::smallint),
  ('hxh_killua_godspeed', 'https://safebooru.org/images/3708/15441433a8bc72dfe1615acfcd4f58e6e009ca46.jpg', null, null, null::smallint),
  ('mha_deku_gearshift', 'https://safebooru.org/samples/3808/sample_3f233a2dbb50a9dfc0187f4fd2641b876fd355eb.jpg', null, null, null::smallint),
  ('opm_saitama_serious', 'https://cdn.myanimelist.net/images/characters/15/294385.jpg', null, null, null::smallint),
  ('opm_garou_cosmic', 'https://cdn.myanimelist.net/images/characters/7/483968.jpg', null, null, null::smallint),
  ('sl_jinwoo_monarch', 'https://safebooru.org/images/4619/302674a694a37e49178236825db07ad60ea95a6f.jpg', null, null, null::smallint),
  ('db_kefla', 'https://safebooru.org/samples/2577/sample_6a47c75c1727bd76a9b5087bb5910d77812a2782.jpg', null, null, null::smallint),
  ('db_zamasu', 'https://safebooru.org/images/4400/6c090ad32edc18beea689484972158ce9014dec8.jpg', null, null, null::smallint),
  ('db_kale', 'https://safebooru.org/images/2960/9b9a5bc8558ec7d4eefa6745d1e8061c2fa0bd87.jpg', null, null, null::smallint)
  ) as v(id, image_path, name, form_tag, aura_hue)
 where c.id = v.id;

-- 3. Normalize form_tag/title metadata on base forms of multi-form characters
update public.deck_cards as c
   set form_tag = v.form_tag,
       title = coalesce(v.title, c.title),
       portrait_crop = null,
       updated_at = now()
  from (
    values
  ('naruto_kakashi', '카피 닌자', null),
  ('jjk_yuji', '주술고전 1학년', null),
  ('op_jinbe', '칠무해 어인', null),
  ('op_zoro', '삼도류 검사', '삼도류로 강적을 베어 넘기는 밀짚모자 일당의 검호'),
  ('op_sanji', '디아블 잠브', '불타는 악마풍각으로 전장을 가르는 검은 다리'),
  ('sl_dongsu', 'S급 탱커', null)
  ) as v(id, form_tag, title)
 where c.id = v.id;

-- 4. Reset portrait_crop on kept base forms so portraits aren't over-zoomed
update public.deck_cards
   set portrait_crop = null,
       updated_at = now()
 where id in ('aot_mikasa', 'aot_armin', 'bk_guts', 'bl_aizen', 'csm_denji', 'ds_tanjiro_water', 'ds_nezuko', 'ds_zenitsu', 'fma_mustang', 'fr_frieren', 'hxh_gon', 'hxh_killua', 'jjk_gojo', 'jjk_sukuna', 'mha_deku', 'opm_saitama', 'opm_garou', 'sl_jinwoo');

-- 5. Recompute user deck & preset power scores
update public.user_decks d
   set power_score = private.compute_deck_power_score(
     d.user_id, d.slot_card_ids, coalesce(d.equipped_accessory_ids, '{}'::text[])
   );

update public.user_deck_presets p
   set power_score = private.compute_deck_power_score(
     p.user_id, p.slot_card_ids, coalesce(p.equipped_accessory_ids, '{}'::text[])
   );

notify pgrst, 'reload schema';
