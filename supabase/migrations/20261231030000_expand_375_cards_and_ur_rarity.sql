-- ============================================================================
-- DFLUID ARCADE: Expand All-Star Deck Arena to 15 Worlds x 25 Cards = 375 Cards
-- & Introduce 5-Tier Rarity Pyramid (UR 0.8% / SSR 2.5% / SR 10% / R 30% / N 56.7%)
-- ============================================================================

-- 1. Relax rarity & cost constraints to include 6-cost UR Mythic tier
alter table public.deck_cards drop constraint if exists deck_cards_rarity_check;
alter table public.deck_cards
  add constraint deck_cards_rarity_check check (rarity in ('UR', 'SSR', 'SR', 'R', 'N'));

alter table public.deck_cards drop constraint if exists deck_cards_cost_check;
alter table public.deck_cards
  add constraint deck_cards_cost_check check (cost between 1 and 6);

-- 2. Upsert 15 Worlds (10 existing + 5 new: Hunter x Hunter, Chainsaw Man, FMA, Frieren, Solo Leveling)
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
  ('mha', '나의 히어로 아카데미아', '⚡', '개성', '2/3/5인: 개막 보호막 +12%/+22%/+35% 및 위기 아군 연계 화력 지원', 142, 10),
  ('hxh', '헌터×헌터', '🃏', '넨(念)', '2/3/5인: 공격력 +8%/+16%/+26%, 치명타율 +10%/+18%/+28% 및 3인 이상 방어 관통', 155, 11),
  ('csm', '체인소 맨', '🪚', '악마의 계약', '2/3/5인: 공격력 +12%/+22%/+35% 및 타격 피해량의 14%/22%/32% 혈액 흡혈', 4, 12),
  ('fma', '강철의 연금술사', '⚗️', '등가교환', '2/3/5인: 개막 연성 보호막 +14%/+24%/+36% 및 받는 피해 -8%/-14%/-22% 경감', 32, 13),
  ('frieren', '장송의 프리렌', '🪄', '천년의 마도', '2/3/5인: 개막 필살기 게이지(EP) +15/+25/+40 선충전 및 필살기 위력 +15%/+28%/+45%', 192, 14),
  ('sololeveling', '나 혼자만 레벨업', '🌑', '그림자 군주', '2/3/5인: 속도·치명타율 +10%/+18%/+28% 및 적 격파 시 공격력 영구 상승', 278, 15)
on conflict (id) do update
  set name = excluded.name,
      emblem = excluded.emblem,
      synergy_name = excluded.synergy_name,
      synergy_desc = excluded.synergy_desc,
      accent_hue = excluded.accent_hue,
      sort_order = excluded.sort_order;

-- 3. Upsert all 375 All-Star Characters (preserving any Master custom Storage image_path)
insert into public.deck_cards (
  id, series_id, name, title, rarity, cost, classes,
  base_hp, base_atk, base_spd, skill_name, skill_key, skill_desc, skill_param, emblem, image_path, sort_order
)
values
  ('jjk_gojo', 'jjk', '고죠 사토루', '현대의 최강 주술사', 'UR', 6, array['caster','tactician'], 640, 182, 138, '무량공처 · 허식 자', 'infinity_barrier', '개막 절대 배리어(직격 2회 무효) + 필살기 발동 시 [무량공처 · 허식 자] 방어 무시 전체 폭격 및 배리어 재충전', 162, '♾️', 'https://s4.anilist.co/file/anilistcdn/character/large/b127691-9zqh1xpIubn7.png', 1),
  ('jjk_sukuna', 'jjk', '료멘 스쿠나', '사상 최강 저주의 왕', 'UR', 6, array['caster','swordsman'], 675, 188, 134, '복마어주자 · 세계를 가르는 참격', 'malevolent_cleave', '필살기 [복마어주자 · 세계를 가르는 참격] 발동 시 적 진영 전체를 베어 가르고 최대 체력 비례 출혈 추가 피해', 162, '⛩️', 'https://s4.anilist.co/file/anilistcdn/character/large/b133701-rCQuDpHr3UZL.png', 2),
  ('jjk_yuta', 'jjk', '옷코츠 유타', '특급 주술사 · 진안상애', 'SSR', 5, array['swordsman','caster'], 555, 154, 124, '진안상애 · 순애포', 'copy_counter', '기본 회피율 +18% 및 피격 시 45% 확률로 적의 공격을 흘려내며 날카로운 카운터 반격', 142, '💍', 'https://s4.anilist.co/file/anilistcdn/character/large/b129571-GHJk7gviHOOw.jpg', 3),
  ('jjk_kenjaku', 'jjk', '켄자쿠', '천년의 주물 설계자', 'SSR', 5, array['caster','tactician'], 545, 150, 122, '태장편야 · 극번 소용돌이', 'decay_erosion', '[태장편야 · 극번 소용돌이] 발동 시 대상의 모든 보호막과 무효화 배리어를 즉시 파괴하고 2턴간 [취약] 부여', 142, '🌀', 'https://s4.anilist.co/file/anilistcdn/character/large/b289584-KndGudJZm5Ik.jpg', 4),
  ('jjk_yuki', 'jjk', '츠쿠모 유키', '특급 주술사 · 성노예(가상질량)', 'SSR', 5, array['brawler','caster'], 560, 158, 120, '가상질량 가루다 축구공 강타', 'plus_ultra_smash', '아군이 위기(체력 52% 이하)에 빠지면 긴급 보호막 지원 & 자신의 EP +35 충전 후 [가상질량 가루다 축구공 강타] 강타', 142, '🪐', 'https://s4.anilist.co/file/anilistcdn/character/large/b196502-aBvtPFr9lGm2.png', 5),
  ('jjk_toji', 'jjk', '후시구로 토우지', '천여주박 주술사 킬러', 'SR', 4, array['tactician','swordsman'], 465, 140, 136, '천역모 · 주력 제로 기습', 'giant_slayer', '고체력 적에게 추가 피해를 입히며 [천역모 · 주력 제로 기습] 발동 시 보호막 반감 관통 고치명타 일격', 128, '🗡️', 'https://s4.anilist.co/file/anilistcdn/character/large/b162722-btzdghBizxKS.jpg', 6),
  ('jjk_geto', 'jjk', '게토 스구루', '특급 주저사 백귀야행', 'SR', 4, array['caster','tactician'], 470, 132, 118, '주령조술 · 백귀야행', 'shadow_summon', '개막 아군 전체 보호막 & 치명타율 +8% 지원 + [주령조술 · 백귀야행] 발동 시 전원 결계 및 공격력 상승', 128, '📿', 'https://s4.anilist.co/file/anilistcdn/character/large/b133699-FCnXaISgazAi.png', 7),
  ('jjk_hakari', 'jjk', '하카리 킨지', '좌살박도 불사신 잭팟', 'SR', 4, array['brawler','vanguard'], 510, 130, 122, '좌살박도 · 4분 11초 불사 도박', 'berserker_rage', '잃은 체력에 비례해 공격력이 최대 +95% 상승하며, 치명상 시 1회 체력 1 생존 + 즉시 100 EP 각성', 128, '🎰', 'https://s4.anilist.co/file/anilistcdn/character/large/b197584-fK7Jc6DLfx7e.jpg', 8),
  ('jjk_kashimo', 'jjk', '카시모 하지메', '뇌신 환수호박', 'SR', 4, array['brawler','caster'], 450, 142, 134, '환수호박 · 필중 뇌격', 'eight_gates_burst', '[환수호박 · 필중 뇌격] 발동 시 한계를 돌파해 공격력 +20% 각성 및 폭발적인 고치명타 연타', 128, '⚡', 'https://s4.anilist.co/file/anilistcdn/character/large/b248143-w5ZilMdkvpbe.jpg', 9),
  ('jjk_maki', 'jjk', '젠인 마키', '완전 각성 석혼도', 'SR', 4, array['swordsman','brawler'], 470, 136, 130, '석혼도 영혼 절단', 'giant_slayer', '고체력 적에게 추가 피해를 입히며 [석혼도 영혼 절단] 발동 시 보호막 반감 관통 고치명타 일격', 128, '⚔️', 'https://s4.anilist.co/file/anilistcdn/character/large/b134167-5TCytk45YByD.png', 10),
  ('jjk_yuji', 'jjk', '이타도리 유지', '흑섬에 선택받은 그릇', 'R', 3, array['brawler'], 430, 116, 114, '연속 흑섬 · 어주자', 'super_awakening', '필살기 [연속 흑섬 · 어주자] 발동 시 자가 치유(20%) + 공격력 영구 각성(+20%) 후 강력한 결정타', 116, '👊', 'https://s4.anilist.co/file/anilistcdn/character/large/b127212-FVm2tD0erQ5B.png', 11),
  ('jjk_megumi', 'jjk', '후시구로 메구미', '십종영법술사', 'R', 3, array['tactician','caster'], 390, 108, 112, '감합암예정 · 마허라 조복 의식', 'shadow_summon', '개막 아군 전체 보호막 & 치명타율 +8% 지원 + [감합암예정 · 마허라 조복 의식] 발동 시 전원 결계 및 공격력 상승', 116, '🐺', 'https://s4.anilist.co/file/anilistcdn/character/large/b126635-L0y3I92JSUkN.png', 12),
  ('jjk_choso', 'jjk', '쵸소우', '주태구상도 장남 적혈조술', 'R', 3, array['caster','brawler'], 415, 114, 114, '천혈 · 초신성', 'resonance_strike', '[천혈 · 초신성]로 대상과 인접 적(최대 3인)을 동시에 공명 타격하는 균형형 전술 스킬', 116, '🩸', 'https://s4.anilist.co/file/anilistcdn/character/large/b157116-2jYQf3y8NeTZ.png', 13),
  ('jjk_mahito', 'jjk', '마히토', '특급 주령 무위전변', 'R', 3, array['caster','tactician'], 410, 112, 116, '자폐원돈과 · 편살즉영체', 'decay_erosion', '[자폐원돈과 · 편살즉영체] 발동 시 대상의 모든 보호막과 무효화 배리어를 즉시 파괴하고 2턴간 [취약] 부여', 116, '🖐️', 'https://s4.anilist.co/file/anilistcdn/character/large/b133702-Y7JRG5vAvjIL.png', 14),
  ('jjk_jogo', 'jjk', '죠고', '대지의 두려움 개관철위산', 'R', 3, array['caster'], 385, 120, 112, '극번 · 운석', 'meteor_aoe', '필살기 [극번 · 운석]로 조준 대상과 양옆 인접 적(최대 3인)에게 고화력 광역 연쇄 폭격', 116, '🌋', 'https://s4.anilist.co/file/anilistcdn/character/large/b156991-niYjdp9CxO4w.png', 15),
  ('jjk_higuruma', 'jjk', '히구루마 히로미', '주복사처 · 처형인의 검', 'R', 3, array['tactician','swordsman'], 400, 110, 114, '주복사처 몰수 · 사형 선고', 'quirk_erase', '필살기 [주복사처 몰수 · 사형 선고] 발동 시 대상의 전술기·필살기를 2턴간 봉인하고 EP -35 감쇄 및 취약 부여', 116, '⚖️', 'https://s4.anilist.co/file/anilistcdn/character/large/b248818-G9R6TqqElpvG.png', 16),
  ('jjk_takaba', 'jjk', '타카바 후미히코', '초인 개그맨 코미디언', 'R', 3, array['support','caster'], 425, 102, 110, '웃기면 현실이 되는 술식', 'copy_counter', '기본 회피율 +18% 및 피격 시 45% 확률로 적의 공격을 흘려내며 날카로운 카운터 반격', 116, '🎭', 'https://s4.anilist.co/file/anilistcdn/character/large/b280467-w8N3PAfEJmnc.png', 17),
  ('jjk_nanami', 'jjk', '나나미 켄토', '1급 주술사 십획주법', 'N', 2, array['swordsman','tactician'], 340, 95, 104, '십획주법 · 시간외 노동', 'resonance_strike', '[십획주법 · 시간외 노동]로 대상과 인접 적(최대 3인)을 동시에 공명 타격하는 균형형 전술 스킬', 108, '👔', 'https://s4.anilist.co/file/anilistcdn/character/large/b133704-8wLTGjc234q2.png', 18),
  ('jjk_todo', 'jjk', '토도 아오이', '불의유희 베스트 프렌드', 'N', 2, array['brawler','support'], 370, 90, 106, '불의유희 박수 스왑', 'iron_fortress', '개막 최대 체력 32% 철벽 보호막 보유 + [불의유희 박수 스왑] 발동 시 도발 수호 및 아군 전체 보호막·공격력 강화', 108, '👏', 'https://s4.anilist.co/file/anilistcdn/character/large/b137975-6TH7PiLWJaqy.png', 19),
  ('jjk_inumaki', 'jjk', '이누마키 토게', '주언사 가문', 'N', 2, array['tactician','support'], 315, 88, 112, '주언 · 움직이지 마', 'quirk_erase', '필살기 [주언 · 움직이지 마] 발동 시 대상의 전술기·필살기를 2턴간 봉인하고 EP -35 감쇄 및 취약 부여', 108, '📢', 'https://s4.anilist.co/file/anilistcdn/character/large/b157115-kdhRYQdVhH95.png', 20),
  ('jjk_meimei', 'jjk', '메이메이', '흑조조술 버드 스트라이크', 'N', 2, array['tactician','swordsman'], 335, 96, 108, '신풍(버드 스트라이크)', 'flash_assassin', '도발을 무시하고 적 후열 핵심 딜러를 직접 노려 [신풍(버드 스트라이크)] 고치명타 암살 일격', 108, '🐦‍⬛', 'https://s4.anilist.co/file/anilistcdn/character/large/b157215-I3TQJu8nkDwD.jpg', 21),
  ('jjk_muta', 'jjk', '무타 코키치', '얼티밋 메카마루 절대형태', 'N', 2, array['caster','vanguard'], 365, 92, 96, '삼중대포 주력 방출', 'meteor_aoe', '필살기 [삼중대포 주력 방출]로 조준 대상과 양옆 인접 적(최대 3인)에게 고화력 광역 연쇄 폭격', 108, '🤖', 'https://s4.anilist.co/file/anilistcdn/character/large/b210154-nIn9DX39GFKP.jpg', 22),
  ('jjk_nobara', 'jjk', '쿠기사키 노바라', '추령주법 공명', 'N', 1, array['caster','support'], 260, 78, 100, '비녀 · 공명', 'resonance_strike', '[비녀 · 공명]로 대상과 인접 적(최대 3인)을 동시에 공명 타격하는 균형형 전술 스킬', 100, '🔨', 'https://s4.anilist.co/file/anilistcdn/character/large/b133700-f6sOO3TcgLV6.png', 23),
  ('jjk_shoko', 'jjk', '이에이리 쇼코', '고전 전담 반전술식 의사', 'N', 1, array['support'], 275, 66, 98, '반전술식 응급 처치', 'healing_blossom', '[반전술식 응급 처치] 발동 시 아군 전원의 체력을 대폭 회복하고 모든 약화(취약·봉인) 효과를 정화', 100, '🩺', 'https://s4.anilist.co/file/anilistcdn/character/large/b158154-UCqbiULli62P.png', 24),
  ('jjk_panda', 'jjk', '판다', '돌연변이 주해 고릴라 모드', 'N', 1, array['vanguard','brawler'], 290, 74, 96, '고릴라 코어 드러밍 비트', 'iron_fortress', '개막 최대 체력 32% 철벽 보호막 보유 + [고릴라 코어 드러밍 비트] 발동 시 도발 수호 및 아군 전체 보호막·공격력 강화', 100, '🐼', 'https://s4.anilist.co/file/anilistcdn/character/large/b137974-9qnK3DPrvLKh.jpg', 25),
  ('aot_eren', 'aot', '에렌 예거', '진격과 시조의 종미 거인', 'UR', 6, array['vanguard','caster'], 710, 178, 118, '시조의 외침 · 땅울림 진격', 'titan_rampage', '최대 체력 +18% & 개막 보호막 획득 + 피격될 때마다 적에게 즉시 반격 피해', 162, '🔥', 'https://s4.anilist.co/file/anilistcdn/character/large/b40882-dsj7IP943WFF.jpg', 1),
  ('aot_levi', 'aot', '리바이 아커만', '인류 최강의 병사', 'UR', 6, array['swordsman','tactician'], 620, 190, 148, '초고속 회전 입체기동 참격', 'giant_slayer', '고체력 적에게 추가 피해를 입히며 [초고속 회전 입체기동 참격] 발동 시 보호막 반감 관통 고치명타 일격', 162, '⚔️', 'https://s4.anilist.co/file/anilistcdn/character/large/b45627-CR68RyZmddGG.png', 2),
  ('aot_mikasa', 'aot', '미카사 아커만', '아커만 일족의 결단', 'SSR', 5, array['swordsman','brawler'], 545, 156, 136, '뇌창 · 일섬 목베기', 'flash_assassin', '도발을 무시하고 적 후열 핵심 딜러를 직접 노려 [뇌창 · 일섬 목베기] 고치명타 암살 일격', 142, '🧣', 'https://s4.anilist.co/file/anilistcdn/character/large/b40881-F3gr1PkreDvj.png', 3),
  ('aot_zeke', 'aot', '지크 예거', '왕가의 피 짐승 거인', 'SSR', 5, array['caster','tactician'], 565, 148, 114, '완벽한 투석 초토화 포격', 'meteor_aoe', '필살기 [완벽한 투석 초토화 포격]로 조준 대상과 양옆 인접 적(최대 3인)에게 고화력 광역 연쇄 폭격', 142, '🪨', 'https://s4.anilist.co/file/anilistcdn/character/large/b125661-FiqFvAtNlL0v.png', 4),
  ('aot_ymir_fritz', 'aot', '시조 유미르', '좌표의 길 창조자', 'SSR', 5, array['caster','support'], 575, 146, 118, '아홉 거인의 기원', 'shadow_summon', '개막 아군 전체 보호막 & 치명타율 +8% 지원 + [아홉 거인의 기원] 발동 시 전원 결계 및 공격력 상승', 142, '🌳', 'https://s4.anilist.co/file/anilistcdn/character/large/b199551-UNzb9vgcbOIx.png', 5),
  ('aot_armin', 'aot', '아르민 알레르토', '초대형 거인 조사병단장', 'SR', 4, array['caster','tactician'], 480, 136, 112, '초대형 거인 대폭발 변신', 'meteor_aoe', '필살기 [초대형 거인 대폭발 변신]로 조준 대상과 양옆 인접 적(최대 3인)에게 고화력 광역 연쇄 폭격', 128, '💥', 'https://s4.anilist.co/file/anilistcdn/character/large/b46494-g7xYYuBtYPnO.png', 6),
  ('aot_erwin', 'aot', '엘빈 스미스', '제13대 조사병단장', 'SR', 4, array['tactician','support'], 465, 124, 118, '심장을 바쳐라 최후 돌격', 'undying_rider', '전열 배치 시 개막 아군 전체 보호막 + 전사 시 남은 동료 전원 공격력 +22% 및 EP +20 유산 계승', 128, '🚩', 'https://s4.anilist.co/file/anilistcdn/character/large/b46496-Mu86MENd5wNB.png', 7),
  ('aot_reiner', 'aot', '라이너 브라운', '불굴의 갑옷 거인', 'SR', 4, array['vanguard'], 530, 124, 98, '전신 경질화 방패 태클', 'iron_fortress', '개막 최대 체력 32% 철벽 보호막 보유 + [전신 경질화 방패 태클] 발동 시 도발 수호 및 아군 전체 보호막·공격력 강화', 128, '🛡️', 'https://s4.anilist.co/file/anilistcdn/character/large/b46484-P6A2GjNQn49F.png', 8),
  ('aot_annie', 'aot', '애니 레온하트', '여성형 거인의 격투기', 'SR', 4, array['brawler','swordsman'], 460, 134, 126, '경질화 무에타이 카운터', 'copy_counter', '기본 회피율 +18% 및 피격 시 45% 확률로 적의 공격을 흘려내며 날카로운 카운터 반격', 128, '💎', 'https://s4.anilist.co/file/anilistcdn/character/large/b46490-tan274Ifc1Jf.jpg', 9),
  ('aot_bertolt', 'aot', '베르톨트 후버', '초대형 열풍 증기', 'SR', 4, array['vanguard','caster'], 510, 128, 96, '초고열 증기 방출', 'malevolent_cleave', '필살기 [초고열 증기 방출] 발동 시 적 진영 전체를 베어 가르고 최대 체력 비례 출혈 추가 피해', 128, '♨️', 'https://s4.anilist.co/file/anilistcdn/character/large/b46488-wm6HvkdkHoZu.jpg', 10),
  ('aot_kenny', 'aot', '케니 아커만', '절단마 대인 입체기동', 'R', 3, array['tactician','swordsman'], 395, 120, 128, '대인 입체기동 산탄 사격', 'flash_assassin', '도발을 무시하고 적 후열 핵심 딜러를 직접 노려 [대인 입체기동 산탄 사격] 고치명타 암살 일격', 116, '🤠', 'https://s4.anilist.co/file/anilistcdn/character/large/127443-aVMXGOchpsvj.png', 11),
  ('aot_porco', 'aot', '포르코 갤리어드', '맹렬한 턱 거인', 'R', 3, array['brawler','swordsman'], 405, 118, 128, '경질화 발톱 강습', 'decay_erosion', '[경질화 발톱 강습] 발동 시 대상의 모든 보호막과 무효화 배리어를 즉시 파괴하고 2턴간 [취약] 부여', 116, '🦷', 'https://s4.anilist.co/file/anilistcdn/character/large/b125662-an9dgh4LZ016.png', 12),
  ('aot_pieck', 'aot', '피크 핑거', '차력 거인 중기관총반', 'R', 3, array['tactician','support'], 420, 106, 118, '장갑 중기관총 엄호 사격', 'resonance_strike', '[장갑 중기관총 엄호 사격]로 대상과 인접 적(최대 3인)을 동시에 공명 타격하는 균형형 전술 스킬', 116, '🎯', 'https://s4.anilist.co/file/anilistcdn/character/large/b125603-Z2rgiHUGbAmY.png', 13),
  ('aot_falco', 'aot', '팔코 그라이스', '하늘을 나는 날개 턱 거인', 'R', 3, array['brawler','support'], 410, 110, 124, '활강 급강하 구조', 'plus_ultra_smash', '아군이 위기(체력 52% 이하)에 빠지면 긴급 보호막 지원 & 자신의 EP +35 충전 후 [활강 급강하 구조] 강타', 116, '🦅', 'https://s4.anilist.co/file/anilistcdn/character/large/b125660-mrmpOJLjJIkv.jpg', 14),
  ('aot_ymir', 'aot', '유미르', '자유를 택한 선대 턱 거인', 'R', 3, array['brawler'], 415, 112, 122, '민첩한 기습 물어뜯기', 'eight_gates_burst', '[민첩한 기습 물어뜯기] 발동 시 한계를 돌파해 공격력 +20% 각성 및 폭발적인 고치명타 연타', 116, '⚡', 'https://s4.anilist.co/file/anilistcdn/character/large/b71479-huCD908XIdqv.png', 15),
  ('aot_grisha', 'aot', '그리샤 예거', '선대 진격의 거인 계승자', 'R', 3, array['vanguard','brawler'], 450, 114, 102, '왕가 탈환의 진격', 'titan_rampage', '최대 체력 +18% & 개막 보호막 획득 + 피격될 때마다 적에게 즉시 반격 피해', 116, '🗝️', 'https://s4.anilist.co/file/anilistcdn/character/large/b62477-3AHBGul9bXK8.jpg', 16),
  ('aot_mike', 'aot', '미케 자카리아스', '조사병단 No.2 후각 에이스', 'R', 3, array['swordsman'], 420, 116, 118, '선제 감지 연쇄 토벌', 'giant_slayer', '고체력 적에게 추가 피해를 입히며 [선제 감지 연쇄 토벌] 발동 시 보호막 반감 관통 고치명타 일격', 116, '🗡️', 'https://s4.anilist.co/file/anilistcdn/character/large/71119.jpg', 17),
  ('aot_hange', 'aot', '한지 조에', '제14대 조사병단장', 'N', 2, array['tactician','support'], 335, 92, 108, '신형 뇌창 연쇄 기폭', 'decay_erosion', '[신형 뇌창 연쇄 기폭] 발동 시 대상의 모든 보호막과 무효화 배리어를 즉시 파괴하고 2턴간 [취약] 부여', 108, '🥽', 'https://s4.anilist.co/file/anilistcdn/character/large/b71121-7R7CnQd3lHgt.png', 18),
  ('aot_jean', 'aot', '장 키르슈타인', '현실주의 현장 지휘관', 'N', 2, array['tactician','swordsman'], 345, 92, 110, '합동 뇌창 일제 사격', 'resonance_strike', '[합동 뇌창 일제 사격]로 대상과 인접 적(최대 3인)을 동시에 공명 타격하는 균형형 전술 스킬', 108, '🎖️', 'https://s4.anilist.co/file/anilistcdn/character/large/b46498-ritqAj9FW6jX.png', 19),
  ('aot_gabi', 'aot', '가비 브라운', '마레 전사 후보생 저격수', 'N', 2, array['tactician'], 315, 98, 112, '대전차 소총 정밀 저격', 'giant_slayer', '고체력 적에게 추가 피해를 입히며 [대전차 소총 정밀 저격] 발동 시 보호막 반감 관통 고치명타 일격', 108, '🔫', 'https://s4.anilist.co/file/anilistcdn/character/large/b125659-O37MZQWibV7g.png', 20),
  ('aot_floch', 'aot', '플록 포스터', '예거파 돌격 지휘', 'N', 2, array['swordsman'], 335, 94, 108, '결사의 뇌창 강습', 'eight_gates_burst', '[결사의 뇌창 강습] 발동 시 한계를 돌파해 공격력 +20% 각성 및 폭발적인 고치명타 연타', 108, '🔥', 'https://s4.anilist.co/file/anilistcdn/character/large/b127703-qNIccR0yPZKu.png', 21),
  ('aot_petra', 'aot', '페트라 랄', '리바이반 정예 대원', 'N', 2, array['swordsman','support'], 325, 90, 114, '리바이반 연계 진형', 'shadow_summon', '개막 아군 전체 보호막 & 치명타율 +8% 지원 + [리바이반 연계 진형] 발동 시 전원 결계 및 공격력 상승', 108, '🍃', 'https://s4.anilist.co/file/anilistcdn/character/large/n62501-CfTtAAgs64nE.jpg', 22),
  ('aot_sasha', 'aot', '사샤 브라우스', '숲의 사냥꾼 명궁', 'N', 1, array['tactician','support'], 255, 78, 110, '명사수의 엄호 화살', 'undying_rider', '전열 배치 시 개막 아군 전체 보호막 + 전사 시 남은 동료 전원 공격력 +22% 및 EP +20 유산 계승', 100, '🏹', 'https://s4.anilist.co/file/anilistcdn/character/large/b45887-QPtJH0KwqthW.jpg', 23),
  ('aot_connie', 'aot', '코니 스프링거', '기민한 입체기동 정찰병', 'N', 1, array['swordsman'], 265, 76, 112, '초근접 트윈 블레이드', 'flash_assassin', '도발을 무시하고 적 후열 핵심 딜러를 직접 노려 [초근접 트윈 블레이드] 고치명타 암살 일격', 100, '⚔️', 'https://s4.anilist.co/file/anilistcdn/character/large/n46486-izhPjzut6WCZ.png', 24),
  ('aot_historia', 'aot', '히스토리아 레이스', '벽 안의 진정한 여왕', 'N', 1, array['support'], 275, 66, 100, '여왕의 축복과 구호', 'healing_blossom', '[여왕의 축복과 구호] 발동 시 아군 전원의 체력을 대폭 회복하고 모든 약화(취약·봉인) 효과를 정화', 100, '👑', 'https://s4.anilist.co/file/anilistcdn/character/large/b62481-ZZDa7vn17lMU.png', 25),
  ('naruto_naruto', 'naruto', '우즈마키 나루토', '7대 호카게 · 바리온 모드', 'UR', 6, array['brawler','caster'], 665, 184, 136, '바리온 모드 · 육도 초대옥 나선수리검', 'super_awakening', '필살기 [바리온 모드 · 육도 초대옥 나선수리검] 발동 시 자가 치유(20%) + 공격력 영구 각성(+20%) 후 강력한 결정타', 162, '🍥', 'https://s4.anilist.co/file/anilistcdn/character/large/b17-phjcWCkRuIhu.png', 1),
  ('naruto_madara', 'naruto', '우치하 마다라', '육도 십미 인주력 · 윤회안', 'UR', 6, array['caster','vanguard'], 680, 186, 128, '천애진성 · 윤묘 변옥', 'conqueror_haki', '개막 패기로 적 전체 공격력을 위압 감소시키고, [천애진성 · 윤묘 변옥]로 적 전체 폭격(저체력 적 처형 보너스)', 162, '👁️', 'https://s4.anilist.co/file/anilistcdn/character/large/b53901-HnRKSoHMG5Vg.png', 2),
  ('naruto_sasuke', 'naruto', '우치하 사스케', '윤회사륜안 그림자 호카게', 'SSR', 5, array['swordsman','caster'], 545, 160, 138, '인드라의 화살 · 아메노테지카라', 'flash_assassin', '도발을 무시하고 적 후열 핵심 딜러를 직접 노려 [인드라의 화살 · 아메노테지카라] 고치명타 암살 일격', 142, '⚡', 'https://s4.anilist.co/file/anilistcdn/character/large/b13-SISLEw1oAD7a.png', 3),
  ('naruto_hashirama', 'naruto', '센쥬 하시라마', '초대 호카게 · 닌자의 신', 'SSR', 5, array['vanguard','caster'], 605, 150, 118, '선법 목둔 · 진수천수 정상화불', 'titan_rampage', '최대 체력 +18% & 개막 보호막 획득 + 피격될 때마다 적에게 즉시 반격 피해', 142, '🌲', 'https://s4.anilist.co/file/anilistcdn/character/large/n12464-fcgqkCPZoREw.png', 4),
  ('naruto_minato', 'naruto', '나미카제 미나토', '4대 호카게 금빛 섬광', 'SSR', 5, array['tactician','swordsman'], 525, 156, 146, '비뢰신의 술 · 시공 질풍섬광연의 단', 'flash_assassin', '도발을 무시하고 적 후열 핵심 딜러를 직접 노려 [비뢰신의 술 · 시공 질풍섬광연의 단] 고치명타 암살 일격', 142, '✨', 'https://s4.anilist.co/file/anilistcdn/character/large/b2535-Xq9WKNPJQEt3.png', 5),
  ('naruto_itachi', 'naruto', '우치하 이타치', '만화경 사륜안의 진실', 'SR', 4, array['tactician','caster'], 445, 136, 130, '츠쿠요미 · 토츠카의 검 봉인', 'quirk_erase', '필살기 [츠쿠요미 · 토츠카의 검 봉인] 발동 시 대상의 전술기·필살기를 2턴간 봉인하고 EP -35 감쇄 및 취약 부여', 128, '🐦‍⬛', 'https://s4.anilist.co/file/anilistcdn/character/large/b14-9Kb1E5oel1ke.png', 6),
  ('naruto_obito', 'naruto', '우치하 오비토', '카무이 시공간 인술', 'SR', 4, array['tactician','vanguard'], 480, 132, 122, '카무이 허상화 반격', 'infinity_barrier', '개막 절대 배리어(직격 2회 무효) + 필살기 발동 시 [카무이 허상화 반격] 방어 무시 전체 폭격 및 배리어 재충전', 128, '🌀', 'https://s4.anilist.co/file/anilistcdn/character/large/b3149-j6cl8A9yup51.png', 7),
  ('naruto_pain', 'naruto', '페인', '아카츠키 수장 윤회안', 'SR', 4, array['caster'], 470, 136, 116, '초 신라천정 · 지폭천성', 'meteor_aoe', '필살기 [초 신라천정 · 지폭천성]로 조준 대상과 양옆 인접 적(최대 3인)에게 고화력 광역 연쇄 폭격', 128, '🔮', 'https://s4.anilist.co/file/anilistcdn/character/large/b3180-ITMGBLWNBOgV.png', 8),
  ('naruto_jiraiya', 'naruto', '지라이야', '전설의 3닌자 두꺼비 선인', 'SR', 4, array['caster','brawler'], 485, 134, 118, '선인 모드 · 초대옥 나선환', 'plus_ultra_smash', '아군이 위기(체력 52% 이하)에 빠지면 긴급 보호막 지원 & 자신의 EP +35 충전 후 [선인 모드 · 초대옥 나선환] 강타', 128, '🐸', 'https://s4.anilist.co/file/anilistcdn/character/large/b2423-RO5MyoXSA9OL.png', 9),
  ('naruto_guy', 'naruto', '마이트 가이', '팔문둔갑 붉은 맹수', 'SR', 4, array['brawler'], 465, 144, 134, '팔문둔갑의 진 · 밤가이', 'eight_gates_burst', '[팔문둔갑의 진 · 밤가이] 발동 시 한계를 돌파해 공격력 +20% 각성 및 폭발적인 고치명타 연타', 128, '🐉', 'https://s4.anilist.co/file/anilistcdn/character/large/b307-xieUEdhdTVwQ.png', 10),
  ('naruto_kakashi', 'naruto', '하타케 카카시', '6대 호카게 카피 닌자', 'R', 3, array['tactician','swordsman'], 400, 114, 122, '카무이 뇌절', 'copy_counter', '기본 회피율 +18% 및 피격 시 45% 확률로 적의 공격을 흘려내며 날카로운 카운터 반격', 116, '🎭', 'https://s4.anilist.co/file/anilistcdn/character/large/b85-mkVBh2yjxjmx.png', 11),
  ('naruto_tsunade', 'naruto', '센쥬 츠나데', '5대 호카게 백호의 술', 'R', 3, array['support','brawler'], 435, 108, 108, '창조재생 · 카츠유 광역 치유', 'healing_blossom', '[창조재생 · 카츠유 광역 치유] 발동 시 아군 전원의 체력을 대폭 회복하고 모든 약화(취약·봉인) 효과를 정화', 116, '🍶', 'https://s4.anilist.co/file/anilistcdn/character/large/b2767-r61Cj9v8I0wl.png', 12),
  ('naruto_orochimaru', 'naruto', '오로치마루', '불사의 금술 탐구자', 'R', 3, array['caster','tactician'], 410, 112, 118, '팔기지술 · 초체검 침식', 'decay_erosion', '[팔기지술 · 초체검 침식] 발동 시 대상의 모든 보호막과 무효화 배리어를 즉시 파괴하고 2턴간 [취약] 부여', 116, '🐍', 'https://s4.anilist.co/file/anilistcdn/character/large/n2455-V9tLMS3TIgJW.png', 13),
  ('naruto_tobirama', 'naruto', '센쥬 토비라마', '2대 호카게 금술 창시자', 'R', 3, array['tactician','swordsman'], 410, 116, 128, '비뢰신 베기 · 수둔 수단파', 'giant_slayer', '고체력 적에게 추가 피해를 입히며 [비뢰신 베기 · 수둔 수단파] 발동 시 보호막 반감 관통 고치명타 일격', 116, '🌊', 'https://s4.anilist.co/file/anilistcdn/character/large/n12465-y8ByDAvzC5cA.png', 14),
  ('naruto_kurama', 'naruto', '쿠라마', '구미호 미수옥', 'R', 3, array['caster','vanguard'], 460, 118, 108, '초대형 미수옥 포격', 'meteor_aoe', '필살기 [초대형 미수옥 포격]로 조준 대상과 양옆 인접 적(최대 3인)에게 고화력 광역 연쇄 폭격', 116, '🦊', 'https://s4.anilist.co/file/anilistcdn/character/large/b7407-D8MYzhbuy8zu.jpg', 15),
  ('naruto_deidara', 'naruto', '데이다라', '폭발은 예술이다 기폭점토', 'R', 3, array['caster'], 380, 120, 116, 'C4 가루라 · 궁극 예술 폭발', 'malevolent_cleave', '필살기 [C4 가루라 · 궁극 예술 폭발] 발동 시 적 진영 전체를 베어 가르고 최대 체력 비례 출혈 추가 피해', 116, '💣', 'https://s4.anilist.co/file/anilistcdn/character/large/b1902-JsEFRFwjmtZJ.png', 16),
  ('naruto_sasori', 'naruto', '사소리', '붉은 모래 백기조연', 'R', 3, array['tactician','caster'], 395, 112, 114, '적비기 백기조연 맹독', 'decay_erosion', '[적비기 백기조연 맹독] 발동 시 대상의 모든 보호막과 무효화 배리어를 즉시 파괴하고 2턴간 [취약] 부여', 116, '🎎', 'https://s4.anilist.co/file/anilistcdn/character/large/b1900-Dpd9wVWtlvIx.png', 17),
  ('naruto_gaara', 'naruto', '가아라', '5대 카제카게 모래 방패', 'N', 2, array['vanguard','caster'], 385, 84, 94, '사박궤 · 모래의 절대방어', 'iron_fortress', '개막 최대 체력 32% 철벽 보호막 보유 + [사박궤 · 모래의 절대방어] 발동 시 도발 수호 및 아군 전체 보호막·공격력 강화', 108, '🏜️', 'https://s4.anilist.co/file/anilistcdn/character/large/b1662-4E5J0LX9jZKZ.png', 18),
  ('naruto_shikamaru', 'naruto', '나라 시카마루', '천재 군사 그림자 포박', 'N', 2, array['tactician'], 320, 86, 110, '그림자 흉내술 전술 봉쇄', 'quirk_erase', '필살기 [그림자 흉내술 전술 봉쇄] 발동 시 대상의 전술기·필살기를 2턴간 봉인하고 EP -35 감쇄 및 취약 부여', 108, '♟️', 'https://s4.anilist.co/file/anilistcdn/character/large/b2007-QaesJlIZDifj.jpg', 19),
  ('naruto_lee', 'naruto', '록 리', '노력의 천재 취권·연화', 'N', 2, array['brawler'], 345, 96, 124, '표연화 · 이연화 고속 체술', 'eight_gates_burst', '[표연화 · 이연화 고속 체술] 발동 시 한계를 돌파해 공격력 +20% 각성 및 폭발적인 고치명타 연타', 108, '🥋', 'https://s4.anilist.co/file/anilistcdn/character/large/b306-oUTOO45xInXt.png', 20),
  ('naruto_neji', 'naruto', '휴우가 네지', '백안의 천재 유권법', 'N', 2, array['brawler','tactician'], 340, 92, 116, '팔괘 64장 · 회천 반사', 'copy_counter', '기본 회피율 +18% 및 피격 시 45% 확률로 적의 공격을 흘려내며 날카로운 카운터 반격', 108, '☯️', 'https://s4.anilist.co/file/anilistcdn/character/large/b1694-TL4obouDwJ7k.jpg', 21),
  ('naruto_zabuza', 'naruto', '모모치 자부자', '안개 마을 귀인 참수대도', 'N', 2, array['swordsman'], 355, 96, 108, '무음살인술 참수 일격', 'berserker_rage', '잃은 체력에 비례해 공격력이 최대 +95% 상승하며, 치명상 시 1회 체력 1 생존 + 즉시 100 EP 각성', 108, '🌫️', 'https://s4.anilist.co/file/anilistcdn/character/large/b728-zHw77BzLzQKT.jpg', 22),
  ('naruto_sakura', 'naruto', '하루노 사쿠라', '백호의 인 괴력 의료닌자', 'N', 1, array['support','brawler'], 275, 74, 100, '백호의 인 응급 치유', 'healing_blossom', '[백호의 인 응급 치유] 발동 시 아군 전원의 체력을 대폭 회복하고 모든 약화(취약·봉인) 효과를 정화', 100, '🌸', 'https://s4.anilist.co/file/anilistcdn/character/large/b145-IorfpI8arxeX.png', 23),
  ('naruto_hinata', 'naruto', '휴우가 히나타', '백안 유보쌍사권', 'N', 1, array['support','brawler'], 270, 72, 104, '수호팔괘 64장 엄호', 'shadow_summon', '개막 아군 전체 보호막 & 치명타율 +8% 지원 + [수호팔괘 64장 엄호] 발동 시 전원 결계 및 공격력 상승', 100, '🤍', 'https://s4.anilist.co/file/anilistcdn/character/large/b1555-Q41GLTV3FvYF.png', 24),
  ('naruto_konan', 'naruto', '코난', '신의 천사 식신지무', 'N', 1, array['caster','support'], 260, 76, 108, '식신지무 신의 기폭찰', 'resonance_strike', '[식신지무 신의 기폭찰]로 대상과 인접 적(최대 3인)을 동시에 공명 타격하는 균형형 전술 스킬', 100, '📄', 'https://s4.anilist.co/file/anilistcdn/character/large/3179-YVD5zJSYrnPg.jpg', 25),
  ('op_luffy', 'onepiece', '몽키 D. 루피', '사황 · 태양의 신 니카 기어 5', 'UR', 6, array['brawler'], 675, 184, 134, '고무고무 바즈랑 건', 'super_awakening', '필살기 [고무고무 바즈랑 건] 발동 시 자가 치유(20%) + 공격력 영구 각성(+20%) 후 강력한 결정타', 162, '👒', 'https://s4.anilist.co/file/anilistcdn/character/large/b40-MNypXsxSRb1R.png', 1),
  ('op_roger', 'onepiece', '골 D. 로저', '전설의 해적왕', 'UR', 6, array['swordsman','brawler'], 665, 190, 136, '해적왕의 패왕색 · 카무사리', 'conqueror_haki', '개막 패기로 적 전체 공격력을 위압 감소시키고, [해적왕의 패왕색 · 카무사리]로 적 전체 폭격(저체력 적 처형 보너스)', 162, '👑', 'https://s4.anilist.co/file/anilistcdn/character/large/b4883-0t76xH00sehO.png', 2),
  ('op_whitebeard', 'onepiece', '에드워드 뉴게이트', '세계 최강의 사나이 흰수염', 'SSR', 5, array['vanguard','brawler'], 630, 158, 110, '흔들흔들 열매 · 대해진 격진', 'titan_rampage', '최대 체력 +18% & 개막 보호막 획득 + 피격될 때마다 적에게 즉시 반격 피해', 142, '🌊', 'https://s4.anilist.co/file/anilistcdn/character/large/b2751-NnzW0N2vCTjX.jpg', 3),
  ('op_kaido', 'onepiece', '카이도', '지상 최강의 생물 백수', 'SSR', 5, array['vanguard','brawler'], 640, 154, 114, '뇌명팔괘 · 화룡대거', 'titan_rampage', '최대 체력 +18% & 개막 보호막 획득 + 피격될 때마다 적에게 즉시 반격 피해', 142, '🐲', 'https://s4.anilist.co/file/anilistcdn/character/large/b46109-MT7Hm4Bk93In.png', 4),
  ('op_shanks', 'onepiece', '샹크스', '붉은 머리 해적단 대두목', 'SSR', 5, array['swordsman','tactician'], 545, 160, 134, '패왕색 견문살해 · 카무사리', 'conqueror_haki', '개막 패기로 적 전체 공격력을 위압 감소시키고, [패왕색 견문살해 · 카무사리]로 적 전체 폭격(저체력 적 처형 보너스)', 142, '🗡️', 'https://s4.anilist.co/file/anilistcdn/character/large/b727-wUJx7M1z5xON.png', 5),
  ('op_teach', 'onepiece', '마샬 D. 티치', '어둠과 지진의 사황 검은수염', 'SR', 4, array['caster','vanguard'], 510, 138, 104, '크로우즈 · 쌍열매 격진 붕괴', 'decay_erosion', '[크로우즈 · 쌍열매 격진 붕괴] 발동 시 대상의 모든 보호막과 무효화 배리어를 즉시 파괴하고 2턴간 [취약] 부여', 128, '🌑', 'https://s4.anilist.co/file/anilistcdn/character/large/b3331-7ZJDc4BNv9Yp.jpg', 6),
  ('op_mihawk', 'onepiece', '쥬라큘 미호크', '세계 최강의 검사 흑도 요루', 'SR', 4, array['swordsman'], 460, 144, 128, '흑도 요루 · 세계 제일의 참격', 'giant_slayer', '고체력 적에게 추가 피해를 입히며 [흑도 요루 · 세계 제일의 참격] 발동 시 보호막 반감 관통 고치명타 일격', 128, '✝️', 'https://s4.anilist.co/file/anilistcdn/character/large/n2064-OpnF4nLi6bvL.png', 7),
  ('op_garp', 'onepiece', '몽키 D. 가프', '해군의 영웅 철권', 'SR', 4, array['brawler','vanguard'], 500, 140, 120, '패왕색 주먹 · 갤럭시 임팩트', 'meteor_aoe', '필살기 [패왕색 주먹 · 갤럭시 임팩트]로 조준 대상과 양옆 인접 적(최대 3인)에게 고화력 광역 연쇄 폭격', 128, '👊', 'https://s4.anilist.co/file/anilistcdn/character/large/b8064-dPltKaZ8RAsj.jpg', 8),
  ('op_sakazuki', 'onepiece', '사카즈키', '해군 원수 아카이누 마그마', 'SR', 4, array['caster','brawler'], 495, 142, 110, '대분화 · 유성화산', 'malevolent_cleave', '필살기 [대분화 · 유성화산] 발동 시 적 진영 전체를 베어 가르고 최대 체력 비례 출혈 추가 피해', 128, '🌋', 'https://s4.anilist.co/file/anilistcdn/character/large/b22687-tCQVpj6wZhRk.jpg', 9),
  ('op_zoro', 'onepiece', '롤로노아 조로', '염왕 삼도류 패왕색 검호', 'SR', 4, array['swordsman'], 480, 140, 120, '염왕삼도류 · 일천삼백만 세계', 'berserker_rage', '잃은 체력에 비례해 공격력이 최대 +95% 상승하며, 치명상 시 1회 체력 1 생존 + 즉시 100 EP 각성', 128, '⚔️', 'https://s4.anilist.co/file/anilistcdn/character/large/b62-S7oAeA9WInjV.png', 10),
  ('op_rayleigh', 'onepiece', '실버즈 레일리', '해적왕의 오른팔 명왕', 'R', 3, array['swordsman','tactician'], 415, 116, 124, '명왕의 유앵 내부 파괴', 'copy_counter', '기본 회피율 +18% 및 피격 시 45% 확률로 적의 공격을 흘려내며 날카로운 카운터 반격', 116, '🥈', 'https://s4.anilist.co/file/anilistcdn/character/large/b17142-OXOpztWZIE2A.png', 11),
  ('op_kuzan', 'onepiece', '쿠잔', '얼음얼음 열매 아오키지', 'R', 3, array['caster','vanguard'], 430, 114, 110, '아이스 에이지 빙하기', 'meteor_aoe', '필살기 [아이스 에이지 빙하기]로 조준 대상과 양옆 인접 적(최대 3인)에게 고화력 광역 연쇄 폭격', 116, '❄️', 'https://s4.anilist.co/file/anilistcdn/character/large/b2752-0ENS2a39muDz.png', 12),
  ('op_borsalino', 'onepiece', '보르살리노', '번쩍번쩍 열매 해군 대장 키자루', 'R', 3, array['caster','tactician'], 400, 116, 136, '팔척경곡옥 광속 사격', 'flash_assassin', '도발을 무시하고 적 후열 핵심 딜러를 직접 노려 [팔척경곡옥 광속 사격] 고치명타 암살 일격', 116, '✨', 'https://s4.anilist.co/file/anilistcdn/character/large/b21093-Pc4kOjUn3ZkZ.png', 13),
  ('op_sanji', 'onepiece', '상디', '마신풍각 검은 다리', 'R', 3, array['brawler'], 420, 118, 130, '이프리트 잠브 푸른 불꽃 연격', 'eight_gates_burst', '[이프리트 잠브 푸른 불꽃 연격] 발동 시 한계를 돌파해 공격력 +20% 각성 및 폭발적인 고치명타 연타', 116, '🔥', 'https://s4.anilist.co/file/anilistcdn/character/large/b305-6lisPmHtCnLT.png', 14),
  ('op_law', 'onepiece', '트라팔가 로', '오페오페 열매 죽음의 외과의', 'R', 3, array['tactician','swordsman'], 395, 114, 118, 'K·ROOM 펑크 비이', 'decay_erosion', '[K·ROOM 펑크 비이] 발동 시 대상의 모든 보호막과 무효화 배리어를 즉시 파괴하고 2턴간 [취약] 부여', 116, '💠', 'https://s4.anilist.co/file/anilistcdn/character/large/b13767-U604OJN9dxCn.jpg', 15),
  ('op_ace', 'onepiece', '포트거스 D. 에이스', '흰수염 2번대 대장 화권', 'R', 3, array['caster','brawler'], 405, 116, 116, '대염계 · 염제', 'meteor_aoe', '필살기 [대염계 · 염제]로 조준 대상과 양옆 인접 적(최대 3인)에게 고화력 광역 연쇄 폭격', 116, '☀️', 'https://s4.anilist.co/file/anilistcdn/character/large/b2072-Lc6jEdsueJUK.jpg', 16),
  ('op_katakuri', 'onepiece', '샬롯 카타쿠리', '미래를 보는 견문색 쫀득 열매', 'R', 3, array['brawler','tactician'], 430, 116, 122, '미래 예지 참절떡 카운터', 'copy_counter', '기본 회피율 +18% 및 피격 시 45% 확률로 적의 공격을 흘려내며 날카로운 카운터 반격', 116, '🍩', 'https://s4.anilist.co/file/anilistcdn/character/large/b124077-TODX2ThCdyx2.png', 17),
  ('op_sabo', 'onepiece', '사보', '혁명군 참모총장 용조권', 'N', 2, array['brawler','caster'], 350, 96, 114, '화염 용왕 · 용의 숨결', 'giant_slayer', '고체력 적에게 추가 피해를 입히며 [화염 용왕 · 용의 숨결] 발동 시 보호막 반감 관통 고치명타 일격', 108, '🎩', 'https://s4.anilist.co/file/anilistcdn/character/large/b32893-3weZS61cdwLD.png', 18),
  ('op_yamato', 'onepiece', '야마토', '이누이누 열매 대입진신 오오구치', 'N', 2, array['vanguard','brawler'], 375, 94, 108, '경산팔괘 · 빙하 장갑', 'iron_fortress', '개막 최대 체력 32% 철벽 보호막 보유 + [경산팔괘 · 빙하 장갑] 발동 시 도발 수호 및 아군 전체 보호막·공격력 강화', 108, '🐺', 'https://s4.anilist.co/file/anilistcdn/character/large/b176840-8KRqXXLJeLOg.png', 19),
  ('op_hancock', 'onepiece', '보아 핸콕', '해적 여제 매료매료 석화', 'N', 2, array['tactician','brawler'], 330, 92, 114, '슬레이브 애로우 석화 봉인', 'quirk_erase', '필살기 [슬레이브 애로우 석화 봉인] 발동 시 대상의 전술기·필살기를 2턴간 봉인하고 EP -35 감쇄 및 취약 부여', 108, '🐍', 'https://s4.anilist.co/file/anilistcdn/character/large/b16342-kVOF6V5Q94go.png', 20),
  ('op_robin', 'onepiece', '니코 로빈', '악마의 아이 꽃꽃 열매', 'N', 2, array['tactician','support'], 330, 90, 106, '데모니오 플뢰르 그랜드 자쿠지', 'resonance_strike', '[데모니오 플뢰르 그랜드 자쿠지]로 대상과 인접 적(최대 3인)을 동시에 공명 타격하는 균형형 전술 스킬', 108, '🌺', 'https://s4.anilist.co/file/anilistcdn/character/large/b61-ywXUyyocEEqt.png', 21),
  ('op_jinbe', 'onepiece', '징베', '바다의 협객 조타수', 'N', 2, array['vanguard','brawler'], 390, 88, 94, '어인공수도 오의 무뢰관', 'iron_fortress', '개막 최대 체력 32% 철벽 보호막 보유 + [어인공수도 오의 무뢰관] 발동 시 도발 수호 및 아군 전체 보호막·공격력 강화', 108, '🌊', 'https://s4.anilist.co/file/anilistcdn/character/large/b18938-yZANEfjsVhW4.png', 22),
  ('op_chopper', 'onepiece', '토니토니 쵸파', '밀짚모자 일당 만능 선의', 'N', 1, array['support'], 280, 70, 98, '럼블볼 만능 응급 치료', 'healing_blossom', '[럼블볼 만능 응급 치료] 발동 시 아군 전원의 체력을 대폭 회복하고 모든 약화(취약·봉인) 효과를 정화', 100, '🩺', 'https://s4.anilist.co/file/anilistcdn/character/large/b309-H64NhbJ2ywIQ.jpg', 23),
  ('op_nami', 'onepiece', '나미', '제우스 크리마 택트 항해사', 'N', 1, array['caster','support'], 255, 80, 104, '제우스 브리즈 템포 낙뢰', 'resonance_strike', '[제우스 브리즈 템포 낙뢰]로 대상과 인접 적(최대 3인)을 동시에 공명 타격하는 균형형 전술 스킬', 100, '⛈️', 'https://s4.anilist.co/file/anilistcdn/character/large/b723-vp5hPptgnNEC.png', 24),
  ('op_usopp', 'onepiece', '우솝', '갓 우솝 저격왕 팝 그린', 'N', 1, array['tactician','support'], 260, 74, 106, '초장거리 수면성·폭발성 저격', 'undying_rider', '전열 배치 시 개막 아군 전체 보호막 + 전사 시 남은 동료 전원 공격력 +22% 및 EP +20 유산 계승', 100, '🎯', 'https://s4.anilist.co/file/anilistcdn/character/large/b724-GFGgI9AJQkfy.jpg', 25),
  ('bl_ichigo', 'bleach', '쿠로사키 이치고', '사신·퀸시·호로 진 천쇄참월', 'UR', 6, array['swordsman'], 660, 188, 138, '혼왕 융합 · 그랑 레이 세로 월아천충', 'super_awakening', '필살기 [혼왕 융합 · 그랑 레이 세로 월아천충] 발동 시 자가 치유(20%) + 공격력 영구 각성(+20%) 후 강력한 결정타', 162, '🌙', 'https://s4.anilist.co/file/anilistcdn/character/large/b5-a7bkJgjhhigE.png', 1),
  ('bl_yhwach', 'bleach', '유하바하', '퀸시의 시조 전지전능 디 올마이티', 'UR', 6, array['caster','tactician'], 670, 184, 132, '디 올마이티 · 미래 개변 침식', 'infinity_barrier', '개막 절대 배리어(직격 2회 무효) + 필살기 발동 시 [디 올마이티 · 미래 개변 침식] 방어 무시 전체 폭격 및 배리어 재충전', 162, '👁️', 'https://s4.anilist.co/file/anilistcdn/character/large/b68537-iUYuTUyHRJpf.png', 2),
  ('bl_aizen', 'bleach', '아이젠 소스케', '붕옥 초월자 경화수월', 'SSR', 5, array['caster','tactician'], 555, 154, 128, '완전최면 · 파도 99번 오룡전멸', 'infinity_barrier', '개막 절대 배리어(직격 2회 무효) + 필살기 발동 시 [완전최면 · 파도 99번 오룡전멸] 방어 무시 전체 폭격 및 배리어 재충전', 142, '🦋', 'https://s4.anilist.co/file/anilistcdn/character/large/b1086-qR9218BjZTC0.png', 3),
  ('bl_yamamoto', 'bleach', '야마모토 겐류사이', '호정 13대 총대장 잔화태도', 'SSR', 5, array['swordsman','caster'], 545, 160, 118, '잔화태도 · 동서남북 태양진', 'conqueror_haki', '개막 패기로 적 전체 공격력을 위압 감소시키고, [잔화태도 · 동서남북 태양진]로 적 전체 폭격(저체력 적 처형 보너스)', 142, '🔥', 'https://s4.anilist.co/file/anilistcdn/character/large/b5726-mO7kc8Abka9J.jpg', 4),
  ('bl_kenpachi', 'bleach', '자라키 켄파치', '초대 켄파치 계승 만해 야쇄', 'SSR', 5, array['swordsman','vanguard'], 590, 162, 114, '만해 해방 · 일도양단', 'berserker_rage', '잃은 체력에 비례해 공격력이 최대 +95% 상승하며, 치명상 시 1회 체력 1 생존 + 즉시 100 EP 각성', 142, '👹', 'https://s4.anilist.co/file/anilistcdn/character/large/b909-slhoFBon7oiH.jpg', 5),
  ('bl_kyoraku', 'bleach', '쿄라쿠 슌스이', '총대장 화천광골 고사심중', 'SR', 4, array['swordsman','tactician'], 470, 136, 126, '만해 화천광골 고사심중 종막', 'decay_erosion', '[만해 화천광골 고사심중 종막] 발동 시 대상의 모든 보호막과 무효화 배리어를 즉시 파괴하고 2턴간 [취약] 부여', 128, '🌸', 'https://s4.anilist.co/file/anilistcdn/character/large/b1088-6oO10CmxZ1lP.jpg', 6),
  ('bl_unohana', 'bleach', '우노하나 레츠', '초대 켄파치 야치루 개진', 'SR', 4, array['swordsman','support'], 485, 134, 122, '만해 개진 · 피의 검무와 재생', 'healing_blossom', '[만해 개진 · 피의 검무와 재생] 발동 시 아군 전원의 체력을 대폭 회복하고 모든 약화(취약·봉인) 효과를 정화', 128, '🩸', 'https://s4.anilist.co/file/anilistcdn/character/large/b3845-B0r5OCEkdJOR.png', 7),
  ('bl_byakuya', 'bleach', '쿠치키 바쿠야', '6번대 대장 천본앵경엄', 'SR', 4, array['swordsman','caster'], 460, 134, 124, '천본앵경엄 · 종경 백제검', 'meteor_aoe', '필살기 [천본앵경엄 · 종경 백제검]로 조준 대상과 양옆 인접 적(최대 3인)에게 고화력 광역 연쇄 폭격', 128, '💮', 'https://s4.anilist.co/file/anilistcdn/character/large/b907-kgnDKeMtEN5y.png', 8),
  ('bl_toshiro', 'bleach', '히츠가야 토시로', '완성형 대홍련빙륜환', 'SR', 4, array['swordsman','caster'], 450, 136, 128, '사계빙결 절대영도', 'quirk_erase', '필살기 [사계빙결 절대영도] 발동 시 대상의 전술기·필살기를 2턴간 봉인하고 EP -35 감쇄 및 취약 부여', 128, '❄️', 'https://s4.anilist.co/file/anilistcdn/character/large/b245-buy3Cfn6IFSB.jpg', 9),
  ('bl_ulquiorra', 'bleach', '우르키오라 시퍼', '제4 에스파다 세군다 에타파', 'SR', 4, array['caster','brawler'], 465, 138, 130, '란사 델 렐람파고', 'giant_slayer', '고체력 적에게 추가 피해를 입히며 [란사 델 렐람파고] 발동 시 보호막 반감 관통 고치명타 일격', 128, '🦇', 'https://s4.anilist.co/file/anilistcdn/character/large/b1081-xLTqHfLL2I2W.png', 10),
  ('bl_urahara', 'bleach', '우라하라 키스케', '특기전력 관음개 홍희 개조', 'R', 3, array['tactician','support'], 410, 112, 120, '만해 관음개 홍희 재구축', 'plus_ultra_smash', '아군이 위기(체력 52% 이하)에 빠지면 긴급 보호막 지원 & 자신의 EP +35 충전 후 [만해 관음개 홍희 재구축] 강타', 116, '🎋', 'https://s4.anilist.co/file/anilistcdn/character/large/b210-mw01NrQfRjzT.png', 11),
  ('bl_yoruichi', 'bleach', '시호인 요루이치', '순신 뇌신전형 순홍', 'R', 3, array['brawler','tactician'], 395, 118, 136, '순홍 뇌신전형 초음속 강습', 'flash_assassin', '도발을 무시하고 적 후열 핵심 딜러를 직접 노려 [순홍 뇌신전형 초음속 강습] 고치명타 암살 일격', 116, '⚡', 'https://s4.anilist.co/file/anilistcdn/character/large/b908-JSYUkJLCw1f0.png', 12),
  ('bl_grimmjow', 'bleach', '그림죠 재거잭', '제6 에스파다 판테라', 'R', 3, array['brawler'], 420, 118, 126, '데스가론 · 그랑 레이 세로', 'eight_gates_burst', '[데스가론 · 그랑 레이 세로] 발동 시 한계를 돌파해 공격력 +20% 각성 및 폭발적인 고치명타 연타', 116, '🐆', 'https://s4.anilist.co/file/anilistcdn/character/large/b1080-JUNo2Or0UGZg.jpg', 13),
  ('bl_gin', 'bleach', '이치마루 긴', '3번대 대장 신살창', 'R', 3, array['swordsman','tactician'], 385, 120, 130, '신살창 13km 음속 맹독 자돌', 'flash_assassin', '도발을 무시하고 적 후열 핵심 딜러를 직접 노려 [신살창 13km 음속 맹독 자돌] 고치명타 암살 일격', 116, '🐍', 'https://s4.anilist.co/file/anilistcdn/character/large/b1087-wMTny26FezYB.png', 14),
  ('bl_uryu', 'bleach', '이시다 우류', '슈테른릿터 A 안티테제', 'R', 3, array['tactician'], 395, 114, 122, '안티테제 사상 역전 화살', 'copy_counter', '기본 회피율 +18% 및 피격 시 45% 확률로 적의 공격을 흘려내며 날카로운 카운터 반격', 116, '🏹', 'https://s4.anilist.co/file/anilistcdn/character/large/b564-a6LJitrjSfKC.jpg', 15),
  ('bl_mayuri', 'bleach', '쿠로츠치 마유리', '12번대 대장 금색소쇄지장', 'R', 3, array['tactician','caster'], 405, 108, 112, '마개조 금색소쇄지장 신경독', 'quirk_erase', '필살기 [마개조 금색소쇄지장 신경독] 발동 시 대상의 전술기·필살기를 2턴간 봉인하고 EP -35 감쇄 및 취약 부여', 116, '🧪', 'https://s4.anilist.co/file/anilistcdn/character/large/b1168-y2jsGtlJVv4z.png', 16),
  ('bl_starrk', 'bleach', '코요테 스타크', '프리메라 에스파다 로스 로보스', 'R', 3, array['caster','tactician'], 410, 116, 124, '세로 메트라예타 늑대 군집탄', 'meteor_aoe', '필살기 [세로 메트라예타 늑대 군집탄]로 조준 대상과 양옆 인접 적(최대 3인)에게 고화력 광역 연쇄 폭격', 116, '🐺', 'https://s4.anilist.co/file/anilistcdn/character/large/b3212-F5qZe4NWlZq9.png', 17),
  ('bl_rukia', 'bleach', '쿠치키 루키아', '13번대 대장 백하벌', 'N', 2, array['swordsman','support'], 330, 92, 112, '만해 백하벌 영도 결계', 'shadow_summon', '개막 아군 전체 보호막 & 치명타율 +8% 지원 + [만해 백하벌 영도 결계] 발동 시 전원 결계 및 공격력 상승', 108, '🌨️', 'https://s4.anilist.co/file/anilistcdn/character/large/b6-25WoBeWMZXBc.png', 18),
  ('bl_renji', 'bleach', '아바라이 렌지', '쌍왕 사미환 진 만해', 'N', 2, array['swordsman','brawler'], 360, 96, 108, '쌍왕 사미환 원왕 태도', 'giant_slayer', '고체력 적에게 추가 피해를 입히며 [쌍왕 사미환 원왕 태도] 발동 시 보호막 반감 관통 고치명타 일격', 108, '🐒', 'https://s4.anilist.co/file/anilistcdn/character/large/b906-ImRjx5HFM8X6.png', 19),
  ('bl_shinji', 'bleach', '히라코 신지', '바이저드 역양 사카나데', 'N', 2, array['tactician','swordsman'], 335, 90, 114, '역양 사카나데 감각 역전', 'quirk_erase', '필살기 [역양 사카나데 감각 역전] 발동 시 대상의 전술기·필살기를 2턴간 봉인하고 EP -35 감쇄 및 취약 부여', 108, '🙃', 'https://s4.anilist.co/file/anilistcdn/character/large/b1084-36qzqGdvxVLI.jpg', 20),
  ('bl_nelliel', 'bleach', '네리엘', '전 제3 에스파다 감무사', 'N', 2, array['swordsman','vanguard'], 360, 94, 110, '란사도르 베르데 반사 투창', 'copy_counter', '기본 회피율 +18% 및 피격 시 45% 확률로 적의 공격을 흘려내며 날카로운 카운터 반격', 108, '🐏', 'https://s4.anilist.co/file/anilistcdn/character/large/b4730-zvzowqOHaQL2.png', 21),
  ('bl_soifon', 'bleach', '소이 폰', '은밀기동 이격결살 작봉', 'N', 2, array['tactician','brawler'], 315, 98, 130, '작봉 이격결살 · 작봉뇌공편', 'flash_assassin', '도발을 무시하고 적 후열 핵심 딜러를 직접 노려 [작봉 이격결살 · 작봉뇌공편] 고치명타 암살 일격', 108, '🐝', 'https://s4.anilist.co/file/anilistcdn/character/large/b905-zKwCoIRiYJSr.png', 22),
  ('bl_orihime', 'bleach', '이노우에 오리히메', '순순육화 현상거절', 'N', 1, array['support'], 285, 68, 98, '삼천결순 · 쌍천귀순 회복', 'healing_blossom', '[삼천결순 · 쌍천귀순 회복] 발동 시 아군 전원의 체력을 대폭 회복하고 모든 약화(취약·봉인) 효과를 정화', 100, '🛡️', 'https://s4.anilist.co/file/anilistcdn/character/large/b7-JdR4betokDjR.jpg', 23),
  ('bl_chad', 'bleach', '사도 야스토라', '거인의 오른팔 엘 디아블로', 'N', 1, array['vanguard','brawler'], 295, 74, 94, '브라소 데레차 거인의 방패', 'iron_fortress', '개막 최대 체력 32% 철벽 보호막 보유 + [브라소 데레차 거인의 방패] 발동 시 도발 수호 및 아군 전체 보호막·공격력 강화', 100, '🥊', 'https://s4.anilist.co/file/anilistcdn/character/large/575.jpg', 24),
  ('bl_rangiku', 'bleach', '마츠모토 란기쿠', '10번대 부대장 회묘', 'N', 1, array['caster','support'], 265, 76, 104, '회묘 잿더미 연막 견제', 'resonance_strike', '[회묘 잿더미 연막 견제]로 대상과 인접 적(최대 3인)을 동시에 공명 타격하는 균형형 전술 스킬', 100, '🌫️', 'https://s4.anilist.co/file/anilistcdn/character/large/b904-bdfi2xqHicCj.png', 25),
  ('bk_guts', 'berserk', '가츠', '검은 검사 · 광전사의 갑주', 'UR', 6, array['swordsman','vanguard'], 685, 192, 124, '광전사의 갑주 · 드래곤 슬레이어 단죄', 'berserker_rage', '잃은 체력에 비례해 공격력이 최대 +95% 상승하며, 치명상 시 1회 체력 1 생존 + 즉시 100 EP 각성', 162, '🗡️', 'https://s4.anilist.co/file/anilistcdn/character/large/b422-XTaiTuvRohsV.png', 1),
  ('bk_griffith', 'berserk', '그리피스', '고드 핸드 어둠의 매 페무토', 'UR', 6, array['tactician','caster'], 645, 182, 140, '인과율 왜곡 · 공간 중력 압살', 'infinity_barrier', '개막 절대 배리어(직격 2회 무효) + 필살기 발동 시 [인과율 왜곡 · 공간 중력 압살] 방어 무시 전체 폭격 및 배리어 재충전', 162, '🦅', 'https://s4.anilist.co/file/anilistcdn/character/large/b424-Jfrsf8I7zBps.png', 2),
  ('bk_void', 'berserk', '보이드', '고드 핸드 수장 인과율의 지배자', 'SSR', 5, array['caster','tactician'], 550, 154, 124, '차원 단절 반사 · 제물의 낙인', 'quirk_erase', '필살기 [차원 단절 반사 · 제물의 낙인] 발동 시 대상의 전술기·필살기를 2턴간 봉인하고 EP -35 감쇄 및 취약 부여', 142, '🧠', 'https://s4.anilist.co/file/anilistcdn/character/large/b604-vQdHCxkTarh5.png', 3),
  ('bk_skull', 'berserk', '해골기사', '천년의 숙적 · 환수의 검', 'SSR', 5, array['swordsman','vanguard'], 580, 156, 126, '환수의 검 차원 절단', 'flash_assassin', '도발을 무시하고 적 후열 핵심 딜러를 직접 노려 [환수의 검 차원 절단] 고치명타 암살 일격', 142, '💀', 'https://s4.anilist.co/file/anilistcdn/character/large/b7881-I6JM88ItFsnS.png', 4),
  ('bk_slan', 'berserk', '슬랑', '태해의 창부 고드 핸드', 'SSR', 5, array['caster','tactician'], 535, 152, 128, '심연의 유혹과 침식 날개', 'decay_erosion', '[심연의 유혹과 침식 날개] 발동 시 대상의 모든 보호막과 무효화 배리어를 즉시 파괴하고 2턴간 [취약] 부여', 142, '🦇', 'https://s4.anilist.co/file/anilistcdn/character/large/b605-ZsoC0t5dH12S.png', 5),
  ('bk_zodd', 'berserk', '불사신 조드', '노스페라투 전장의 사도', 'SR', 4, array['vanguard','brawler'], 545, 136, 112, '사도 해방 야수 대난투', 'titan_rampage', '최대 체력 +18% & 개막 보호막 획득 + 피격될 때마다 적에게 즉시 반격 피해', 128, '🐂', 'https://s4.anilist.co/file/anilistcdn/character/large/b600-nLLiWsK0GcVI.png', 6),
  ('bk_grunbeld', 'berserk', '그룬벨드', '신생 매의 단 강옥의 화룡', 'SR', 4, array['vanguard'], 540, 126, 94, '수정 화룡 장갑 화염포', 'iron_fortress', '개막 최대 체력 32% 철벽 보호막 보유 + [수정 화룡 장갑 화염포] 발동 시 도발 수호 및 아군 전체 보호막·공격력 강화', 128, '🐉', 'https://s4.anilist.co/file/anilistcdn/character/large/b7868-Bhwrgtzbz6gT.png', 7),
  ('bk_locus', 'berserk', '로쿠스', '월광의 기사 강철 창기병', 'SR', 4, array['swordsman','vanguard'], 490, 134, 118, '은빛 쌍창 관통 돌격', 'giant_slayer', '고체력 적에게 추가 피해를 입히며 [은빛 쌍창 관통 돌격] 발동 시 보호막 반감 관통 고치명타 일격', 128, '🌙', 'https://s4.anilist.co/file/anilistcdn/character/large/b7869-mv07Hd172zUp.png', 8),
  ('bk_irvine', 'berserk', '어빈', '마궁수 사도 천리안', 'SR', 4, array['tactician'], 440, 140, 128, '마수의 뿔 연속 관통 화살', 'flash_assassin', '도발을 무시하고 적 후열 핵심 딜러를 직접 노려 [마수의 뿔 연속 관통 화살] 고치명타 암살 일격', 128, '🏹', 'https://s4.anilist.co/file/anilistcdn/character/large/b7871-YWkTzBL2BOp0.png', 9),
  ('bk_beast', 'berserk', '어둠의 짐승', '가츠 내면의 폭주 본능', 'SR', 4, array['brawler','swordsman'], 470, 144, 128, '사슬을 끊은 칠흑의 광기', 'berserker_rage', '잃은 체력에 비례해 공격력이 최대 +95% 상승하며, 치명상 시 1회 체력 1 생존 + 즉시 100 EP 각성', 128, '🐺', 'https://s4.anilist.co/file/anilistcdn/character/large/b27213-96eMPmdvCm1D.jpg', 10),
  ('bk_serpico', 'berserk', '세르피코', '실페의 바람 검과 망토', 'R', 3, array['swordsman','tactician'], 390, 114, 128, '바람의 정령 진공 참격', 'copy_counter', '기본 회피율 +18% 및 피격 시 45% 확률로 적의 공격을 흘려내며 날카로운 카운터 반격', 116, '🍃', 'https://s4.anilist.co/file/anilistcdn/character/large/b5059-wWVkoasyfJNk.png', 11),
  ('bk_schierke', 'berserk', '시르케', '영수(靈樹)의 숲 천재 마녀', 'R', 3, array['caster','support'], 380, 116, 110, '사대정령 강림 · 화차의 술', 'meteor_aoe', '필살기 [사대정령 강림 · 화차의 술]로 조준 대상과 양옆 인접 적(최대 3인)에게 고화력 광역 연쇄 폭격', 116, '🧙‍♀️', 'https://s4.anilist.co/file/anilistcdn/character/large/b7864-GYAwPktajKmt.png', 12),
  ('bk_rakshas', 'berserk', '락샤스', '그림자 사도 암살자', 'R', 3, array['tactician'], 385, 116, 130, '칠흑 망토 기습 암살', 'flash_assassin', '도발을 무시하고 적 후열 핵심 딜러를 직접 노려 [칠흑 망토 기습 암살] 고치명타 암살 일격', 116, '🎭', 'https://s4.anilist.co/file/anilistcdn/character/large/b7873-uBHBjMq1fl0y.png', 13),
  ('bk_mozgus', 'berserk', '모즈구스', '단죄의 탑 강철 경전 심문관', 'R', 3, array['vanguard','caster'], 465, 108, 92, '천사장 강철 날개 신벌', 'titan_rampage', '최대 체력 +18% & 개막 보호막 획득 + 피격될 때마다 적에게 즉시 반격 피해', 116, '📕', 'https://s4.anilist.co/file/anilistcdn/character/large/b32488-hvSdwbROg4qc.jpg', 14),
  ('bk_rosine', 'berserk', '로시느', '안개 계곡 초음속 나방 사도', 'R', 3, array['swordsman','tactician'], 375, 118, 136, '초음속 돌파 침 찌르기', 'eight_gates_burst', '[초음속 돌파 침 찌르기] 발동 시 한계를 돌파해 공격력 +20% 각성 및 폭발적인 고치명타 연타', 116, '🦋', 'https://s4.anilist.co/file/anilistcdn/character/large/b19553-6gsT45cT4WSS.jpg', 15),
  ('bk_silat', 'berserk', '실라트', '바키라카 일족 암살 투사', 'R', 3, array['swordsman','tactician'], 395, 114, 126, '차크람 · 우르미 쌍검 연무', 'resonance_strike', '[차크람 · 우르미 쌍검 연무]로 대상과 인접 적(최대 3인)을 동시에 공명 타격하는 균형형 전술 스킬', 116, '🪃', 'https://s4.anilist.co/file/anilistcdn/character/large/b7879-nleONLu3YqUL.png', 16),
  ('bk_farnese', 'berserk', '파르네제', '은제 단검과 사방 수호진', 'R', 3, array['support','caster'], 405, 96, 104, '사방 정령의 수호 결계', 'iron_fortress', '개막 최대 체력 32% 철벽 보호막 보유 + [사방 정령의 수호 결계] 발동 시 도발 수호 및 아군 전체 보호막·공격력 강화', 116, '🕯️', 'https://s4.anilist.co/file/anilistcdn/character/large/b7857-W7WpcGlw2aeH.png', 17),
  ('bk_casca', 'berserk', '캐스커', '매의 단 천인장 여검투사', 'N', 2, array['swordsman','tactician'], 345, 92, 114, '매의 단 선봉 지휘 검술', 'resonance_strike', '[매의 단 선봉 지휘 검술]로 대상과 인접 적(최대 3인)을 동시에 공명 타격하는 균형형 전술 스킬', 108, '⚔️', 'https://s4.anilist.co/file/anilistcdn/character/large/b423-AmVFCaJJOBsc.png', 18),
  ('bk_pippin', 'berserk', '피핀', '매의 단 거구 철퇴 수문장', 'N', 2, array['vanguard'], 390, 88, 88, '바위 같은 방패 엄호', 'iron_fortress', '개막 최대 체력 32% 철벽 보호막 보유 + [바위 같은 방패 엄호] 발동 시 도발 수호 및 아군 전체 보호막·공격력 강화', 108, '🔨', 'https://s4.anilist.co/file/anilistcdn/character/large/b597-9VvkEo8hmdxg.png', 19),
  ('bk_judeau', 'berserk', '유데아', '매의 단 투검의 달인', 'N', 2, array['tactician','support'], 325, 92, 118, '비검 투척 · 요정의 가루 전달', 'undying_rider', '전열 배치 시 개막 아군 전체 보호막 + 전사 시 남은 동료 전원 공격력 +22% 및 EP +20 유산 계승', 108, '🗡️', 'https://s4.anilist.co/file/anilistcdn/character/large/b454-zAG2pjevq7OO.png', 20),
  ('bk_isidro', 'berserk', '이시도로', '샐러맨더 화염 단검 소년', 'N', 2, array['swordsman','brawler'], 330, 94, 116, '화염 단검 투석 이도류', 'eight_gates_burst', '[화염 단검 투석 이도류] 발동 시 한계를 돌파해 공격력 +20% 각성 및 폭발적인 고치명타 연타', 108, '🔥', 'https://s4.anilist.co/file/anilistcdn/character/large/b7859-ThWoSQUjRlKU.png', 21),
  ('bk_morda', 'berserk', '모르다', '엘프헬름 비행 빗자루 마녀', 'N', 2, array['caster'], 320, 96, 110, '화염 원소 포격 마법', 'meteor_aoe', '필살기 [화염 원소 포격 마법]로 조준 대상과 양옆 인접 적(최대 3인)에게 고화력 광역 연쇄 폭격', 108, '🧹', 'https://s4.anilist.co/file/anilistcdn/character/large/b182274-hZpE7qhFrtVM.jpg', 22),
  ('bk_puck', 'berserk', '퍽', '바람의 정령 엘프 파트너', 'N', 1, array['support'], 255, 68, 112, '엘프 인광 가루 치유', 'healing_blossom', '[엘프 인광 가루 치유] 발동 시 아군 전원의 체력을 대폭 회복하고 모든 약화(취약·봉인) 효과를 정화', 100, '✨', 'https://s4.anilist.co/file/anilistcdn/character/large/b5060-PWn2hc2nBy9J.jpg', 23),
  ('bk_rickert', 'berserk', '리케르트', '매의 단 천재 병기 제작자', 'N', 1, array['tactician','support'], 265, 76, 102, '연발 석궁 · 대포 화력 지원', 'resonance_strike', '[연발 석궁 · 대포 화력 지원]로 대상과 인접 적(최대 3인)을 동시에 공명 타격하는 균형형 전술 스킬', 100, '⚙️', 'https://s4.anilist.co/file/anilistcdn/character/large/b598-2r2X1nQmr3qP.jpg', 24),
  ('bk_godot', 'berserk', '고도', '드래곤 슬레이어 대장장이', 'N', 1, array['support','vanguard'], 285, 70, 92, '명검 단련 · 강철 수리 지원', 'shadow_summon', '개막 아군 전체 보호막 & 치명타율 +8% 지원 + [명검 단련 · 강철 수리 지원] 발동 시 전원 결계 및 공격력 상승', 100, '⚒️', 'https://s4.anilist.co/file/anilistcdn/character/large/b6848-dRqp8RccRLZN.png', 25),
  ('db_goku', 'dragonball', '손오공', '완성형 무의식의 극의', 'UR', 6, array['brawler'], 665, 190, 144, '무의식의 극의 · 신 에네르기파', 'super_awakening', '필살기 [무의식의 극의 · 신 에네르기파] 발동 시 자가 치유(20%) + 공격력 영구 각성(+20%) 후 강력한 결정타', 162, '🐉', 'https://s4.anilist.co/file/anilistcdn/character/large/246-wsRRr6z1kii8.png', 1),
  ('db_beerus', 'dragonball', '비루스', '제7우주 파괴신', 'UR', 6, array['caster','brawler'], 655, 192, 140, '파괴신의 권능 · 파괴(Hakai)', 'decay_erosion', '[파괴신의 권능 · 파괴(Hakai)] 발동 시 대상의 모든 보호막과 무효화 배리어를 즉시 파괴하고 2턴간 [취약] 부여', 162, '🟣', 'https://s4.anilist.co/file/anilistcdn/character/large/b76348-pGWrznfxgPIV.png', 2),
  ('db_whis', 'dragonball', '우이스', '제7우주 가이드 천사', 'SSR', 5, array['support','tactician'], 565, 148, 146, '천사의 자율 이동 · 3분 시간 되감기', 'infinity_barrier', '개막 절대 배리어(직격 2회 무효) + 필살기 발동 시 [천사의 자율 이동 · 3분 시간 되감기] 방어 무시 전체 폭격 및 배리어 재충전', 142, '👼', 'https://s4.anilist.co/file/anilistcdn/character/large/b76346-BNh2DE5Rh2IW.jpg', 3),
  ('db_jiren', 'dragonball', '지렌', '파괴신을 넘어선 회색의 강자', 'SSR', 5, array['brawler','vanguard'], 610, 162, 128, '한계 초월 오라 임팩트', 'conqueror_haki', '개막 패기로 적 전체 공격력을 위압 감소시키고, [한계 초월 오라 임팩트]로 적 전체 폭격(저체력 적 처형 보너스)', 142, '🔥', 'https://s4.anilist.co/file/anilistcdn/character/large/b126257-nGjgbsnxZkUB.png', 4),
  ('db_broly', 'dragonball', '브로리', '전설의 초사이어인 풀파워', 'SSR', 5, array['brawler','vanguard'], 625, 160, 120, '기간틱 오메가 블래스터 폭주', 'berserker_rage', '잃은 체력에 비례해 공격력이 최대 +95% 상승하며, 치명상 시 1회 체력 1 생존 + 즉시 100 EP 각성', 142, '🟢', 'https://s4.anilist.co/file/anilistcdn/character/large/b4945-iE59qIP7TxPu.png', 5),
  ('db_vegeta', 'dragonball', '베지터', '사이어인의 왕자 자의식의 극의', 'SR', 4, array['brawler','caster'], 490, 142, 124, '자의식의 극의 · 파이널 플래시', 'berserker_rage', '잃은 체력에 비례해 공격력이 최대 +95% 상승하며, 치명상 시 1회 체력 1 생존 + 즉시 100 EP 각성', 128, '👑', 'https://s4.anilist.co/file/anilistcdn/character/large/b913-NIFkKazWM8VO.png', 6),
  ('db_frieza', 'dragonball', '프리저', '우주의 제왕 블랙 프리저', 'SR', 4, array['caster','tactician'], 475, 142, 128, '슈퍼노바 · 골든 데스 빔', 'conqueror_haki', '개막 패기로 적 전체 공격력을 위압 감소시키고, [슈퍼노바 · 골든 데스 빔]로 적 전체 폭격(저체력 적 처형 보너스)', 128, '🪐', 'https://s4.anilist.co/file/anilistcdn/character/large/b3694-bDfOdSSdFfPv.png', 7),
  ('db_gohan', 'dragonball', '손오반', '오반 비스트 각성', 'SR', 4, array['brawler','caster'], 480, 140, 124, '비스트 마관광살포', 'plus_ultra_smash', '아군이 위기(체력 52% 이하)에 빠지면 긴급 보호막 지원 & 자신의 EP +35 충전 후 [비스트 마관광살포] 강타', 128, '⚡', 'https://s4.anilist.co/file/anilistcdn/character/large/b2093-kdFZhqcNSsqW.png', 8),
  ('db_black', 'dragonball', '오공 블랙', '초사이어인 로제 신의 단죄', 'SR', 4, array['swordsman','caster'], 465, 140, 128, '신열참 · 분노의 낫', 'malevolent_cleave', '필살기 [신열참 · 분노의 낫] 발동 시 적 진영 전체를 베어 가르고 최대 체력 비례 출혈 추가 피해', 128, '🌹', 'https://s4.anilist.co/file/anilistcdn/character/large/b126199-SKYF7o73fQtX.jpg', 9),
  ('db_cell', 'dragonball', '셀', '퍼펙트 완전체 태양계 에네르기파', 'SR', 4, array['brawler','caster'], 495, 136, 120, '퍼펙트 태양계 에네르기파', 'copy_counter', '기본 회피율 +18% 및 피격 시 45% 확률로 적의 공격을 흘려내며 날카로운 카운터 반격', 128, '🧬', 'https://s4.anilist.co/file/anilistcdn/character/large/3908.jpg', 10),
  ('db_buu', 'dragonball', '마인 부우', '무한 재생의 마인', 'R', 3, array['vanguard','caster'], 490, 108, 100, '초재생 · 인류 멸망 광선', 'titan_rampage', '최대 체력 +18% & 개막 보호막 획득 + 피격될 때마다 적에게 즉시 반격 피해', 116, '🍬', 'https://s4.anilist.co/file/anilistcdn/character/large/1012.jpg', 11),
  ('db_hit', 'dragonball', '히트', '제6우주 전설의 암살자 시간 날리기', 'R', 3, array['tactician','brawler'], 390, 120, 136, '0.5초 시간 날리기 급소 일격', 'flash_assassin', '도발을 무시하고 적 후열 핵심 딜러를 직접 노려 [0.5초 시간 날리기 급소 일격] 고치명타 암살 일격', 116, '⏱️', 'https://s4.anilist.co/file/anilistcdn/character/large/b126883-TeOFpUuzgqgW.png', 12),
  ('db_trunks', 'dragonball', '미래 트랭크스', '희망의 검 소드 오브 호프', 'R', 3, array['swordsman'], 410, 118, 122, '소드 오브 호프 일섬', 'giant_slayer', '고체력 적에게 추가 피해를 입히며 [소드 오브 호프 일섬] 발동 시 보호막 반감 관통 고치명타 일격', 116, '🗡️', 'https://s4.anilist.co/file/anilistcdn/character/large/b2707-YKWmn4q87oF8.png', 13),
  ('db_piccolo', 'dragonball', '피콜로', '오렌지 피콜로 잠재능력 해방', 'R', 3, array['vanguard','tactician'], 470, 106, 106, '오렌지 거대화 철벽 수호', 'iron_fortress', '개막 최대 체력 32% 철벽 보호막 보유 + [오렌지 거대화 철벽 수호] 발동 시 도발 수호 및 아군 전체 보호막·공격력 강화', 116, '🟠', 'https://s4.anilist.co/file/anilistcdn/character/large/b914-KuS8AWjqBrqa.jpg', 14),
  ('db_17', 'dragonball', '인조인간 17호', '우주 서바이벌 MVP 무한 배리어', 'R', 3, array['vanguard','support'], 435, 108, 118, '안드로이드 배리어 전개', 'iron_fortress', '개막 최대 체력 32% 철벽 보호막 보유 + [안드로이드 배리어 전개] 발동 시 도발 수호 및 아군 전체 보호막·공격력 강화', 116, '🛡️', 'https://s4.anilist.co/file/anilistcdn/character/large/b2147-AQ0iJ9QEmwPf.png', 15),
  ('db_bardock', 'dragonball', '버독', '운명에 맞선 고독한 사이어인', 'R', 3, array['brawler'], 420, 118, 116, '파이널 스피릿 캐논', 'undying_rider', '전열 배치 시 개막 아군 전체 보호막 + 전사 시 남은 동료 전원 공격력 +22% 및 EP +20 유산 계승', 116, '🧣', 'https://s4.anilist.co/file/anilistcdn/character/large/b6122-N8XCxV2YPd1r.png', 16),
  ('db_16', 'dragonball', '인조인간 16호', '자연을 사랑한 거구 헬즈 플래시', 'R', 3, array['vanguard','caster'], 460, 112, 96, '헬즈 플래시 최대 출력', 'meteor_aoe', '필살기 [헬즈 플래시 최대 출력]로 조준 대상과 양옆 인접 적(최대 3인)에게 고화력 광역 연쇄 폭격', 116, '🌿', 'https://s4.anilist.co/file/anilistcdn/character/large/2099.jpg', 17),
  ('db_18', 'dragonball', '인조인간 18호', '영구에너지 동력원', 'N', 2, array['brawler'], 350, 95, 116, '기원참 연속 기탄', 'resonance_strike', '[기원참 연속 기탄]로 대상과 인접 적(최대 3인)을 동시에 공명 타격하는 균형형 전술 스킬', 108, '♾️', 'https://s4.anilist.co/file/anilistcdn/character/large/b4318-HfIy9rOIOZXM.png', 18),
  ('db_roshi', 'dragonball', '무천도사', '거북선류 창시자 마봉파', 'N', 2, array['caster','tactician'], 335, 90, 102, '최대 출력 에네르기파 · 마봉파', 'quirk_erase', '필살기 [최대 출력 에네르기파 · 마봉파] 발동 시 대상의 전술기·필살기를 2턴간 봉인하고 EP -35 감쇄 및 취약 부여', 108, '🐢', 'https://s4.anilist.co/file/anilistcdn/character/large/b6167-aMPt1bHf5YbV.jpg', 19),
  ('db_goten', 'dragonball', '손오천', '천진난만 초사이어인 루키', 'N', 2, array['brawler'], 340, 94, 114, '카메하메하 돌격 연타', 'eight_gates_burst', '[카메하메하 돌격 연타] 발동 시 한계를 돌파해 공격력 +20% 각성 및 폭발적인 고치명타 연타', 108, '✨', 'https://s4.anilist.co/file/anilistcdn/character/large/2551.jpg', 20),
  ('db_tenshinhan', 'dragonball', '천진반', '삼안족 신기공포', 'N', 2, array['caster','brawler'], 345, 96, 108, '목숨을 건 신기공포 제압', 'meteor_aoe', '필살기 [목숨을 건 신기공포 제압]로 조준 대상과 양옆 인접 적(최대 3인)에게 고화력 광역 연쇄 폭격', 108, '👁️', 'https://s4.anilist.co/file/anilistcdn/character/large/b5499-Cn9kTD2J9dU5.png', 21),
  ('db_ginyu', 'dragonball', '기뉴', '기뉴 특전대장 체인지', 'N', 2, array['tactician'], 355, 90, 110, '바디 체인지 교란 전술', 'quirk_erase', '필살기 [바디 체인지 교란 전술] 발동 시 대상의 전술기·필살기를 2턴간 봉인하고 EP -35 감쇄 및 취약 부여', 108, '💜', 'https://s4.anilist.co/file/anilistcdn/character/large/6134.jpg', 22),
  ('db_krillin', 'dragonball', '크리링', '지구인 최강 기원참 · 태양권', 'N', 1, array['support','tactician'], 265, 76, 108, '태양권 엄호 · 동료 분노 각성', 'undying_rider', '전열 배치 시 개막 아군 전체 보호막 + 전사 시 남은 동료 전원 공격력 +22% 및 EP +20 유산 계승', 100, '☀️', 'https://s4.anilist.co/file/anilistcdn/character/large/b2159-qtEuMYyOUkwY.jpg', 23),
  ('db_yamcha', 'dragonball', '야무치', '낭아풍풍권 · 조기탄', 'N', 1, array['brawler'], 260, 78, 108, '낭아풍풍권 속공', 'flash_assassin', '도발을 무시하고 적 후열 핵심 딜러를 직접 노려 [낭아풍풍권 속공] 고치명타 암살 일격', 100, '🐺', 'https://s4.anilist.co/file/anilistcdn/character/large/b4014-of2ONLvA7T8p.jpg', 24),
  ('db_dende', 'dragonball', '덴데', '지구의 신 나메크 치유술', 'N', 1, array['support'], 275, 64, 100, '나메크 성인의 기적 치유', 'healing_blossom', '[나메크 성인의 기적 치유] 발동 시 아군 전원의 체력을 대폭 회복하고 모든 약화(취약·봉인) 효과를 정화', 100, '💚', 'https://s4.anilist.co/file/anilistcdn/character/large/6273.jpg', 25),
  ('opm_saitama', 'opm', '사이타마', '리미터를 부순 대머리 망토', 'UR', 6, array['brawler'], 720, 198, 112, '진심 시리즈 · 진심 펀치', 'late_one_punch', '느긋하게 에너지를 모은 뒤 100 EP 달성 시 보호막을 무시하는 345% 규격 외 일격 [진심 시리즈 · 진심 펀치] 작렬', 170, '👊', 'https://s4.anilist.co/file/anilistcdn/character/large/b73935-ON5d0mAcrItd.jpg', 1),
  ('opm_garou', 'opm', '가로우', '신의 권능 코스믹 피어 모드', 'UR', 6, array['brawler','tactician'], 650, 186, 146, '전 생명체 기운 모방 · 감마선 폭발', 'copy_counter', '기본 회피율 +18% 및 피격 시 45% 확률로 적의 공격을 흘려내며 날카로운 카운터 반격', 162, '🌌', 'https://s4.anilist.co/file/anilistcdn/character/large/b89277-xBGb4B5YISXg.png', 2),
  ('opm_blast', 'opm', '블래스트', 'S급 1위 차원 게이트 수호자', 'SSR', 5, array['caster','tactician'], 565, 156, 138, '그라비티 너클 · 차원 게이트 전이', 'infinity_barrier', '개막 절대 배리어(직격 2회 무효) + 필살기 발동 시 [그라비티 너클 · 차원 게이트 전이] 방어 무시 전체 폭격 및 배리어 재충전', 142, '🌀', 'https://s4.anilist.co/file/anilistcdn/character/large/b206581-ZM04yuuteENl.png', 3),
  ('opm_boros', 'opm', '보로스', '암흑도적단 다크매터 우주의 패자', 'SSR', 5, array['brawler','caster'], 585, 160, 130, '메테오릭 버스트 · 붕성포효포', 'eight_gates_burst', '[메테오릭 버스트 · 붕성포효포] 발동 시 한계를 돌파해 공격력 +20% 각성 및 폭발적인 고치명타 연타', 142, '☄️', 'https://s4.anilist.co/file/anilistcdn/character/large/n89263-GPItRQ64F27D.png', 4),
  ('opm_tatsumaki', 'opm', '타츠마키', 'S급 2위 전율의 초능력자', 'SSR', 5, array['caster'], 520, 162, 130, '도시 전체 염동 비틀기 · 거대 운석', 'meteor_aoe', '필살기 [도시 전체 염동 비틀기 · 거대 운석]로 조준 대상과 양옆 인접 적(최대 3인)에게 고화력 광역 연쇄 폭격', 142, '🌪️', 'https://s4.anilist.co/file/anilistcdn/character/large/b81929-WPVp2LQoWgkc.png', 5),
  ('opm_bang', 'opm', '실버팽', 'S급 3위 유수암쇄권 대종사', 'SR', 4, array['brawler','vanguard'], 480, 134, 126, '호흡 해방 · 유수암쇄권 극의', 'copy_counter', '기본 회피율 +18% 및 피격 시 45% 확률로 적의 공격을 흘려내며 날카로운 카운터 반격', 128, '🌊', 'https://s4.anilist.co/file/anilistcdn/character/large/n81141-1ml7Q6X2B508.png', 6),
  ('opm_flash', 'opm', '섬광의 플래시', 'S급 13위 아광속 검객', 'SR', 4, array['swordsman','tactician'], 440, 138, 146, '섬광참 · 풍인각 광속 일섬', 'flash_assassin', '도발을 무시하고 적 후열 핵심 딜러를 직접 노려 [섬광참 · 풍인각 광속 일섬] 고치명타 암살 일격', 128, '⚡', 'https://s4.anilist.co/file/anilistcdn/character/large/b138981-74nPW2rXVews.png', 7),
  ('opm_black_s', 'opm', '검은 정자', '54조 합체 백금 정자', 'SR', 4, array['brawler'], 485, 138, 134, '54조 세포 융합 초고속 난타', 'super_awakening', '필살기 [54조 세포 융합 초고속 난타] 발동 시 자가 치유(20%) + 공격력 영구 각성(+20%) 후 강력한 결정타', 128, '✨', 'https://s4.anilist.co/file/anilistcdn/character/large/b126976-vjLxpJVJ4QTW.png', 8),
  ('opm_psykos', 'opm', '사이코스', '괴인협회 참모 초능력 융합체', 'SR', 4, array['caster','tactician'], 465, 138, 118, '중력 300배 초염동 광선', 'decay_erosion', '[중력 300배 초염동 광선] 발동 시 대상의 모든 보호막과 무효화 배리어를 즉시 파괴하고 2턴간 [취약] 부여', 128, '👁️', 'https://s4.anilist.co/file/anilistcdn/character/large/b165607-JTY8yaLUax5L.png', 9),
  ('opm_genos', 'opm', '제노스', 'S급 14위 뇌광핵 풀파워 사이보그', 'SR', 4, array['caster','brawler'], 450, 142, 126, '진 나선 소각포 10초 모드', 'meteor_aoe', '필살기 [진 나선 소각포 10초 모드]로 조준 대상과 양옆 인접 적(최대 3인)에게 고화력 광역 연쇄 폭격', 128, '🤖', 'https://s4.anilist.co/file/anilistcdn/character/large/b73979-tVi9maPID881.jpg', 10),
  ('opm_atomic', 'opm', '아토믹 사무라이', 'S급 4위 일륜도 아토믹 슬래시', 'R', 3, array['swordsman'], 400, 120, 120, '일륜도 · 아토믹 집중 슬래시', 'giant_slayer', '고체력 적에게 추가 피해를 입히며 [일륜도 · 아토믹 집중 슬래시] 발동 시 보호막 반감 관통 고치명타 일격', 116, '⚔️', 'https://s4.anilist.co/file/anilistcdn/character/large/b154767-B8TieN81pfMI.png', 11),
  ('opm_darkshine', 'opm', '초합금 쿠로비카리', 'S급 11위 강철 근육 요새', 'R', 3, array['vanguard','brawler'], 505, 106, 96, '초합금 바주카 · 무적 근육 갑옷', 'iron_fortress', '개막 최대 체력 32% 철벽 보호막 보유 + [초합금 바주카 · 무적 근육 갑옷] 발동 시 도발 수호 및 아군 전체 보호막·공격력 강화', 116, '💪', 'https://s4.anilist.co/file/anilistcdn/character/large/b156126-QQpzi77vVx45.png', 12),
  ('opm_drive', 'opm', '구동기시', 'S급 9위 전술 변형 골드', 'R', 3, array['tactician','caster'], 415, 114, 120, '전술 변형 · 골드 고열 제압', 'quirk_erase', '필살기 [전술 변형 · 골드 고열 제압] 발동 시 대상의 전술기·필살기를 2턴간 봉인하고 EP -35 감쇄 및 취약 부여', 116, '♟️', 'https://s4.anilist.co/file/anilistcdn/character/large/b138980-hp9fsJnwCF1M.png', 13),
  ('opm_watchdog', 'opm', '번견맨', 'S급 12위 Q시 무패 수호견', 'R', 3, array['brawler','vanguard'], 430, 116, 128, '야성 사족보행 괴인 찢기', 'giant_slayer', '고체력 적에게 추가 피해를 입히며 [야성 사족보행 괴인 찢기] 발동 시 보호막 반감 관통 고치명타 일격', 116, '🐶', 'https://s4.anilist.co/file/anilistcdn/character/large/b86027-g3kRrv9jewmz.png', 14),
  ('opm_zombie', 'opm', '좀비맨', 'S급 8위 불사신 재생 히어로', 'R', 3, array['vanguard','tactician'], 450, 108, 106, '무한 재생 소모전 산탄포', 'berserker_rage', '잃은 체력에 비례해 공격력이 최대 +95% 상승하며, 치명상 시 1회 체력 1 생존 + 즉시 100 EP 각성', 116, '🧟', 'https://s4.anilist.co/file/anilistcdn/character/large/n133835-7dbqvi4YzpRC.png', 15),
  ('opm_sonic', 'opm', '음속의 소닉', '십영장 그림자 닌자', 'R', 3, array['swordsman','tactician'], 380, 116, 138, '십영장 · 폭렬 수리검', 'flash_assassin', '도발을 무시하고 적 후열 핵심 딜러를 직접 노려 [십영장 · 폭렬 수리검] 고치명타 암살 일격', 116, '💨', 'https://s4.anilist.co/file/anilistcdn/character/large/b74167-FE8EtGtHUM77.png', 16),
  ('opm_suiryu', 'opm', '스이류', '명체권 슈퍼파이트 챔피언', 'R', 3, array['brawler'], 415, 116, 122, '명체권 · 봉황승룡권', 'eight_gates_burst', '[명체권 · 봉황승룡권] 발동 시 한계를 돌파해 공격력 +20% 각성 및 폭발적인 고치명타 연타', 116, '🐉', 'https://s4.anilist.co/file/anilistcdn/character/large/b132939-DLMpET3S5YG6.png', 17),
  ('opm_metalbat', 'opm', '금속배트', 'S급 15위 무한 기합 투지', 'N', 2, array['vanguard','brawler'], 380, 94, 100, '기합 충전 야만인 스윙', 'berserker_rage', '잃은 체력에 비례해 공격력이 최대 +95% 상승하며, 치명상 시 1회 체력 1 생존 + 즉시 100 EP 각성', 108, '🏏', 'https://s4.anilist.co/file/anilistcdn/character/large/b89156-kGKJyhWnCTHy.png', 18),
  ('opm_king', 'opm', '킹', 'S급 7위 킹 엔진 위압감', 'N', 2, array['tactician','support'], 330, 84, 108, '킹 엔진 심장박동 공포 마비', 'quirk_erase', '필살기 [킹 엔진 심장박동 공포 마비] 발동 시 대상의 전술기·필살기를 2턴간 봉인하고 EP -35 감쇄 및 취약 부여', 108, '👑', 'https://s4.anilist.co/file/anilistcdn/character/large/n88907-M7QLjYvp2LEp.png', 19),
  ('opm_child', 'opm', '동제', 'S급 5위 브레이브 자이언트', 'N', 2, array['tactician','support'], 335, 92, 112, '브레이브 자이언트 가젯 지원', 'shadow_summon', '개막 아군 전체 보호막 & 치명타율 +8% 지원 + [브레이브 자이언트 가젯 지원] 발동 시 전원 결계 및 공격력 상승', 108, '🎒', 'https://s4.anilist.co/file/anilistcdn/character/large/b137661-G30CrZkCLAWx.png', 20),
  ('opm_fubuki', 'opm', '후부키', 'B급 1위 후부키 그룹 리더', 'N', 2, array['caster','support'], 325, 90, 108, '지옥 폭풍 · 염동력 보호막', 'healing_blossom', '[지옥 폭풍 · 염동력 보호막] 발동 시 아군 전원의 체력을 대폭 회복하고 모든 약화(취약·봉인) 효과를 정화', 108, '🌀', 'https://s4.anilist.co/file/anilistcdn/character/large/b81931-fmouMoprPVbV.png', 21),
  ('opm_seaking', 'opm', '심해왕', '비 오는 날의 바다 지배자', 'N', 2, array['brawler','vanguard'], 375, 94, 104, '수분 흡수 연타 폭격', 'titan_rampage', '최대 체력 +18% & 개막 보호막 획득 + 피격될 때마다 적에게 즉시 반격 피해', 108, '🔱', 'https://s4.anilist.co/file/anilistcdn/character/large/n86057-gl3cN3YOJ60N.png', 22),
  ('opm_mumen', 'opm', '무면허 라이더', 'C급 1위 굴하지 않는 정의', 'N', 1, array['vanguard','support'], 295, 64, 98, '정의의 자전거 태클 격려', 'undying_rider', '전열 배치 시 개막 아군 전체 보호막 + 전사 시 남은 동료 전원 공격력 +22% 및 EP +20 유산 계승', 100, '🚲', 'https://s4.anilist.co/file/anilistcdn/character/large/b81935-NGDgB9J4MMlF.png', 23),
  ('opm_puri', 'opm', '푸리푸리 프리즈너', 'S급 17위 엔젤 스타일', 'N', 1, array['vanguard','brawler'], 290, 74, 96, '엔젤 브리슬 아머 허그', 'iron_fortress', '개막 최대 체력 32% 철벽 보호막 보유 + [엔젤 브리슬 아머 허그] 발동 시 도발 수호 및 아군 전체 보호막·공격력 강화', 100, '👼', 'https://s4.anilist.co/file/anilistcdn/character/large/n86029-iomUtQtGfJOU.png', 24),
  ('opm_piggod', 'opm', '돈신', 'S급 10위 절대 소화 구원', 'N', 1, array['vanguard','support'], 300, 68, 86, '통째로 삼키기 · 동료 긴급 구출', 'healing_blossom', '[통째로 삼키기 · 동료 긴급 구출] 발동 시 아군 전원의 체력을 대폭 회복하고 모든 약화(취약·봉인) 효과를 정화', 100, '🍔', 'https://s4.anilist.co/file/anilistcdn/character/large/b8841-sm1m2mVez5IE.jpg', 25),
  ('ds_yoriichi', 'demonslayer', '츠기쿠니 요리이치', '시초의 호흡 · 신이 내린 검사', 'UR', 6, array['swordsman'], 645, 194, 148, '해의 호흡 13형 · 무결의 일섬', 'giant_slayer', '고체력 적에게 추가 피해를 입히며 [해의 호흡 13형 · 무결의 일섬] 발동 시 보호막 반감 관통 고치명타 일격', 162, '☀️', 'https://s4.anilist.co/file/anilistcdn/character/large/b149220-OuBk7B3O6WD6.jpg', 1),
  ('ds_muzan', 'demonslayer', '키부츠지 무잔', '만악의 근원 혈귀의 시조', 'UR', 6, array['caster','brawler'], 690, 184, 132, '흑혈지극 · 충격파 전방위 난타', 'malevolent_cleave', '필살기 [흑혈지극 · 충격파 전방위 난타] 발동 시 적 진영 전체를 베어 가르고 최대 체력 비례 출혈 추가 피해', 162, '🩸', 'https://s4.anilist.co/file/anilistcdn/character/large/b129132-4nIZakUZ1o8W.jpg', 2),
  ('ds_tanjiro', 'demonslayer', '카마도 탄지로', '히노카미 카구라 · 내비치는 세계', 'SSR', 5, array['swordsman'], 550, 154, 132, '히노카미 카구라 원무일섬', 'super_awakening', '필살기 [히노카미 카구라 원무일섬] 발동 시 자가 치유(20%) + 공격력 영구 각성(+20%) 후 강력한 결정타', 142, '🔥', 'https://s4.anilist.co/file/anilistcdn/character/large/b126071-BTNEc1nRIv68.png', 3),
  ('ds_kokushibo', 'demonslayer', '코쿠시보', '십이귀월 상현 1 · 달의 호흡', 'SSR', 5, array['swordsman','caster'], 575, 160, 134, '달의 호흡 16형 · 월홍 조각난 달', 'malevolent_cleave', '필살기 [달의 호흡 16형 · 월홍 조각난 달] 발동 시 적 진영 전체를 베어 가르고 최대 체력 비례 출혈 추가 피해', 142, '🌙', 'https://s4.anilist.co/file/anilistcdn/character/large/b141918-Bfgq88XJFOPz.png', 4),
  ('ds_douma', 'demonslayer', '도우마', '십이귀월 상현 2 · 분말냉기', 'SSR', 5, array['caster','tactician'], 555, 152, 128, '혈귀술 무빙수련 보살', 'meteor_aoe', '필살기 [혈귀술 무빙수련 보살]로 조준 대상과 양옆 인접 적(최대 3인)에게 고화력 광역 연쇄 폭격', 142, '❄️', 'https://s4.anilist.co/file/anilistcdn/character/large/b144591-v2yrXtHorZFS.png', 5),
  ('ds_gyomei', 'demonslayer', '히메지마 교메이', '귀살대 최강 암주(岩柱)', 'SR', 4, array['vanguard','brawler'], 535, 138, 114, '바위의 호흡 · 천면수신 강타', 'iron_fortress', '개막 최대 체력 32% 철벽 보호막 보유 + [바위의 호흡 · 천면수신 강타] 발동 시 도발 수호 및 아군 전체 보호막·공격력 강화', 128, '🪨', 'https://s4.anilist.co/file/anilistcdn/character/large/b137778-H4Uzb9cSCvZ6.jpg', 6),
  ('ds_rengoku', 'demonslayer', '렌고쿠 쿄쥬로', '마음을 불태우는 염주(炎柱)', 'SR', 4, array['swordsman','vanguard'], 485, 138, 122, '화염의 호흡 오의 · 연옥', 'plus_ultra_smash', '아군이 위기(체력 52% 이하)에 빠지면 긴급 보호막 지원 & 자신의 EP +35 충전 후 [화염의 호흡 오의 · 연옥] 강타', 128, '🔥', 'https://s4.anilist.co/file/anilistcdn/character/large/b129133-VlTPowwt68rJ.png', 7),
  ('ds_akaza', 'demonslayer', '아카자', '상현 3 · 파괴살 나침 투기', 'SR', 4, array['brawler'], 480, 138, 130, '파괴살 종식 · 청은난잔광', 'giant_slayer', '고체력 적에게 추가 피해를 입히며 [파괴살 종식 · 청은난잔광] 발동 시 보호막 반감 관통 고치명타 일격', 128, '👊', 'https://s4.anilist.co/file/anilistcdn/character/large/b141694-0COi0GVXPuEn.png', 8),
  ('ds_sanemi', 'demonslayer', '시나즈가와 사네미', '희귀혈 맹공 풍주(風柱)', 'SR', 4, array['swordsman'], 465, 140, 132, '바람의 호흡 · 위태천 태풍', 'berserker_rage', '잃은 체력에 비례해 공격력이 최대 +95% 상승하며, 치명상 시 1회 체력 1 생존 + 즉시 100 EP 각성', 128, '🌪️', 'https://s4.anilist.co/file/anilistcdn/character/large/b137774-O1iYrnGLB71l.png', 9),
  ('ds_muichiro', 'demonslayer', '토키토 무이치로', '천재 반점 각성 하주(霞柱)', 'SR', 4, array['swordsman','tactician'], 440, 136, 136, '안개의 호흡 7형 · 어스름', 'flash_assassin', '도발을 무시하고 적 후열 핵심 딜러를 직접 노려 [안개의 호흡 7형 · 어스름] 고치명타 암살 일격', 128, '🌫️', 'https://s4.anilist.co/file/anilistcdn/character/large/b136069-6PLglx4tETUX.png', 10),
  ('ds_giyu', 'demonslayer', '토미오카 기유', '수주(水柱) 잔잔한 물결', 'R', 3, array['swordsman','vanguard'], 430, 110, 120, '물의 호흡 11형 · 잔잔한 물결', 'copy_counter', '기본 회피율 +18% 및 피격 시 45% 확률로 적의 공격을 흘려내며 날카로운 카운터 반격', 116, '🌊', 'https://s4.anilist.co/file/anilistcdn/character/large/b130050-qsLThJs5VIbz.png', 11),
  ('ds_shinobu', 'demonslayer', '코쵸우 시노부', '충주(蟲柱) 등꽃 맹독', 'R', 3, array['tactician','support'], 375, 108, 134, '벌레의 호흡 · 봉아의 춤', 'decay_erosion', '[벌레의 호흡 · 봉아의 춤] 발동 시 대상의 모든 보호막과 무효화 배리어를 즉시 파괴하고 2턴간 [취약] 부여', 116, '🦋', 'https://s4.anilist.co/file/anilistcdn/character/large/b136070-MC9LLxJsHyHE.png', 12),
  ('ds_tengen', 'demonslayer', '우즈이 텐겐', '음주(音柱) 화려한 악보 완성', 'R', 3, array['swordsman','tactician'], 435, 114, 126, '소리의 호흡 · 명현주주', 'resonance_strike', '[소리의 호흡 · 명현주주]로 대상과 인접 적(최대 3인)을 동시에 공명 타격하는 균형형 전술 스킬', 116, '🎵', 'https://s4.anilist.co/file/anilistcdn/character/large/b136071-99Kexnnn2PiV.png', 13),
  ('ds_mitsuri', 'demonslayer', '칸로지 미츠리', '연주(戀柱) 연검 채찍 연격', 'R', 3, array['swordsman','brawler'], 420, 116, 122, '사랑의 호흡 · 흔들리는 연정 난손톱', 'meteor_aoe', '필살기 [사랑의 호흡 · 흔들리는 연정 난손톱]로 조준 대상과 양옆 인접 적(최대 3인)에게 고화력 광역 연쇄 폭격', 116, '💗', 'https://s4.anilist.co/file/anilistcdn/character/large/b136072-xVwyRUKdpybi.png', 14),
  ('ds_obanai', 'demonslayer', '이구로 오바나이', '사주(蛇柱) 혁도 백사 변칙검', 'R', 3, array['swordsman','tactician'], 395, 116, 126, '뱀의 호흡 · 똬리 트는 거대 뱀', 'decay_erosion', '[뱀의 호흡 · 똬리 트는 거대 뱀] 발동 시 대상의 모든 보호막과 무효화 배리어를 즉시 파괴하고 2턴간 [취약] 부여', 116, '🐍', 'https://s4.anilist.co/file/anilistcdn/character/large/b137777-kGViiNyx0wa7.jpg', 15),
  ('ds_gyutaro', 'demonslayer', '규타로', '상현 6 · 혈귀술 발호 원무참', 'R', 3, array['swordsman','caster'], 405, 118, 124, '맹독 피의 낫 원무선회', 'berserker_rage', '잃은 체력에 비례해 공격력이 최대 +95% 상승하며, 치명상 시 1회 체력 1 생존 + 즉시 100 EP 각성', 116, '🩸', 'https://s4.anilist.co/file/anilistcdn/character/large/b139735-o4G63Po27zND.png', 16),
  ('ds_nezuko', 'demonslayer', '카마도 네즈코', '태양을 극복한 폭혈 혈귀', 'R', 3, array['support','brawler'], 415, 104, 112, '혈귀술 폭혈 치유 정화', 'healing_blossom', '[혈귀술 폭혈 치유 정화] 발동 시 아군 전원의 체력을 대폭 회복하고 모든 약화(취약·봉인) 효과를 정화', 116, '🎋', 'https://s4.anilist.co/file/anilistcdn/character/large/b127518-NRlq1CQ1v1ro.png', 17),
  ('ds_zenitsu', 'demonslayer', '아가츠마 젠이츠', '번개의 호흡 화뢰신', 'N', 2, array['swordsman'], 320, 98, 136, '번개의 호흡 7형 · 화뢰신', 'flash_assassin', '도발을 무시하고 적 후열 핵심 딜러를 직접 노려 [번개의 호흡 7형 · 화뢰신] 고치명타 암살 일격', 108, '⚡', 'https://s4.anilist.co/file/anilistcdn/character/large/b129131-FZrQ7lSlxmEr.png', 18),
  ('ds_kanao', 'demonslayer', '츠유리 카나오', '꽃의 호흡 종형 피안주안', 'N', 2, array['swordsman','tactician'], 335, 96, 122, '꽃의 호흡 종형 · 피안주안', 'giant_slayer', '고체력 적에게 추가 피해를 입히며 [꽃의 호흡 종형 · 피안주안] 발동 시 보호막 반감 관통 고치명타 일격', 108, '🌸', 'https://s4.anilist.co/file/anilistcdn/character/large/b139038-OcOoDUyLEsRn.png', 19),
  ('ds_genya', 'demonslayer', '시나즈가와 겐야', '혈귀 섭식 남만총 사수', 'N', 2, array['brawler','tactician'], 365, 92, 106, '혈귀화 재생 산탄 사격', 'resonance_strike', '[혈귀화 재생 산탄 사격]로 대상과 인접 적(최대 3인)을 동시에 공명 타격하는 균형형 전술 스킬', 108, '🔫', 'https://s4.anilist.co/file/anilistcdn/character/large/b137776-E0QuFD7y19OQ.jpg', 20),
  ('ds_daki', 'demonslayer', '다키', '상현 6 · 팔중 오비 베기', 'N', 2, array['caster','swordsman'], 330, 94, 114, '팔중 오비 광역 난무', 'meteor_aoe', '필살기 [팔중 오비 광역 난무]로 조준 대상과 양옆 인접 적(최대 3인)에게 고화력 광역 연쇄 폭격', 108, '🎀', 'https://s4.anilist.co/file/anilistcdn/character/large/b139734-ZEy1ccFcwjaK.jpg', 21),
  ('ds_rui', 'demonslayer', '루이', '하현 5 · 각사뢰 강철 거미줄', 'N', 2, array['tactician','caster'], 335, 90, 110, '혈귀술 살목롱 포박', 'quirk_erase', '필살기 [혈귀술 살목롱 포박] 발동 시 대상의 전술기·필살기를 2턴간 봉인하고 EP -35 감쇄 및 취약 부여', 108, '🕸️', 'https://s4.anilist.co/file/anilistcdn/character/large/b139739-BP0eUt2P9pRv.png', 22),
  ('ds_inosuke', 'demonslayer', '하시비라 이노스케', '짐승의 호흡 저돌맹진', 'N', 1, array['swordsman','brawler'], 280, 80, 108, '짐승의 호흡 · 공간식각 난무', 'eight_gates_burst', '[짐승의 호흡 · 공간식각 난무] 발동 시 한계를 돌파해 공격력 +20% 각성 및 폭발적인 고치명타 연타', 100, '🐗', 'https://s4.anilist.co/file/anilistcdn/character/large/n129130-SJC0Kn1DU39E.jpg', 23),
  ('ds_tamayo', 'demonslayer', '타마요', '혈귀 약학자 백일의 마향', 'N', 1, array['support','tactician'], 270, 68, 102, '인간화 약제 · 환혹의 혈향', 'healing_blossom', '[인간화 약제 · 환혹의 혈향] 발동 시 아군 전원의 체력을 대폭 회복하고 모든 약화(취약·봉인) 효과를 정화', 100, '🧪', 'https://s4.anilist.co/file/anilistcdn/character/large/b138847-rOwIPLKaR5Ux.jpg', 24),
  ('ds_sabito', 'demonslayer', '사비토', '협기 협곡의 물의 호흡 사형', 'N', 1, array['swordsman','support'], 275, 76, 106, '물의 호흡 수차 선도', 'undying_rider', '전열 배치 시 개막 아군 전체 보호막 + 전사 시 남은 동료 전원 공격력 +22% 및 EP +20 유산 계승', 100, '🦊', 'https://s4.anilist.co/file/anilistcdn/character/large/b137809-6Tkle99lCBl8.png', 25),
  ('mha_allmight', 'mha', '올마이트', '평화의 상징 전성기 원 포 올', 'UR', 6, array['brawler','vanguard'], 675, 188, 134, '유나이티드 스테이츠 오브 스매시', 'plus_ultra_smash', '아군이 위기(체력 52% 이하)에 빠지면 긴급 보호막 지원 & 자신의 EP +35 충전 후 [유나이티드 스테이츠 오브 스매시] 강타', 162, '🦅', 'https://s4.anilist.co/file/anilistcdn/character/large/b89224-K6KEuQAuYKzq.jpg', 1),
  ('mha_shigaraki', 'mha', '시가라키 토무라', '초재생 붕괴 각성 · 올 포 원', 'UR', 6, array['caster','tactician'], 655, 186, 132, '대지 연쇄 붕괴 · 올 포 원 방출', 'decay_erosion', '[대지 연쇄 붕괴 · 올 포 원 방출] 발동 시 대상의 모든 보호막과 무효화 배리어를 즉시 파괴하고 2턴간 [취약] 부여', 162, '🖐️', 'https://s4.anilist.co/file/anilistcdn/character/large/b89226-qGXqFthO4SM3.jpg', 2),
  ('mha_deku', 'mha', '미도리야 이즈쿠', '원 포 올 9대 계승자 다중 개성', 'SSR', 5, array['brawler','tactician'], 550, 156, 136, '오버드라이브 · 퀸튜플 스매시', 'super_awakening', '필살기 [오버드라이브 · 퀸튜플 스매시] 발동 시 자가 치유(20%) + 공격력 영구 각성(+20%) 후 강력한 결정타', 142, '💚', 'https://s4.anilist.co/file/anilistcdn/character/large/b89028-8w1I9o1ISHMg.png', 3),
  ('mha_bakugo', 'mha', '바쿠고 카츠키', '전신 클러스터 대폭살신', 'SSR', 5, array['brawler','caster'], 530, 160, 140, '전신 클러스터 · 하우저 임팩트', 'eight_gates_burst', '[전신 클러스터 · 하우저 임팩트] 발동 시 한계를 돌파해 공격력 +20% 각성 및 폭발적인 고치명타 연타', 142, '💥', 'https://s4.anilist.co/file/anilistcdn/character/large/b88892-bdOha3lNcaN6.png', 4),
  ('mha_endeavor', 'mha', '엔데버', 'No.1 히어로 헬플레임 극열', 'SSR', 5, array['caster','brawler'], 565, 156, 120, '플러스 울트라 프로미넌스 번', 'giant_slayer', '고체력 적에게 추가 피해를 입히며 [플러스 울트라 프로미넌스 번] 발동 시 보호막 반감 관통 고치명타 일격', 142, '🔥', 'https://s4.anilist.co/file/anilistcdn/character/large/b126158-Wix9rh7unTDQ.png', 5),
  ('mha_todoroki', 'mha', '토도로키 쇼토', '반냉반열 인화 혁작열권', 'SR', 4, array['caster'], 470, 136, 122, '인화 · 대빙해소 파동', 'meteor_aoe', '필살기 [인화 · 대빙해소 파동]로 조준 대상과 양옆 인접 적(최대 3인)에게 고화력 광역 연쇄 폭격', 128, '❄️', 'https://s4.anilist.co/file/anilistcdn/character/large/b89220-KNBwaVFAR8FD.png', 6),
  ('mha_dabi', 'mha', '다비', '2000도 창염의 업화 토우야', 'SR', 4, array['caster'], 435, 146, 124, '창염 지옥거미 · 프로미넌스 자폭열', 'malevolent_cleave', '필살기 [창염 지옥거미 · 프로미넌스 자폭열] 발동 시 적 진영 전체를 베어 가르고 최대 체력 비례 출혈 추가 피해', 128, '🔵', 'https://s4.anilist.co/file/anilistcdn/character/large/b126378-RFSljq5koy5U.png', 7),
  ('mha_hawks', 'mha', '호크스', 'No.2 히어로 강익의 최속 검사', 'SR', 4, array['tactician','swordsman'], 445, 136, 144, '강익 전우 제어 · 풍절 일섬', 'flash_assassin', '도발을 무시하고 적 후열 핵심 딜러를 직접 노려 [강익 전우 제어 · 풍절 일섬] 고치명타 암살 일격', 128, '🪶', 'https://s4.anilist.co/file/anilistcdn/character/large/b128299-eMEsWazNXE56.png', 8),
  ('mha_mirio', 'mha', '토오가타 미리오', '유에이 빅3 투과 르밀리온', 'SR', 4, array['brawler','vanguard'], 480, 134, 130, '팬텀 메너스 무적 투과 연타', 'infinity_barrier', '개막 절대 배리어(직격 2회 무효) + 필살기 발동 시 [팬텀 메너스 무적 투과 연타] 방어 무시 전체 폭격 및 배리어 재충전', 128, '🌟', 'https://s4.anilist.co/file/anilistcdn/character/large/b123527-rz0OotcLY0E4.png', 9),
  ('mha_mirko', 'mha', '미르코', 'No.5 래빗 히어로 초근접 각력', 'SR', 4, array['brawler'], 465, 140, 136, '루나 아크 · 루나 티헤라스', 'berserker_rage', '잃은 체력에 비례해 공격력이 최대 +95% 상승하며, 치명상 시 1회 체력 1 생존 + 즉시 100 EP 각성', 128, '🐇', 'https://s4.anilist.co/file/anilistcdn/character/large/b148985-7TtdK4VTzPEe.png', 10),
  ('mha_aizawa', 'mha', '아이자와 쇼타', '이레이저 헤드 개성 말소', 'R', 3, array['tactician','support'], 400, 108, 124, '개성 말소 · 포박천 제압', 'quirk_erase', '필살기 [개성 말소 · 포박천 제압] 발동 시 대상의 전술기·필살기를 2턴간 봉인하고 EP -35 감쇄 및 취약 부여', 116, '🧣', 'https://s4.anilist.co/file/anilistcdn/character/large/b89225-XBgvUhI9naVI.png', 11),
  ('mha_tokoyami', 'mha', '토코야미 후미카게', '칠흑의 다크 섀도우 라그나로크', 'R', 3, array['caster','vanguard'], 435, 118, 116, '심연암구체 · 라그나로크', 'titan_rampage', '최대 체력 +18% & 개막 보호막 획득 + 피격될 때마다 적에게 즉시 반격 피해', 116, '🐦‍⬛', 'https://s4.anilist.co/file/anilistcdn/character/large/b89898-yAYDmPQPSOTV.png', 12),
  ('mha_tamaki', 'mha', '아마지키 타마키', '유에이 빅3 선이터 키메라', 'R', 3, array['brawler','caster'], 425, 116, 116, '키메라 크라켄 · 플라즈마 캐논', 'giant_slayer', '고체력 적에게 추가 피해를 입히며 [키메라 크라켄 · 플라즈마 캐논] 발동 시 보호막 반감 관통 고치명타 일격', 116, '🐙', 'https://s4.anilist.co/file/anilistcdn/character/large/b125934-HZkorJEHedRy.png', 13),
  ('mha_toga', 'mha', '토가 히미코', '변신 개성 · 사드 맨즈 퍼레이드', 'R', 3, array['tactician','swordsman'], 390, 116, 130, '흡혈 기습 · 증식 군집 돌격', 'flash_assassin', '도발을 무시하고 적 후열 핵심 딜러를 직접 노려 [흡혈 기습 · 증식 군집 돌격] 고치명타 암살 일격', 116, '💉', 'https://s4.anilist.co/file/anilistcdn/character/large/b125619-iQxQoGHJvjRJ.png', 14),
  ('mha_overhaul', 'mha', '오버홀', '팔재중 두목 분해와 재구성', 'R', 3, array['caster','tactician'], 420, 118, 116, '분해 재구성 지면 가시 붕괴', 'decay_erosion', '[분해 재구성 지면 가시 붕괴] 발동 시 대상의 모든 보호막과 무효화 배리어를 즉시 파괴하고 2턴간 [취약] 부여', 116, '😷', 'https://s4.anilist.co/file/anilistcdn/character/large/126357-d5wTLYqKchRv.jpg', 15),
  ('mha_twice', 'mha', '트와이스', '2배 증식 사드 맨즈 퍼레이드', 'R', 3, array['support','tactician'], 405, 110, 118, '무한 분신 군단 엄호', 'shadow_summon', '개막 아군 전체 보호막 & 치명타율 +8% 지원 + [무한 분신 군단 엄호] 발동 시 전원 결계 및 공격력 상승', 116, '🎭', 'https://s4.anilist.co/file/anilistcdn/character/large/b89589-0ICQRy2iXj2l.png', 16),
  ('mha_stain', 'mha', '스테인', '히어로 살해자 응혈 마비', 'R', 3, array['swordsman','tactician'], 395, 116, 128, '응혈 개성 행동 불능 참격', 'quirk_erase', '필살기 [응혈 개성 행동 불능 참격] 발동 시 대상의 전술기·필살기를 2턴간 봉인하고 EP -35 감쇄 및 취약 부여', 116, '🗡️', 'https://s4.anilist.co/file/anilistcdn/character/large/b126067-ZL6sRFyaqX9c.png', 17),
  ('mha_kirishima', 'mha', '키리시마 에이지로', '경화 안브레이커블 열혈 방패', 'N', 2, array['vanguard','brawler'], 390, 88, 96, '열혈 경화 안브레이커블', 'iron_fortress', '개막 최대 체력 32% 철벽 보호막 보유 + [열혈 경화 안브레이커블] 발동 시 도발 수호 및 아군 전체 보호막·공격력 강화', 108, '🛡️', 'https://s4.anilist.co/file/anilistcdn/character/large/b89243-R2WJlNuj3aEs.jpg', 18),
  ('mha_iida', 'mha', '이이다 텐야', '엔진 레시프로 터보 반장', 'N', 2, array['brawler','support'], 350, 92, 126, '레시프로 터보 음속 킥', 'resonance_strike', '[레시프로 터보 음속 킥]로 대상과 인접 적(최대 3인)을 동시에 공명 타격하는 균형형 전술 스킬', 108, '🦿', 'https://s4.anilist.co/file/anilistcdn/character/large/b89222-TL8MQM3wJgEB.png', 19),
  ('mha_kaminari', 'mha', '카미나리 덴키', '대전 130만 볼트 방전', 'N', 2, array['caster'], 325, 96, 112, '무차별 방전 130만 볼트', 'meteor_aoe', '필살기 [무차별 방전 130만 볼트]로 조준 대상과 양옆 인접 적(최대 3인)에게 고화력 광역 연쇄 폭격', 108, '⚡', 'https://s4.anilist.co/file/anilistcdn/character/large/b89249-Ygc30RlYoFta.png', 20),
  ('mha_momo', 'mha', '야오요로즈 모모', '창조 개성 중화기 보급', 'N', 2, array['support','tactician'], 340, 88, 108, '중화포 창조 · 아군 방벽 보급', 'shadow_summon', '개막 아군 전체 보호막 & 치명타율 +8% 지원 + [중화포 창조 · 아군 방벽 보급] 발동 시 전원 결계 및 공격력 상승', 108, '⚙️', 'https://s4.anilist.co/file/anilistcdn/character/large/b89241-Q8KzAfX4Qe2y.png', 21),
  ('mha_shinso', 'mha', '신소 히토시', '페르소나 코드 세뇌', 'N', 2, array['tactician'], 325, 86, 112, '음성 변조 세뇌 봉쇄', 'quirk_erase', '필살기 [음성 변조 세뇌 봉쇄] 발동 시 대상의 전술기·필살기를 2턴간 봉인하고 EP -35 감쇄 및 취약 부여', 108, '🎙️', 'https://s4.anilist.co/file/anilistcdn/character/large/b89242-u1des6AfOzVQ.png', 22),
  ('mha_uraraka', 'mha', '우라라카 오차코', '제로 그래비티 구원 히어로', 'N', 1, array['support'], 275, 70, 106, '무중력 부유 결계 엄호', 'shadow_summon', '개막 아군 전체 보호막 & 치명타율 +8% 지원 + [무중력 부유 결계 엄호] 발동 시 전원 결계 및 공격력 상승', 100, '🪐', 'https://s4.anilist.co/file/anilistcdn/character/large/b89221-gSF2a4gPbG4m.png', 23),
  ('mha_eri', 'mha', '에리', '시간을 되감는 뿔의 기적', 'N', 1, array['support'], 265, 62, 102, '되감기 완전 치유 축복', 'healing_blossom', '[되감기 완전 치유 축복] 발동 시 아군 전원의 체력을 대폭 회복하고 모든 약화(취약·봉인) 효과를 정화', 100, '🦄', 'https://s4.anilist.co/file/anilistcdn/character/large/126093-1SuOurVJnRla.jpg', 24),
  ('mha_tsuyu', 'mha', '아스이 츠유', '프로피 침착한 구조 지원', 'N', 1, array['support','tactician'], 275, 74, 110, '위장 보호색 연계 타격', 'resonance_strike', '[위장 보호색 연계 타격]로 대상과 인접 적(최대 3인)을 동시에 공명 타격하는 균형형 전술 스킬', 100, '🐸', 'https://s4.anilist.co/file/anilistcdn/character/large/b89223-5762vburxnlz.png', 25),
  ('hxh_meruem', 'hxh', '메르엠', '키메라 앤트의 왕 절대 진화', 'UR', 6, array['brawler','caster'], 690, 188, 140, '포톤 오라 지배 · 분노의 섬광포', 'conqueror_haki', '개막 패기로 적 전체 공격력을 위압 감소시키고, [포톤 오라 지배 · 분노의 섬광포]로 적 전체 폭격(저체력 적 처형 보너스)', 162, '👑', 'https://s4.anilist.co/file/anilistcdn/character/large/b23277-EYmIxzL64Mji.png', 1),
  ('hxh_netero', 'hxh', '아이작 네테로', '헌터협회 제12대 회장 백식관음', 'UR', 6, array['brawler','caster'], 640, 186, 144, '백식관음 제로(零)의 손', 'infinity_barrier', '개막 절대 배리어(직격 2회 무효) + 필살기 발동 시 [백식관음 제로(零)의 손] 방어 무시 전체 폭격 및 배리어 재충전', 162, '🙏', 'https://s4.anilist.co/file/anilistcdn/character/large/b14489-WgGsdlQJka65.jpg', 2),
  ('hxh_gon', 'hxh', '곤 프릭스', '제약과 서약 강제 성장 가위바위보', 'SSR', 5, array['brawler'], 560, 162, 128, '제약과 서약 · 최후의 가위바위보 바위', 'late_one_punch', '느긋하게 에너지를 모은 뒤 100 EP 달성 시 보호막을 무시하는 345% 규격 외 일격 [제약과 서약 · 최후의 가위바위보 바위] 작렬', 170, '✊', 'https://s4.anilist.co/file/anilistcdn/character/large/b30-lyFExKyDhefc.jpg', 3),
  ('hxh_killua', 'hxh', '키르아 조르딕', '칸무루(신속) 전광석화 암살자', 'SSR', 5, array['tactician','brawler'], 525, 156, 148, '칸무루 · 질풍신뢰 뇌장', 'flash_assassin', '도발을 무시하고 적 후열 핵심 딜러를 직접 노려 [칸무루 · 질풍신뢰 뇌장] 고치명타 암살 일격', 142, '⚡', 'https://s4.anilist.co/file/anilistcdn/character/large/b27-Z5O02kQUydpT.jpg', 4),
  ('hxh_chrollo', 'hxh', '클로로 루실후르', '환영여단 단장 도적의 극의', 'SSR', 5, array['tactician','caster'], 545, 152, 132, '스킬 헌터 · 태양과 달의 각인 폭발', 'copy_counter', '기본 회피율 +18% 및 피격 시 45% 확률로 적의 공격을 흘려내며 날카로운 카운터 반격', 142, '📖', 'https://s4.anilist.co/file/anilistcdn/character/large/b58-USOmsz3nursi.jpg', 5),
  ('hxh_kurapika', 'hxh', '크라피카', '붉은 눈 엠페러 타임(절대시간)', 'SR', 4, array['tactician','caster'], 455, 138, 130, '엠페러 타임 · 속박하는 중지의 사슬', 'quirk_erase', '필살기 [엠페러 타임 · 속박하는 중지의 사슬] 발동 시 대상의 전술기·필살기를 2턴간 봉인하고 EP -35 감쇄 및 취약 부여', 128, '⛓️', 'https://s4.anilist.co/file/anilistcdn/character/large/b28-ivA7UGnfE40a.png', 6),
  ('hxh_hisoka', 'hxh', '히소카 모로', '변덕스러운 마술사 번지 껌', 'SR', 4, array['tactician','brawler'], 470, 138, 130, '신축자재의 사랑(번지 껌) 역습', 'copy_counter', '기본 회피율 +18% 및 피격 시 45% 확률로 적의 공격을 흘려내며 날카로운 카운터 반격', 128, '🃏', 'https://s4.anilist.co/file/anilistcdn/character/large/b31-FZckOuu7L1un.png', 7),
  ('hxh_pitou', 'hxh', '네페르피트', '왕속 직속 호위군 테르프시코라', 'SR', 4, array['brawler','support'], 485, 138, 138, '흑자무상(테르프시코라) 한계 돌파', 'berserker_rage', '잃은 체력에 비례해 공격력이 최대 +95% 상승하며, 치명상 시 1회 체력 1 생존 + 즉시 100 EP 각성', 128, '🐱', 'https://s4.anilist.co/file/anilistcdn/character/large/b12300-kYzopQUTLa9A.png', 8),
  ('hxh_ging', 'hxh', '진 프릭스', '더블헌터 십이지 천재 넨 능력자', 'SR', 4, array['brawler','tactician'], 475, 136, 132, '타격계 능력 즉석 응용 카운터', 'super_awakening', '필살기 [타격계 능력 즉석 응용 카운터] 발동 시 자가 치유(20%) + 공격력 영구 각성(+20%) 후 강력한 결정타', 128, '🧭', 'https://s4.anilist.co/file/anilistcdn/character/large/26-VpZXIwOdcz8p.jpg', 9),
  ('hxh_feitan', 'hxh', '페이탄 포르토르', '환영여단 고문관 페인 패커', 'SR', 4, array['swordsman','caster'], 445, 142, 136, '용서받지 못할 자 · 라이징 선', 'berserker_rage', '잃은 체력에 비례해 공격력이 최대 +95% 상승하며, 치명상 시 1회 체력 1 생존 + 즉시 100 EP 각성', 128, '☀️', 'https://s4.anilist.co/file/anilistcdn/character/large/3195.jpg', 10),
  ('hxh_illumi', 'hxh', '이르미 조르딕', '조르딕가 장남 침인간 조작', 'R', 3, array['tactician'], 400, 116, 126, '침인간 신경 지배 암살', 'quirk_erase', '필살기 [침인간 신경 지배 암살] 발동 시 대상의 전술기·필살기를 2턴간 봉인하고 EP -35 감쇄 및 취약 부여', 116, '📍', 'https://s4.anilist.co/file/anilistcdn/character/large/b57-pTFguojSOQZW.png', 11),
  ('hxh_kite', 'hxh', '카이토', '기분 나쁜 삐에로 크레이지 슬롯', 'R', 3, array['swordsman','tactician'], 410, 118, 122, '크레이지 슬롯 2번 사신의 원무곡', 'malevolent_cleave', '필살기 [크레이지 슬롯 2번 사신의 원무곡] 발동 시 적 진영 전체를 베어 가르고 최대 체력 비례 출혈 추가 피해', 116, '🎰', 'https://s4.anilist.co/file/anilistcdn/character/large/b20594-QQJBR3LYobbv.jpg', 12),
  ('hxh_bisky', 'hxh', '비스케 크루거', '더블 스톤 헌터 진정한 본모습', 'R', 3, array['brawler','support'], 440, 112, 112, '마사지사 쿠키짱 피로 회복 & 강타', 'healing_blossom', '[마사지사 쿠키짱 피로 회복 & 강타] 발동 시 아군 전원의 체력을 대폭 회복하고 모든 약화(취약·봉인) 효과를 정화', 116, '💎', 'https://s4.anilist.co/file/anilistcdn/character/large/b13898-nHq3fRmp9uPD.png', 13),
  ('hxh_zeno', 'hxh', '제노 조르딕', '조르딕 당주 드래곤 다이브', 'R', 3, array['caster','tactician'], 405, 118, 122, '용성군(드래곤 다이브) 광역 강하', 'meteor_aoe', '필살기 [용성군(드래곤 다이브) 광역 강하]로 조준 대상과 양옆 인접 적(최대 3인)에게 고화력 광역 연쇄 폭격', 116, '🐉', 'https://s4.anilist.co/file/anilistcdn/character/large/n59-6mnrlhnGe2mw.png', 14),
  ('hxh_silva', 'hxh', '실버 조르딕', '조르딕 가주 대형 오라구', 'R', 3, array['brawler','vanguard'], 445, 118, 118, '쌍거대 넨 구체 분쇄', 'giant_slayer', '고체력 적에게 추가 피해를 입히며 [쌍거대 넨 구체 분쇄] 발동 시 보호막 반감 관통 고치명타 일격', 116, '🦁', 'https://s4.anilist.co/file/anilistcdn/character/large/60.jpg', 15),
  ('hxh_morel', 'hxh', '모라우 맥카나시', '바다 헌터 딥 퍼플 연기자재', 'R', 3, array['vanguard','tactician'], 445, 106, 112, '스모키 제일 연막 요새', 'iron_fortress', '개막 최대 체력 32% 철벽 보호막 보유 + [스모키 제일 연막 요새] 발동 시 도발 수호 및 아군 전체 보호막·공격력 강화', 116, '💨', 'https://s4.anilist.co/file/anilistcdn/character/large/b29806-49vvaQbvx7Ag.jpg', 16),
  ('hxh_uvogin', 'hxh', '우보긴', '환영여단 강화계의 극치 빅뱅', 'R', 3, array['brawler','vanguard'], 470, 120, 100, '초파괴권(빅뱅 임팩트)', 'titan_rampage', '최대 체력 +18% & 개막 보호막 획득 + 피격될 때마다 적에게 즉시 반격 피해', 116, '💥', 'https://s4.anilist.co/file/anilistcdn/character/large/5836.jpg', 17),
  ('hxh_knuckle', 'hxh', '너클 바인', '천상부지 유아독존 포트클린', 'N', 2, array['brawler','tactician'], 355, 92, 114, '하코와레 이자 누적 파산', 'decay_erosion', '[하코와레 이자 누적 파산] 발동 시 대상의 모든 보호막과 무효화 배리어를 즉시 파괴하고 2턴간 [취약] 부여', 108, '🥊', 'https://s4.anilist.co/file/anilistcdn/character/large/b29809-wAoam5TkZilJ.png', 18),
  ('hxh_pouf', 'hxh', '샤우아푸프', '호위군 영혼의 메시지 인분', 'N', 2, array['caster','support'], 340, 90, 116, '벨제부브 분신 최면 인분', 'shadow_summon', '개막 아군 전체 보호막 & 치명타율 +8% 지원 + [벨제부브 분신 최면 인분] 발동 시 전원 결계 및 공격력 상승', 108, '🦋', 'https://s4.anilist.co/file/anilistcdn/character/large/n41135-tTO36i1YAA5L.jpg', 19),
  ('hxh_machi', 'hxh', '마치 코마치네', '환영여단 넨사 봉합', 'N', 2, array['support','tactician'], 330, 90, 118, '넨사 긴급 봉합 & 추적', 'healing_blossom', '[넨사 긴급 봉합 & 추적] 발동 시 아군 전원의 체력을 대폭 회복하고 모든 약화(취약·봉인) 효과를 정화', 108, '🧵', 'https://s4.anilist.co/file/anilistcdn/character/large/b5830-IEl8BCasHZvG.png', 20),
  ('hxh_shizuku', 'hxh', '시즈쿠 무라사키', '진공청소기 데메짱 흡수', 'N', 2, array['caster','support'], 325, 92, 108, '데메짱 불순물 완전 흡입', 'decay_erosion', '[데메짱 불순물 완전 흡입] 발동 시 대상의 모든 보호막과 무효화 배리어를 즉시 파괴하고 2턴간 [취약] 부여', 108, '🧹', 'https://s4.anilist.co/file/anilistcdn/character/large/5833.jpg', 21),
  ('hxh_nobunaga', 'hxh', '노부나가 하자마', '환영여단 반경 4m 엔(圓) 발도', 'N', 2, array['swordsman'], 345, 98, 116, '4m 엔 영역 즉각 거합 베기', 'copy_counter', '기본 회피율 +18% 및 피격 시 45% 확률로 적의 공격을 흘려내며 날카로운 카운터 반격', 108, '⚔️', 'https://s4.anilist.co/file/anilistcdn/character/large/n5831-COYqtVagw99J.png', 22),
  ('hxh_leorio', 'hxh', '레오리오 파라디나이트', '의학 지망생 원격 워프 펀치', 'N', 1, array['support','brawler'], 280, 72, 100, '원격 방출 어퍼컷 & 의무 진료', 'healing_blossom', '[원격 방출 어퍼컷 & 의무 진료] 발동 시 아군 전원의 체력을 대폭 회복하고 모든 약화(취약·봉인) 효과를 정화', 100, '💼', 'https://s4.anilist.co/file/anilistcdn/character/large/b29-RgzoSeKmDYzl.jpg', 23),
  ('hxh_alluka', 'hxh', '아르카 조르딕', '나니카의 소원 성취', 'N', 1, array['support'], 265, 64, 104, '나니카의 기적 소원 치유', 'healing_blossom', '[나니카의 기적 소원 치유] 발동 시 아군 전원의 체력을 대폭 회복하고 모든 약화(취약·봉인) 효과를 정화', 100, '🎀', 'https://s4.anilist.co/file/anilistcdn/character/large/b52425-0doIaKgpDbds.jpg', 24),
  ('hxh_meleoron', 'hxh', '멜레오론', '신의 공범자 완전 은신', 'N', 1, array['support','tactician'], 260, 68, 112, '퍼펙트 플랜 아군 치명 기습 보조', 'shadow_summon', '개막 아군 전체 보호막 & 치명타율 +8% 지원 + [퍼펙트 플랜 아군 치명 기습 보조] 발동 시 전원 결계 및 공격력 상승', 100, '🦎', 'https://s4.anilist.co/file/anilistcdn/character/large/29808.jpg', 25),
  ('csm_pochita', 'csm', '포치타', '지옥의 영웅 진정한 체인소 맨', 'UR', 6, array['swordsman','brawler'], 685, 192, 142, '이름을 지우는 지옥의 전기톱 난무', 'berserker_rage', '잃은 체력에 비례해 공격력이 최대 +95% 상승하며, 치명상 시 1회 체력 1 생존 + 즉시 100 EP 각성', 162, '🪚', 'https://s4.anilist.co/file/anilistcdn/character/large/b170266-bBXPkNJnd3mg.png', 1),
  ('csm_makima', 'csm', '마키마', '공안 대마특이4과 지배의 악마', 'UR', 6, array['caster','tactician'], 650, 184, 134, '지배의 사슬 · 불가침 생명 계약(빵)', 'infinity_barrier', '개막 절대 배리어(직격 2회 무효) + 필살기 발동 시 [지배의 사슬 · 불가침 생명 계약(빵)] 방어 무시 전체 폭격 및 배리어 재충전', 162, '👁️', 'https://s4.anilist.co/file/anilistcdn/character/large/b137080-UHcynYNjb5ZU.png', 2),
  ('csm_yami', 'csm', '어둠의 악마', '한 번도 죽지 않은 근원적 공포', 'SSR', 5, array['caster','tactician'], 580, 162, 130, '초월적 어둠의 절단과 침묵', 'quirk_erase', '필살기 [초월적 어둠의 절단과 침묵] 발동 시 대상의 전술기·필살기를 2턴간 봉인하고 EP -35 감쇄 및 취약 부여', 142, '🌑', 'https://s4.anilist.co/file/anilistcdn/character/large/b212321-sReZKv8a1zaL.png', 3),
  ('csm_denji', 'csm', '덴지', '피를 마시면 되살아나는 체인소', 'SSR', 5, array['swordsman','brawler'], 565, 156, 128, '영구기관 혈액 시동 전기톱 돌격', 'berserker_rage', '잃은 체력에 비례해 공격력이 최대 +95% 상승하며, 치명상 시 1회 체력 1 생존 + 즉시 100 EP 각성', 142, '🩸', 'https://s4.anilist.co/file/anilistcdn/character/large/b130102-FO1VHNnEnLlB.png', 4),
  ('csm_yoru', 'csm', '요루', '전쟁의 악마 죄책감 무기 연성', 'SSR', 5, array['swordsman','caster'], 545, 158, 128, '자유의 여신 저격포 · 척수검', 'giant_slayer', '고체력 적에게 추가 피해를 입히며 [자유의 여신 저격포 · 척수검] 발동 시 보호막 반감 관통 고치명타 일격', 142, '🗡️', 'https://s4.anilist.co/file/anilistcdn/character/large/b282872-taoHfD0JGiZG.jpg', 5),
  ('csm_reze', 'csm', '레제', '폭탄의 악마 하이브리드 봄 걸', 'SR', 4, array['caster','brawler'], 455, 142, 134, '핀 뽑기 연쇄 대폭발 도약', 'meteor_aoe', '필살기 [핀 뽑기 연쇄 대폭발 도약]로 조준 대상과 양옆 인접 적(최대 3인)에게 고화력 광역 연쇄 폭격', 128, '💣', 'https://s4.anilist.co/file/anilistcdn/character/large/b148740-ceAibPxLW8rR.png', 6),
  ('csm_quanxi', 'csm', '콴시', '최초의 데블 헌터 활의 마인', 'SR', 4, array['swordsman','tactician'], 465, 140, 144, '광속 참수 연격 · 화살비', 'flash_assassin', '도발을 무시하고 적 후열 핵심 딜러를 직접 노려 [광속 참수 연격 · 화살비] 고치명타 암살 일격', 128, '🏹', 'https://s4.anilist.co/file/anilistcdn/character/large/b162123-GmQLb9p2iWxQ.jpg', 7),
  ('csm_aki', 'csm', '하야카와 아키', '미래의 악마 & 저주의 검 계약자', 'SR', 4, array['swordsman','tactician'], 460, 134, 126, '미래 예지 흘리기 · 여우의 악마 콩', 'copy_counter', '기본 회피율 +18% 및 피격 시 45% 확률로 적의 공격을 흘려내며 날카로운 카운터 반격', 128, '🦊', 'https://s4.anilist.co/file/anilistcdn/character/large/b137081-TSrUR3mUJL6r.png', 8),
  ('csm_power', 'csm', '파워', '피의 마인 천재(?) 노벨상 후보', 'SR', 4, array['brawler','swordsman'], 465, 138, 124, '천 톤 피의 망치 · 혈창 소나기', 'eight_gates_burst', '[천 톤 피의 망치 · 혈창 소나기] 발동 시 한계를 돌파해 공격력 +20% 각성 및 폭발적인 고치명타 연타', 128, '🔨', 'https://s4.anilist.co/file/anilistcdn/character/large/b137079-6yLEUYR3bmpr.png', 9),
  ('csm_kishibe', 'csm', '키시베', '공안 최강의 노련한 데블 헌터', 'SR', 4, array['tactician','brawler'], 480, 134, 124, '미친놈만이 살아남는 실전 급소술', 'giant_slayer', '고체력 적에게 추가 피해를 입히며 [미친놈만이 살아남는 실전 급소술] 발동 시 보호막 반감 관통 고치명타 일격', 128, '🥃', 'https://s4.anilist.co/file/anilistcdn/character/large/b144593-hdCTT9t54z0s.png', 10),
  ('csm_asa', 'csm', '미타카 아사', '초강력 수족관 창 무기화', 'R', 3, array['swordsman','tactician'], 405, 116, 118, '초강력 제복검 · 수족관 창 투척', 'decay_erosion', '[초강력 제복검 · 수족관 창 투척] 발동 시 대상의 모든 보호막과 무효화 배리어를 즉시 파괴하고 2턴간 [취약] 부여', 116, '⚔️', 'https://s4.anilist.co/file/anilistcdn/character/large/b282389-Mr4vAa8Du2Jx.jpg', 11),
  ('csm_angel', 'csm', '천사의 악마', '수명을 깎아 빚은 천년 수명 창', 'R', 3, array['caster','support'], 390, 120, 120, '사용 수명 100년 광륜의 창', 'plus_ultra_smash', '아군이 위기(체력 52% 이하)에 빠지면 긴급 보호막 지원 & 자신의 EP +35 충전 후 [사용 수명 100년 광륜의 창] 강타', 116, '🪽', 'https://s4.anilist.co/file/anilistcdn/character/large/b152231-xNV2YsTRzEcS.png', 12),
  ('csm_yoshida', 'csm', '요시다 히로후미', '민간 1급 문어의 악마 계약자', 'R', 3, array['tactician','vanguard'], 425, 112, 124, '문어 촉수 결계 및 연막 구속', 'iron_fortress', '개막 최대 체력 32% 철벽 보호막 보유 + [문어 촉수 결계 및 연막 구속] 발동 시 도발 수호 및 아군 전체 보호막·공격력 강화', 116, '🐙', 'https://s4.anilist.co/file/anilistcdn/character/large/b162080-fbX6t96GUQpo.jpg', 13),
  ('csm_katana', 'csm', '사무라이 소드', '일본도의 악마 거합 발도', 'R', 3, array['swordsman'], 415, 118, 128, '초고속 직선 거합 일섬', 'flash_assassin', '도발을 무시하고 적 후열 핵심 딜러를 직접 노려 [초고속 직선 거합 일섬] 고치명타 암살 일격', 116, '🗡️', 'https://s4.anilist.co/file/anilistcdn/character/large/b157241-GkgQVzkFrmUD.jpg', 14),
  ('csm_fami', 'csm', '기아의 악마', '묵시록의 자매 굶주림의 지배', 'R', 3, array['caster','tactician'], 415, 112, 116, '기아 복종 인형 소환', 'decay_erosion', '[기아 복종 인형 소환] 발동 시 대상의 모든 보호막과 무효화 배리어를 즉시 파괴하고 2턴간 [취약] 부여', 116, '⚖️', 'https://s4.anilist.co/file/anilistcdn/character/large/b294475-3DOVtMBudU9f.jpg', 15),
  ('csm_himeno', 'csm', '히메노', '유령의 악마 전부 바친 오른팔', 'R', 3, array['support','tactician'], 400, 108, 114, '보이지 않는 고스트 압살 & 유품 계승', 'undying_rider', '전열 배치 시 개막 아군 전체 보호막 + 전사 시 남은 동료 전원 공격력 +22% 및 EP +20 유산 계승', 116, '👻', 'https://s4.anilist.co/file/anilistcdn/character/large/b144596-kvL6SD2litJu.png', 16),
  ('csm_cosmo', 'csm', '코스모', '우주의 마인 할로윈 전지 충격', 'R', 3, array['caster','tactician'], 375, 114, 118, '할로윈! 무한 우주 정보 주입 봉인', 'quirk_erase', '필살기 [할로윈! 무한 우주 정보 주입 봉인] 발동 시 대상의 전술기·필살기를 2턴간 봉인하고 EP -35 감쇄 및 취약 부여', 116, '🎃', 'https://s4.anilist.co/file/anilistcdn/character/large/b172890-l35ftRwlTBwh.png', 17),
  ('csm_beam', 'csm', '빔', '상어의 마인 체인소 님의 충신', 'N', 2, array['brawler','vanguard'], 370, 94, 116, '지형 잠영 상어 물어뜯기', 'resonance_strike', '[지형 잠영 상어 물어뜯기]로 대상과 인접 적(최대 3인)을 동시에 공명 타격하는 균형형 전술 스킬', 108, '🦈', 'https://s4.anilist.co/file/anilistcdn/character/large/b157232-5GuWeqoFN9Kq.jpg', 18),
  ('csm_violence', 'csm', '폭력의 마인', '독가면 해제 순수 격투가', 'N', 2, array['brawler','vanguard'], 380, 94, 106, '가면 해제 헤비 킥', 'iron_fortress', '개막 최대 체력 32% 철벽 보호막 보유 + [가면 해제 헤비 킥] 발동 시 도발 수호 및 아군 전체 보호막·공격력 강화', 108, '🎭', 'https://s4.anilist.co/file/anilistcdn/character/large/b157231-hV81SwGqxl2R.jpg', 19),
  ('csm_nayuta', 'csm', '나유타', '새로 태어난 작은 지배의 악마', 'N', 2, array['tactician','support'], 320, 90, 114, '꼬마 지배 사슬 교란', 'quirk_erase', '필살기 [꼬마 지배 사슬 교란] 발동 시 대상의 전술기·필살기를 2턴간 봉인하고 EP -35 감쇄 및 취약 부여', 108, '✌️', 'https://s4.anilist.co/file/anilistcdn/character/large/b199767-VU8RyHRj9MVY.png', 20),
  ('csm_future', 'csm', '미래의 악마', '미래는 최고다 예언의 춤', 'N', 2, array['support','tactician'], 335, 86, 120, '최고의 미래 예지 회피 버프', 'shadow_summon', '개막 아군 전체 보호막 & 치명타율 +8% 지원 + [최고의 미래 예지 회피 버프] 발동 시 전원 결계 및 공격력 상승', 108, '👁️', 'https://s4.anilist.co/file/anilistcdn/character/large/b172887-qMCjXPXMSKRk.png', 21),
  ('csm_prinz', 'csm', '프린시', '거미의 악마 지옥 지퍼 이동', 'N', 2, array['tactician','support'], 335, 92, 114, '여덟 다리 관통 급습', 'flash_assassin', '도발을 무시하고 적 후열 핵심 딜러를 직접 노려 [여덟 다리 관통 급습] 고치명타 암살 일격', 108, '🕷️', 'https://s4.anilist.co/file/anilistcdn/character/large/b157277-h6M1umQ3N2ve.jpg', 22),
  ('csm_kobeni', 'csm', '히가시야마 코베니', '울면서 다 피하는 식칼 신들림', 'N', 1, array['swordsman','tactician'], 265, 78, 122, '패닉 상태 초인적 회피 반격', 'copy_counter', '기본 회피율 +18% 및 피격 시 45% 확률로 적의 공격을 흘려내며 날카로운 카운터 반격', 100, '🔪', 'https://s4.anilist.co/file/anilistcdn/character/large/b144594-0dbO1NSYeZ12.png', 23),
  ('csm_nyaako', 'csm', '냐코', '파워의 소중한 고양이 힐링', 'N', 1, array['support'], 260, 62, 108, '그르릉 심리 안정 치유', 'healing_blossom', '[그르릉 심리 안정 치유] 발동 시 아군 전원의 체력을 대폭 회복하고 모든 약화(취약·봉인) 효과를 정화', 100, '🐈', 'https://s4.anilist.co/file/anilistcdn/character/large/b174271-iC0Ul9YfLOk6.png', 24),
  ('csm_bucky', 'csm', '코케피', '통통 닭의 악마 마스코트', 'N', 1, array['support'], 250, 60, 102, '눈물의 반전 사기 폭발', 'undying_rider', '전열 배치 시 개막 아군 전체 보호막 + 전사 시 남은 동료 전원 공격력 +22% 및 EP +20 유산 계승', 100, '🐔', 'https://s4.anilist.co/file/anilistcdn/character/large/b282388-ZPxNlprwztgI.jpg', 25),
  ('fma_edward', 'fma', '에드워드 엘릭', '진리를 본 강철의 연금술사', 'UR', 6, array['brawler','caster'], 650, 184, 138, '박수 연성 · 등가교환 반격 돌파', 'super_awakening', '필살기 [박수 연성 · 등가교환 반격 돌파] 발동 시 자가 치유(20%) + 공격력 영구 각성(+20%) 후 강력한 결정타', 162, '⚗️', 'https://s4.anilist.co/file/anilistcdn/character/large/b11-TA5Nuk7EDUZG.jpg', 1),
  ('fma_father', 'fma', '플라스크 속의 난쟁이', '신을 삼킨 호문쿨루스의 아버지', 'UR', 6, array['caster','vanguard'], 695, 186, 128, '미니 태양 창조 · 현자의 돌 방벽', 'infinity_barrier', '개막 절대 배리어(직격 2회 무효) + 필살기 발동 시 [미니 태양 창조 · 현자의 돌 방벽] 방어 무시 전체 폭격 및 배리어 재충전', 162, '☀️', 'https://s4.anilist.co/file/anilistcdn/character/large/n15542-7kL0vJ9U8bVR.png', 2),
  ('fma_mustang', 'fma', '로이 머스탱', '불꽃의 연금술사 발화포 장갑', 'SSR', 5, array['caster'], 535, 164, 126, '정밀 핀포인트 연쇄 화염 소각', 'meteor_aoe', '필살기 [정밀 핀포인트 연쇄 화염 소각]로 조준 대상과 양옆 인접 적(최대 3인)에게 고화력 광역 연쇄 폭격', 142, '🔥', 'https://s4.anilist.co/file/anilistcdn/character/large/b68-moBLY2WO2am3.png', 3),
  ('fma_bradley', 'fma', '킹 브래들리', '최강의 눈 라스(분노) 대총통', 'SSR', 5, array['swordsman','tactician'], 545, 162, 146, '최강의 눈 간파 · 오도류 초고속 참격', 'flash_assassin', '도발을 무시하고 적 후열 핵심 딜러를 직접 노려 [최강의 눈 간파 · 오도류 초고속 참격] 고치명타 암살 일격', 142, '⚔️', 'https://s4.anilist.co/file/anilistcdn/character/large/b5103-jnflrjKevO3z.png', 4),
  ('fma_hohenheim', 'fma', '반 호엔하임', '빛의 호엔하임 53만 현자의 돌', 'SSR', 5, array['caster','support'], 590, 148, 120, '53만 영혼의 대화 · 대지 역전 결계', 'healing_blossom', '[53만 영혼의 대화 · 대지 역전 결계] 발동 시 아군 전원의 체력을 대폭 회복하고 모든 약화(취약·봉인) 효과를 정화', 142, '🌟', 'https://s4.anilist.co/file/anilistcdn/character/large/b9792-YA8kiO4NjmGL.jpg', 5),
  ('fma_alphonse', 'fma', '알폰스 엘릭', '강철 갑옷에 깃든 상냥한 영혼', 'SR', 4, array['vanguard','caster'], 530, 128, 110, '현자의 돌 공명 연성 방벽', 'iron_fortress', '개막 최대 체력 32% 철벽 보호막 보유 + [현자의 돌 공명 연성 방벽] 발동 시 도발 수호 및 아군 전체 보호막·공격력 강화', 128, '🛡️', 'https://s4.anilist.co/file/anilistcdn/character/large/b12-tCKu8yK5kFL5.jpg', 6),
  ('fma_scar', 'fma', '스카', '이슈발의 복수자 분해와 재구축', 'SR', 4, array['brawler','tactician'], 475, 140, 126, '양팔의 문신 · 물질 분해 일격', 'decay_erosion', '[양팔의 문신 · 물질 분해 일격] 발동 시 대상의 모든 보호막과 무효화 배리어를 즉시 파괴하고 2턴간 [취약] 부여', 128, '✖️', 'https://s4.anilist.co/file/anilistcdn/character/large/b66-bLbGWXrmDqfV.png', 7),
  ('fma_greed', 'fma', '그리드', '최강의 방패 탄소 경화 호문쿨루스', 'SR', 4, array['vanguard','brawler'], 515, 134, 120, '최강의 방패 다이아몬드 장갑', 'titan_rampage', '최대 체력 +18% & 개막 보호막 획득 + 피격될 때마다 적에게 즉시 반격 피해', 128, '💎', 'https://s4.anilist.co/file/anilistcdn/character/large/b351-XMQzTuMy2Xtn.jpg', 8),
  ('fma_ling', 'fma', '린 야오', '싱국 제12황자 그리드 공명', 'SR', 4, array['swordsman','brawler'], 465, 138, 134, '용맥 감지 검술 · 왕의 그릇', 'copy_counter', '기본 회피율 +18% 및 피격 시 45% 확률로 적의 공격을 흘려내며 날카로운 카운터 반격', 128, '🐉', 'https://s4.anilist.co/file/anilistcdn/character/large/b3293-2GiFTmLQnBw8.jpg', 9),
  ('fma_pride', 'fma', '셀림 브래들리', '최초의 호문쿨루스 프라이드 그림자', 'SR', 4, array['caster','tactician'], 460, 138, 126, '어둠의 눈 그림자 칼날 포식', 'malevolent_cleave', '필살기 [어둠의 눈 그림자 칼날 포식] 발동 시 적 진영 전체를 베어 가르고 최대 체력 비례 출혈 추가 피해', 128, '👁️', 'https://s4.anilist.co/file/anilistcdn/character/large/10982.jpg', 10),
  ('fma_olivier', 'fma', '올리비에 암스트롱', '브릭스의 북벽 여장군', 'R', 3, array['swordsman','tactician'], 420, 116, 122, '약육강식 브릭스 전차 돌격령', 'conqueror_haki', '개막 패기로 적 전체 공격력을 위압 감소시키고, [약육강식 브릭스 전차 돌격령]로 적 전체 폭격(저체력 적 처형 보너스)', 116, '❄️', 'https://s4.anilist.co/file/anilistcdn/character/large/n3934-MKTV6tQeP8T3.png', 11),
  ('fma_alex', 'fma', '알렉스 암스트롱', '호완의 연금술사 대대로 전해지는 예술', 'R', 3, array['vanguard','brawler'], 465, 112, 102, '예술적 근육 연성 암석 포탄', 'iron_fortress', '개막 최대 체력 32% 철벽 보호막 보유 + [예술적 근육 연성 암석 포탄] 발동 시 도발 수호 및 아군 전체 보호막·공격력 강화', 116, '💪', 'https://s4.anilist.co/file/anilistcdn/character/large/b2079-RnhPS44vyqpJ.jpg', 12),
  ('fma_izumi', 'fma', '이즈미 커티스', '엘릭 형제의 스승 지나가던 주부', 'R', 3, array['brawler','caster'], 425, 118, 122, '일원론 체술 업어치기 & 연성', 'giant_slayer', '고체력 적에게 추가 피해를 입히며 [일원론 체술 업어치기 & 연성] 발동 시 보호막 반감 관통 고치명타 일격', 116, '🥋', 'https://s4.anilist.co/file/anilistcdn/character/large/b67-ggB3aC6DzQqB.png', 13),
  ('fma_hawkeye', 'fma', '리자 호크아이', '매의 눈 백발백중 중위', 'R', 3, array['tactician'], 390, 118, 126, '매의 눈 사각지대 정밀 저격', 'flash_assassin', '도발을 무시하고 적 후열 핵심 딜러를 직접 노려 [매의 눈 사각지대 정밀 저격] 고치명타 암살 일격', 116, '🔫', 'https://s4.anilist.co/file/anilistcdn/character/large/b70-k4bCgDspyOdI.png', 14),
  ('fma_envy', 'fma', '엔비', '질투의 호문쿨루스 거대 괴수 변신', 'R', 3, array['vanguard','tactician'], 455, 112, 114, '변신 교란 · 거대 질투 괴수 압살', 'titan_rampage', '최대 체력 +18% & 개막 보호막 획득 + 피격될 때마다 적에게 즉시 반격 피해', 116, '🦎', 'https://s4.anilist.co/file/anilistcdn/character/large/b651-S4mzVOTMzej6.png', 15),
  ('fma_lust', 'fma', '러스트', '색욕의 호문쿨루스 최강의 창', 'R', 3, array['swordsman','tactician'], 395, 118, 124, '최강의 창 오손가락 관통', 'decay_erosion', '[최강의 창 오손가락 관통] 발동 시 대상의 모든 보호막과 무효화 배리어를 즉시 파괴하고 2턴간 [취약] 부여', 116, '💅', 'https://s4.anilist.co/file/anilistcdn/character/large/b650-viEy6bOIcGiU.png', 16),
  ('fma_kimblee', 'fma', '졸프 J. 킴블리', '홍련의 연금술사 폭발 교향곡', 'R', 3, array['caster'], 385, 120, 116, '해와 달의 연성진 연쇄 폭파', 'meteor_aoe', '필살기 [해와 달의 연성진 연쇄 폭파]로 조준 대상과 양옆 인접 적(최대 3인)에게 고화력 광역 연쇄 폭격', 116, '💥', 'https://s4.anilist.co/file/anilistcdn/character/large/b6590-HIiNVX4XVFom.jpg', 17),
  ('fma_lanfan', 'fma', '란팡', '황실 호위 오토메일 쿠나이', 'N', 2, array['swordsman','tactician'], 330, 96, 128, '결사의 그림자 분신 암습', 'flash_assassin', '도발을 무시하고 적 후열 핵심 딜러를 직접 노려 [결사의 그림자 분신 암습] 고치명타 암살 일격', 108, '🗡️', 'https://s4.anilist.co/file/anilistcdn/character/large/b3292-aK72k3syf1qP.png', 18),
  ('fma_may', 'fma', '메이 창', '싱국 연단술 원격 치유', 'N', 2, array['support','caster'], 335, 86, 114, '오망성 연단술 원격 정화', 'healing_blossom', '[오망성 연단술 원격 정화] 발동 시 아군 전원의 체력을 대폭 회복하고 모든 약화(취약·봉인) 효과를 정화', 108, '🐼', 'https://s4.anilist.co/file/anilistcdn/character/large/15532.jpg', 19),
  ('fma_hughes', 'fma', '매스 휴즈', '정보부 중령 비수 투척', 'N', 2, array['tactician','support'], 330, 90, 114, '기밀 간파 투검 & 동료 각성', 'undying_rider', '전열 배치 시 개막 아군 전체 보호막 + 전사 시 남은 동료 전원 공격력 +22% 및 EP +20 유산 계승', 108, '👓', 'https://s4.anilist.co/file/anilistcdn/character/large/b69-MRetSG8Qevvu.png', 20),
  ('fma_gluttony', 'fma', '글러트니', '폭식의 호문쿨루스 의사 진리의 문', 'N', 2, array['vanguard','caster'], 385, 92, 90, '공간 통째로 삼키기', 'decay_erosion', '[공간 통째로 삼키기] 발동 시 대상의 모든 보호막과 무효화 배리어를 즉시 파괴하고 2턴간 [취약] 부여', 108, '👄', 'https://s4.anilist.co/file/anilistcdn/character/large/5411.jpg', 21),
  ('fma_miles', 'fma', '마일즈', '이슈발 혼혈 브릭스 부관', 'N', 2, array['tactician','vanguard'], 355, 90, 108, '설원 요새 방어 지휘', 'iron_fortress', '개막 최대 체력 32% 철벽 보호막 보유 + [설원 요새 방어 지휘] 발동 시 도발 수호 및 아군 전체 보호막·공격력 강화', 108, '🏔️', 'https://s4.anilist.co/file/anilistcdn/character/large/15540.jpg', 22),
  ('fma_winry', 'fma', '윈리 록벨', '러시밸리 천재 오토메일 기사', 'N', 1, array['support'], 275, 64, 102, '긴급 오토메일 오버홀 정비', 'healing_blossom', '[긴급 오토메일 오버홀 정비] 발동 시 아군 전원의 체력을 대폭 회복하고 모든 약화(취약·봉인) 효과를 정화', 100, '🔧', 'https://s4.anilist.co/file/anilistcdn/character/large/63-xloedtYxiJ2E.jpg', 23),
  ('fma_havoc', 'fma', '장 하복', '머스탱팀 화력 엄호 사수', 'N', 1, array['tactician','support'], 270, 74, 102, '중화기 제압 엄호 사격', 'resonance_strike', '[중화기 제압 엄호 사격]로 대상과 인접 적(최대 3인)을 동시에 공명 타격하는 균형형 전술 스킬', 100, '🚬', 'https://s4.anilist.co/file/anilistcdn/character/large/n4685-9uloq4hxlcTw.png', 24),
  ('fma_hayate', 'fma', '블랙 하야테', '군견 충견 사기 진작', 'N', 1, array['support','brawler'], 255, 70, 116, '민첩한 발목 물기 & 사기 충전', 'shadow_summon', '개막 아군 전체 보호막 & 치명타율 +8% 지원 + [민첩한 발목 물기 & 사기 충전] 발동 시 전원 결계 및 공격력 상승', 100, '🐕', 'https://s4.anilist.co/file/anilistcdn/character/large/b7203-FcriYVNERLe3.png', 25),
  ('fr_serie', 'frieren', '제리에', '신화 시대의 살아있는 마도서', 'UR', 6, array['caster','tactician'], 655, 190, 136, '신화 시대 모든 마법의 정점 · 반사 결계', 'infinity_barrier', '개막 절대 배리어(직격 2회 무효) + 필살기 발동 시 [신화 시대 모든 마법의 정점 · 반사 결계] 방어 무시 전체 폭격 및 배리어 재충전', 162, '👑', 'https://s4.anilist.co/file/anilistcdn/character/large/b219734-aS4UMAb16DGd.jpg', 1),
  ('fr_frieren', 'frieren', '프리렌', '천년을 산 장송의 마법사', 'UR', 6, array['caster'], 640, 188, 134, '마법의 정점 · 파멸의 번개와 졸트라크', 'meteor_aoe', '필살기 [마법의 정점 · 파멸의 번개와 졸트라크]로 조준 대상과 양옆 인접 적(최대 3인)에게 고화력 광역 연쇄 폭격', 162, '🪄', 'https://s4.anilist.co/file/anilistcdn/character/large/b176754-PCnpqIOkjhFk.png', 2),
  ('fr_himmel', 'frieren', '힘멜', '마왕을 토벌한 진짜 용사', 'SSR', 5, array['swordsman','support'], 560, 158, 138, '용사의 섬광검 · 동료의 마음을 잇는 용기', 'plus_ultra_smash', '아군이 위기(체력 52% 이하)에 빠지면 긴급 보호막 지원 & 자신의 EP +35 충전 후 [용사의 섬광검 · 동료의 마음을 잇는 용기] 강타', 142, '🗡️', 'https://s4.anilist.co/file/anilistcdn/character/large/b184311-wQFySqYXEqf1.png', 3),
  ('fr_flamme', 'frieren', '플람메', '인류 마법의 시조 대마법사', 'SSR', 5, array['caster','support'], 545, 156, 128, '신화급 대결계 해체 · 업화의 주포', 'decay_erosion', '[신화급 대결계 해체 · 업화의 주포] 발동 시 대상의 모든 보호막과 무효화 배리어를 즉시 파괴하고 2턴간 [취약] 부여', 142, '🌺', 'https://s4.anilist.co/file/anilistcdn/character/large/b219733-FgXseEhMdDE9.png', 4),
  ('fr_macht', 'frieren', '마흐트', '칠붕현 최강 황금향의 디아고르제', 'SSR', 5, array['caster','swordsman'], 575, 158, 126, '만물을 황금으로 바꾸는 마법 디아고르제', 'conqueror_haki', '개막 패기로 적 전체 공격력을 위압 감소시키고, [만물을 황금으로 바꾸는 마법 디아고르제]로 적 전체 폭격(저체력 적 처형 보너스)', 142, '🪙', 'https://s4.anilist.co/file/anilistcdn/character/large/b300778-kvoUHowLjexj.png', 5),
  ('fr_fern', 'frieren', '페른', '1급 마법사 초고속 일반 공격 마법', 'SR', 4, array['caster','tactician'], 450, 142, 138, '초고속 고밀도 졸트라크 탄막', 'giant_slayer', '고체력 적에게 추가 피해를 입히며 [초고속 고밀도 졸트라크 탄막] 발동 시 보호막 반감 관통 고치명타 일격', 128, '🦋', 'https://s4.anilist.co/file/anilistcdn/character/large/b183965-uGFohBjlFoTp.png', 6),
  ('fr_stark', 'frieren', '슈타르크', '아이젠의 제자 전사 섬천격', 'SR', 4, array['vanguard','brawler'], 525, 136, 114, '협곡을 가르는 섬천격(閃天撃)', 'berserker_rage', '잃은 체력에 비례해 공격력이 최대 +95% 상승하며, 치명상 시 1회 체력 1 생존 + 즉시 100 EP 각성', 128, '🪓', 'https://s4.anilist.co/file/anilistcdn/character/large/b184313-CQl6GSt4RSny.jpg', 7),
  ('fr_eisen', 'frieren', '아이젠', '용사 파티 불굴의 드워프 전사', 'SR', 4, array['vanguard'], 540, 130, 106, '용의 발톱도 튕겨내는 금강 방어', 'iron_fortress', '개막 최대 체력 32% 철벽 보호막 보유 + [용의 발톱도 튕겨내는 금강 방어] 발동 시 도발 수호 및 아군 전체 보호막·공격력 강화', 128, '🛡️', 'https://s4.anilist.co/file/anilistcdn/character/large/b184312-kxd5H6iOHIq4.png', 8),
  ('fr_solitar', 'frieren', '솔리테어', '무명의 대마족 고밀도 마력 검우', 'SR', 4, array['caster','tactician'], 465, 140, 128, '순수 마력 압축 방패 파괴참', 'decay_erosion', '[순수 마력 압축 방패 파괴참] 발동 시 대상의 모든 보호막과 무효화 배리어를 즉시 파괴하고 2턴간 [취약] 부여', 128, '💠', 'https://s4.anilist.co/file/anilistcdn/character/large/b321976-G5ClUxZpATHC.png', 9),
  ('fr_hero_south', 'frieren', '남부의 용사', '인류 최강 미래 예지의 쌍검 용사', 'SR', 4, array['swordsman','tactician'], 485, 142, 132, '칠붕현 3인 단독 격파 예지 쌍검', 'undying_rider', '전열 배치 시 개막 아군 전체 보호막 + 전사 시 남은 동료 전원 공격력 +22% 및 EP +20 유산 계승', 128, '⚔️', 'https://s4.anilist.co/file/anilistcdn/character/large/b331267-hLeSvYXwuTDt.png', 10),
  ('fr_heiter', 'frieren', '하이터', '용사 파티 여신의 축복 승려', 'R', 3, array['support'], 430, 98, 110, '삼창의 축복 · 여신의 완전 치유', 'healing_blossom', '[삼창의 축복 · 여신의 완전 치유] 발동 시 아군 전원의 체력을 대폭 회복하고 모든 약화(취약·봉인) 효과를 정화', 116, '✝️', 'https://s4.anilist.co/file/anilistcdn/character/large/b184310-tiXvrq4FINXP.jpg', 11),
  ('fr_ubel', 'frieren', '위벨', '공감 복제 · 무엇이든 베는 레암졸그', 'R', 3, array['swordsman','caster'], 390, 120, 128, '스르가르트 구속 · 방어 무시 레암졸그', 'flash_assassin', '도발을 무시하고 적 후열 핵심 딜러를 직접 노려 [스르가르트 구속 · 방어 무시 레암졸그] 고치명타 암살 일격', 116, '✂️', 'https://s4.anilist.co/file/anilistcdn/character/large/b246057-ixvDfpng6I1S.png', 12),
  ('fr_denken', 'frieren', '덴켄', '제국 황실 노회한 1급 마법사', 'R', 3, array['caster','brawler'], 415, 116, 114, '화염 폭풍 카타스트라비아 & 주먹 다툼', 'meteor_aoe', '필살기 [화염 폭풍 카타스트라비아 & 주먹 다툼]로 조준 대상과 양옆 인접 적(최대 3인)에게 고화력 광역 연쇄 폭격', 116, '🔥', 'https://s4.anilist.co/file/anilistcdn/character/large/b246058-FOtuSIUBQ4WJ.png', 13),
  ('fr_sense', 'frieren', '젠제', '평화주의 1급 마법사 머리카락 병기', 'R', 3, array['vanguard','caster'], 440, 112, 116, '난공불락 마력 모발 공방진', 'titan_rampage', '최대 체력 +18% & 개막 보호막 획득 + 피격될 때마다 적에게 즉시 반격 피해', 116, '🧶', 'https://s4.anilist.co/file/anilistcdn/character/large/b321720-LRfYAvhD5I7l.png', 14),
  ('fr_aura', 'frieren', '아우라', '단두대의 아우라 복종의 천칭', 'R', 3, array['tactician','caster'], 395, 114, 118, '복종의 천칭 아우젤루제 제압', 'quirk_erase', '필살기 [복종의 천칭 아우젤루제 제압] 발동 시 대상의 전술기·필살기를 2턴간 봉인하고 EP -35 감쇄 및 취약 부여', 116, '⚖️', 'https://s4.anilist.co/file/anilistcdn/character/large/b219110-LEB5T4oG0gel.png', 15),
  ('fr_qual', 'frieren', '크발', '부패의 현자 사람을 죽이는 마법 창시자', 'R', 3, array['caster'], 405, 122, 112, '원조 살인마법 졸트라크 관통포', 'giant_slayer', '고체력 적에게 추가 피해를 입히며 [원조 살인마법 졸트라크 관통포] 발동 시 보호막 반감 관통 고치명타 일격', 116, '💀', 'https://s4.anilist.co/file/anilistcdn/character/large/b315278-PKRDf4IJJ1GK.png', 16),
  ('fr_wirbel', 'frieren', '비어벨', '북부 마법대 대장 구속 마법', 'R', 3, array['tactician','caster'], 405, 114, 122, '시야에 둔 적 구속 사격 솔가닐', 'quirk_erase', '필살기 [시야에 둔 적 구속 사격 솔가닐] 발동 시 대상의 전술기·필살기를 2턴간 봉인하고 EP -35 감쇄 및 취약 부여', 116, '🎯', 'https://s4.anilist.co/file/anilistcdn/character/large/b321716-ORxrJOHaI4H4.png', 17),
  ('fr_sein', 'frieren', '자인', '천재 파계 승려 저주 해독', 'N', 2, array['support'], 345, 84, 110, '여신의 성전 즉각 해독 치유', 'healing_blossom', '[여신의 성전 즉각 해독 치유] 발동 시 아군 전원의 체력을 대폭 회복하고 모든 약화(취약·봉인) 효과를 정화', 108, '🍺', 'https://s4.anilist.co/file/anilistcdn/character/large/b205177-hLV4nVQjoBIC.png', 18),
  ('fr_land', 'frieren', '란트', '고향에서 차 마시는 환영 분신술사', 'N', 2, array['tactician','caster'], 330, 92, 116, '완벽한 원격 분신 기습', 'shadow_summon', '개막 아군 전체 보호막 & 치명타율 +8% 지원 + [완벽한 원격 분신 기습] 발동 시 전원 결계 및 공격력 상승', 108, '☕', 'https://s4.anilist.co/file/anilistcdn/character/large/b321719-GUHhBOb81K9H.png', 19),
  ('fr_methode', 'frieren', '메토데', '대마족 만능 구속·치유 1급 마법사', 'N', 2, array['support','tactician'], 345, 88, 112, '정신 구속 마법 & 여신 치유', 'quirk_erase', '필살기 [정신 구속 마법 & 여신 치유] 발동 시 대상의 전술기·필살기를 2턴간 봉인하고 EP -35 감쇄 및 취약 부여', 108, '📘', 'https://s4.anilist.co/file/anilistcdn/character/large/b246054-TKwFFWVGISUd.png', 20),
  ('fr_kraft', 'frieren', '크라프트', '고대 엘프 무투 승려', 'N', 2, array['brawler','vanguard'], 380, 92, 108, '천년 단련의 정권 수호', 'iron_fortress', '개막 최대 체력 32% 철벽 보호막 보유 + [천년 단련의 정권 수호] 발동 시 도발 수호 및 아군 전체 보호막·공격력 강화', 108, '🙏', 'https://s4.anilist.co/file/anilistcdn/character/large/b219732-GKmSY9oTm6cR.jpg', 21),
  ('fr_lugner', 'frieren', '뤼그너', '아우라 직속 혈액 조종 마족', 'N', 2, array['caster'], 335, 96, 114, '피를 다루는 마법 바르테리에', 'resonance_strike', '[피를 다루는 마법 바르테리에]로 대상과 인접 적(최대 3인)을 동시에 공명 타격하는 균형형 전술 스킬', 108, '🩸', 'https://s4.anilist.co/file/anilistcdn/character/large/b316985-YkCeSIfDF7U1.png', 22),
  ('fr_laufen', 'frieren', '라우펜', '고속 이동 마법 질스트리아', 'N', 1, array['swordsman','tactician'], 260, 78, 122, '초고속 이동 질스트리아 연타', 'flash_assassin', '도발을 무시하고 적 후열 핵심 딜러를 직접 노려 [초고속 이동 질스트리아 연타] 고치명타 암살 일격', 100, '💨', 'https://s4.anilist.co/file/anilistcdn/character/large/b246056-erQexxLtGHVU.png', 23),
  ('fr_kanne', 'frieren', '칸네', '물을 다루는 마법 리임슈트로아', 'N', 1, array['caster','support'], 270, 74, 104, '급류 수압 강타', 'resonance_strike', '[급류 수압 강타]로 대상과 인접 적(최대 3인)을 동시에 공명 타격하는 균형형 전술 스킬', 100, '💧', 'https://s4.anilist.co/file/anilistcdn/character/large/b293728-0ylNRoIOORcD.png', 24),
  ('fr_lawine', 'frieren', '라비네', '얼음을 빚는 빙결 마법', 'N', 1, array['caster','support'], 270, 74, 104, '빙결 화살 네프티어 엄호', 'shadow_summon', '개막 아군 전체 보호막 & 치명타율 +8% 지원 + [빙결 화살 네프티어 엄호] 발동 시 전원 결계 및 공격력 상승', 100, '🧊', 'https://s4.anilist.co/file/anilistcdn/character/large/b293727-Jaf2eiNfINWx.png', 25),
  ('sl_jinwoo', 'sololeveling', '성진우', '완전체 그림자 군주 · 일어나라', 'UR', 6, array['swordsman','caster'], 670, 192, 144, '죽음의 권능 · 그림자 대군단 총진격', 'super_awakening', '필살기 [죽음의 권능 · 그림자 대군단 총진격] 발동 시 자가 치유(20%) + 공격력 영구 각성(+20%) 후 강력한 결정타', 162, '🌑', 'https://s4.anilist.co/file/anilistcdn/character/large/b129928-BCEjVaP0AQSw.png', 1),
  ('sl_antares', 'sololeveling', '안타레스', '파멸의 용제 광룡의 군주', 'UR', 6, array['caster','vanguard'], 710, 190, 132, '존재를 소멸시키는 파멸의 브레스', 'malevolent_cleave', '필살기 [존재를 소멸시키는 파멸의 브레스] 발동 시 적 진영 전체를 베어 가르고 최대 체력 비례 출혈 추가 피해', 162, '🐉', 'https://s4.anilist.co/file/anilistcdn/character/large/b253680-bwoS2mJpmKGN.png', 2),
  ('sl_ashborn', 'sololeveling', '아스본', '가장 찬란했던 조각 초대 그림자 군주', 'SSR', 5, array['swordsman','caster'], 585, 160, 130, '심연의 지배자 · 영원한 안식', 'conqueror_haki', '개막 패기로 적 전체 공격력을 위압 감소시키고, [심연의 지배자 · 영원한 안식]로 적 전체 폭격(저체력 적 처형 보너스)', 142, '👑', 'https://s4.anilist.co/file/anilistcdn/character/large/b198257-qi06d0qgcX1Y.png', 3),
  ('sl_bellion', 'sololeveling', '벨리온', '그림자 군단 총군단장 대원수', 'SSR', 5, array['swordsman','vanguard'], 575, 158, 132, '군단장의 지네검 공간 폭격', 'giant_slayer', '고체력 적에게 추가 피해를 입히며 [군단장의 지네검 공간 폭격] 발동 시 보호막 반감 관통 고치명타 일격', 142, '⚔️', 'https://s4.anilist.co/file/anilistcdn/character/large/b249400-qE9nSrstYOHp.jpg', 4),
  ('sl_thomas', 'sololeveling', '토마스 안드레', '국가권력급 헌터 골리앗 강화', 'SSR', 5, array['vanguard','brawler'], 625, 154, 114, '캡처 블랙홀 · 데몰리션 스매시', 'titan_rampage', '최대 체력 +18% & 개막 보호막 획득 + 피격될 때마다 적에게 즉시 반격 피해', 142, '🦁', 'https://s4.anilist.co/file/anilistcdn/character/large/b184540-JNscGAnjHExA.png', 5),
  ('sl_beru', 'sololeveling', '베르', '그림자 개미왕 초고속 암살·치유', 'SR', 4, array['brawler','swordsman'], 475, 142, 142, '왕을 위한 충성 포식 연참', 'flash_assassin', '도발을 무시하고 적 후열 핵심 딜러를 직접 노려 [왕을 위한 충성 포식 연참] 고치명타 암살 일격', 128, '🐜', 'https://s4.anilist.co/file/anilistcdn/character/large/b159849-p0Szb7KzD2DD.png', 6),
  ('sl_igris', 'sololeveling', '이그리트', '핏빛 기사단장 원수급 검객', 'SR', 4, array['swordsman'], 475, 138, 132, '지배자의 손길 · 적기사 대검 일섬', 'giant_slayer', '고체력 적에게 추가 피해를 입히며 [지배자의 손길 · 적기사 대검 일섬] 발동 시 보호막 반감 관통 고치명타 일격', 128, '🗡️', 'https://s4.anilist.co/file/anilistcdn/character/large/b145722-qSJ71S6vpeeM.png', 7),
  ('sl_chahaein', 'sololeveling', '차해인', 'S급 헌터 무희 빛의 검', 'SR', 4, array['swordsman'], 455, 140, 136, '빛의 검무 · 천공의 일격', 'eight_gates_burst', '[빛의 검무 · 천공의 일격] 발동 시 한계를 돌파해 공격력 +20% 각성 및 폭발적인 고치명타 연타', 128, '✨', 'https://s4.anilist.co/file/anilistcdn/character/large/b138789-AhE8m0LWjE7E.png', 8),
  ('sl_ilhwan', 'sololeveling', '성일환', '광휘의 파편 대행자 은신 단검', 'SR', 4, array['tactician','swordsman'], 470, 140, 136, '지배자의 권능 투기 은신 참격', 'copy_counter', '기본 회피율 +18% 및 피격 시 45% 확률로 적의 공격을 흘려내며 날카로운 카운터 반격', 128, '⚡', 'https://s4.anilist.co/file/anilistcdn/character/large/b138790-i3DFMscWID9D.jpg', 9),
  ('sl_liu', 'sololeveling', '류즈캉', '아시아 최강 7성 국가권력급 쌍검', 'SR', 4, array['swordsman'], 480, 140, 130, '대륙을 가르는 쌍검 기공파', 'meteor_aoe', '필살기 [대륙을 가르는 쌍검 기공파]로 조준 대상과 양옆 인접 적(최대 3인)에게 고화력 광역 연쇄 폭격', 128, '🔥', 'https://s4.anilist.co/file/anilistcdn/character/large/b184553-8dz0Dw1bvQ8G.png', 10),
  ('sl_gogunhee', 'sololeveling', '고건희', '한국 헌터협회장 가장 눈부신 조각', 'R', 3, array['brawler','vanguard'], 445, 118, 114, '광휘의 투기 한계 개방 강타', 'undying_rider', '전열 배치 시 개막 아군 전체 보호막 + 전사 시 남은 동료 전원 공격력 +22% 및 EP +20 유산 계승', 116, '🌟', 'https://s4.anilist.co/file/anilistcdn/character/large/b138792-TXFrDA1wpbmo.png', 11),
  ('sl_tusk', 'sololeveling', '어금니', '그림자 대주술사 중력·화염의 노래', 'R', 3, array['caster'], 400, 120, 112, '광룡의 찬가 거대 화염구 폭격', 'meteor_aoe', '필살기 [광룡의 찬가 거대 화염구 폭격]로 조준 대상과 양옆 인접 적(최대 3인)에게 고화력 광역 연쇄 폭격', 116, '🔮', 'https://s4.anilist.co/file/anilistcdn/character/large/b184957-b9X1TeiuteqR.png', 12),
  ('sl_baek', 'sololeveling', '백윤호', '백호 길드 마스터 야수화', 'R', 3, array['brawler'], 425, 116, 124, '백호 마수화 연쇄 발톱', 'berserker_rage', '잃은 체력에 비례해 공격력이 최대 +95% 상승하며, 치명상 시 1회 체력 1 생존 + 즉시 100 EP 각성', 116, '🐯', 'https://s4.anilist.co/file/anilistcdn/character/large/b136077-IIMqRmMK5Fgs.png', 13),
  ('sl_choi', 'sololeveling', '최종인', '헌터스 마스터 최종병기 화염 마법', 'R', 3, array['caster'], 390, 118, 116, '화염의 창 · 화룡 연옥진', 'meteor_aoe', '필살기 [화염의 창 · 화룡 연옥진]로 조준 대상과 양옆 인접 적(최대 3인)에게 고화력 광역 연쇄 폭격', 116, '🔥', 'https://s4.anilist.co/file/anilistcdn/character/large/b138794-dZNdO0pvZ659.png', 14),
  ('sl_min', 'sololeveling', '민병구', '전설의 S급 위장·광역 힐러', 'R', 3, array['support'], 415, 96, 116, 'S급 성광 재생 & 전투력 증폭 버프', 'healing_blossom', '[S급 성광 재생 & 전투력 증폭 버프] 발동 시 아군 전원의 체력을 대폭 회복하고 모든 약화(취약·봉인) 효과를 정화', 116, '💚', 'https://s4.anilist.co/file/anilistcdn/character/large/b148789-HmGZf4RUzEFw.png', 15),
  ('sl_statue', 'sololeveling', '카르테논 신상', '이중 던전의 절대 재앙 열선', 'R', 3, array['caster','vanguard'], 485, 116, 94, '신을 경배하라 안광 소멸포', 'conqueror_haki', '개막 패기로 적 전체 공격력을 위압 감소시키고, [신을 경배하라 안광 소멸포]로 적 전체 폭격(저체력 적 처형 보너스)', 116, '🗿', 'https://s4.anilist.co/file/anilistcdn/character/large/b210102-R479fvXo78Zn.png', 16),
  ('sl_baruka', 'sololeveling', '바루카', '레드 게이트 아이스 엘프 수장', 'R', 3, array['swordsman','tactician'], 395, 116, 130, '설원 스텔스 쌍단검 난무', 'flash_assassin', '도발을 무시하고 적 후열 핵심 딜러를 직접 노려 [설원 스텔스 쌍단검 난무] 고치명타 암살 일격', 116, '❄️', 'https://s4.anilist.co/file/anilistcdn/character/large/b184954-ITUjIeGETUf8.png', 17),
  ('sl_iron', 'sololeveling', '아이언', '그림자 중갑 기사 광역 도발', 'N', 2, array['vanguard'], 390, 88, 96, '전장의 함성 광역 도발 방패', 'iron_fortress', '개막 최대 체력 32% 철벽 보호막 보유 + [전장의 함성 광역 도발 방패] 발동 시 도발 수호 및 아군 전체 보호막·공격력 강화', 108, '🛡️', 'https://s4.anilist.co/file/anilistcdn/character/large/b184956-uy2dOVHacMsf.png', 18),
  ('sl_kaisel', 'sololeveling', '카이셀', '그림자 와이번 공중 강습', 'N', 2, array['swordsman','tactician'], 335, 96, 128, '창공 급강하 날개 강타', 'flash_assassin', '도발을 무시하고 적 후열 핵심 딜러를 직접 노려 [창공 급강하 날개 강타] 고치명타 암살 일격', 108, '🦇', 'https://s4.anilist.co/file/anilistcdn/character/large/b184546-7auQqtPuhlUO.png', 19),
  ('sl_tank', 'sololeveling', '탱크', '그림자 아이스 베어 우두머리', 'N', 2, array['vanguard','brawler'], 385, 92, 98, '설원 거대 곰 돌진 압살', 'titan_rampage', '최대 체력 +18% & 개막 보호막 획득 + 피격될 때마다 적에게 즉시 반격 피해', 108, '🐻‍❄️', 'https://s4.anilist.co/file/anilistcdn/character/large/b184545-zoRmBPp8l7Mi.png', 20),
  ('sl_woo', 'sololeveling', '우진철', '감시과장 A급 정예 무투가', 'N', 2, array['brawler','vanguard'], 355, 92, 110, '감시과 중갑 건틀릿 제압', 'iron_fortress', '개막 최대 체력 32% 철벽 보호막 보유 + [감시과 중갑 건틀릿 제압] 발동 시 도발 수호 및 아군 전체 보호막·공격력 강화', 108, '🕶️', 'https://s4.anilist.co/file/anilistcdn/character/large/b136819-okbPuuFAefYX.png', 21),
  ('sl_esil', 'sololeveling', '에실 라디르', '마계 라디르 가문 창술 귀족', 'N', 2, array['swordsman','support'], 335, 92, 116, '마창 투척 연계 지원', 'resonance_strike', '[마창 투척 연계 지원]로 대상과 인접 적(최대 3인)을 동시에 공명 타격하는 균형형 전술 스킬', 108, '🌙', 'https://s4.anilist.co/file/anilistcdn/character/large/b164675-ZrAxmOOwGSa6.png', 22),
  ('sl_jinho', 'sololeveling', '유진호', '아진 길드 부마스터 명품 중갑', 'N', 1, array['vanguard','support'], 290, 66, 96, '최고급 아티팩트 방패 엄호', 'iron_fortress', '개막 최대 체력 32% 철벽 보호막 보유 + [최고급 아티팩트 방패 엄호] 발동 시 도발 수호 및 아군 전체 보호막·공격력 강화', 100, '🛡️', 'https://s4.anilist.co/file/anilistcdn/character/large/b136076-D7eiE3pA9U8g.jpg', 23),
  ('sl_juhee', 'sololeveling', '이주희', '초창기 파티 치유계 마법사', 'N', 1, array['support'], 270, 64, 102, '따뜻한 치유의 빛', 'healing_blossom', '[따뜻한 치유의 빛] 발동 시 아군 전원의 체력을 대폭 회복하고 모든 약화(취약·봉인) 효과를 정화', 100, '✨', 'https://s4.anilist.co/file/anilistcdn/character/large/b136074-pLyumEnxjL7P.png', 24),
  ('sl_song', 'sololeveling', '송치율', '검도 달인 화염 마법 검사', 'N', 1, array['swordsman','caster'], 270, 76, 104, '외팔의 노련한 화염 검기', 'undying_rider', '전열 배치 시 개막 아군 전체 보호막 + 전사 시 남은 동료 전원 공격력 +22% 및 EP +20 유산 계승', 100, '🔥', 'https://s4.anilist.co/file/anilistcdn/character/large/b136073-0hZNgsWB9ZLH.png', 25)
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
      image_path = case
        when public.deck_cards.image_path is not null
         and public.deck_cards.image_path <> ''
         and public.deck_cards.image_path not like 'http%'
        then public.deck_cards.image_path
        else excluded.image_path
      end,
      sort_order = excluded.sort_order,
      updated_at = now();

-- 4. Update Duplicate Shard Rewards & Pack RNG / Crafting Costs for 5-Tier Rarity Pyramid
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
      when 'UR' then 500
      when 'SSR' then 200
      when 'SR' then 75
      when 'R' then 28
      else 12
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

-- Pack Odds: UR 0.8%, SSR 2.5%, SR 10.0%, R 30.0%, N 56.7% (Foil 5%).
-- 3rd slot in a 3-card pack upgrades only N->R while keeping UR/SSR/SR scarce!
-- Starter bundle: 10 cards (1 guaranteed SR + 5 low-cost 1~2 cost N cards + 4 standard draws; no free SSR/UR!).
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
    v_draw_count := 10;
    v_pack_increment := 3;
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
    else
      v_roll := random();
      if p_source <> 'starter' and (v_i % 3) = 0 then
        -- 3rd card in regular packs guarantees at least R without inflating UR/SSR/SR rates!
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
    'totalPacksOpened', v_stats.total_packs_opened
  );
end;
$$;

revoke all on function public.claim_and_open_pack(text) from public, anon, authenticated;
grant execute on function public.claim_and_open_pack(text) to authenticated;

-- Update crafting shard cost for 5 tiers (UR 2200, SSR 900, SR 360, R 140, N 60)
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
    when 'UR' then 2200
    when 'SSR' then 900
    when 'SR' then 360
    when 'R' then 140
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
