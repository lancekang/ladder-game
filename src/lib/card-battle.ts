/**
 * Interactive 5v5 Turn-Based Command Battle Engine (Honkai: Star Rail / JRPG style).
 *
 * - Players actively choose between Basic Attack (+1 SP), Tactical Skill (-1 SP),
 *   and Ultimate Finisher (100 EP) and pick their target on every allied turn
 *   (or toggle AUTO mode at any time).
 * - Zero copyrighted series or character names live in this bundle: all combat
 *   mechanics operate on generic `skillKey`, `seriesId`, and `CardClass` identifiers,
 *   while display strings come from authenticated @dfluid.kr database rows.
 */

export type CardRarity = "UR" | "SSR" | "SR" | "R" | "N";
export type CardClass = "swordsman" | "brawler" | "caster" | "vanguard" | "tactician" | "support";

export interface DeckSeries {
  id: string;
  name: string;
  emblem: string;
  synergyKey?: string;
  synergyName: string;
  synergyDesc: string;
  accentHue: number;
  sortOrder: number;
}

export type AccessoryEffectKey =
  | "team_hp_pct"
  | "team_atk_pct"
  | "team_spd_pct"
  | "team_crit_pct"
  | "team_shield_pct"
  | "start_ep_flat"
  | "team_lifesteal_pct"
  | "ult_power_pct"
  | "front_dmg_red_pct"
  | "back_atk_pct"
  | "team_dodge_pct"
  | "crit_dmg_pct";

export interface DeckAccessory {
  id: string;
  name: string;
  title: string;
  rarity: Exclude<CardRarity, "UR">;
  emblem: string;
  effectKey: AccessoryEffectKey;
  effectValue: number;
  effectDesc: string;
  accentHue: number;
  sortOrder: number;
}

export interface OwnedAccessoryProgress {
  accessoryId: string;
  quantity: number;
  stars: number;
}

export interface EquippedAccessoryEntry {
  accessory: DeckAccessory;
  stars: number;
}

export function accessoryStatMultiplier(stars: number): number {
  const clamped = Math.max(1, Math.min(5, Math.round(stars || 1)));
  return 1 + (clamped - 1) * 0.15;
}

export function formatAccessoryBonus(acc: DeckAccessory, stars: number): string {
  const mult = accessoryStatMultiplier(stars);
  const val = acc.effectValue * mult;
  if (acc.effectKey === "start_ep_flat") {
    return `개막 EP +${Math.round(val)}`;
  }
  const pct = Math.round(val * 100);
  const labels: Record<Exclude<AccessoryEffectKey, "start_ep_flat">, string> = {
    team_hp_pct: `팀 체력 +${pct}%`,
    team_atk_pct: `팀 공격력 +${pct}%`,
    team_spd_pct: `팀 속도 +${pct}%`,
    team_crit_pct: `팀 치명타 +${pct}%`,
    team_shield_pct: `개막 보호막 ${pct}%`,
    team_lifesteal_pct: `팀 흡혈 +${pct}%`,
    ult_power_pct: `필살기 위력 +${pct}%`,
    front_dmg_red_pct: `전열 피해감소 -${pct}%`,
    back_atk_pct: `후열 공격력 +${pct}%`,
    team_dodge_pct: `팀 회피율 +${pct}%`,
    crit_dmg_pct: `치명타 피해 +${pct}%`,
  };
  return labels[acc.effectKey];
}

export interface DeckCard {
  id: string;
  seriesId: string;
  name: string;
  title: string;
  rarity: CardRarity;
  cost: number;
  classes: CardClass[];
  baseHp: number;
  baseAtk: number;
  baseSpd: number;
  skillName: string;
  skillKey: string;
  skillDesc: string;
  skillParam: number;
  emblem: string;
  imagePath: string | null;
  sortOrder: number;
}

export interface OwnedCardProgress {
  cardId: string;
  quantity: number;
  stars: number;
  hasFoil: boolean;
}

export interface DeckSlotEntry {
  card: DeckCard;
  stars: number;
  hasFoil: boolean;
}

export const DECK_SIZE = 5;
export const MAX_DECK_COST = 15;
export const DAILY_RANKED_LIMIT = 5;
export const MAX_TEAM_SP = 5;
export const INITIAL_TEAM_SP = 3;
export const MAX_FIGHTER_EP = 100;

export const RARITY_ORDER: Record<CardRarity, number> = {
  UR: 0,
  SSR: 1,
  SR: 2,
  R: 3,
  N: 4,
};

export const CRAFT_SHARD_COST: Record<CardRarity, number> = {
  UR: 2200,
  SSR: 900,
  SR: 360,
  R: 140,
  N: 60,
};

/** Duplicate shard gains synced with `private.grant_drawn_card` in DB migration 20261231030000. */
export const DUPLICATE_SHARD_GAIN: Record<CardRarity, number> = {
  UR: 500,
  SSR: 200,
  SR: 75,
  R: 28,
  N: 12,
};

/** Foil duplicate shard gains (round(base * 1.5)). */
export const FOIL_DUPLICATE_SHARD_GAIN: Record<CardRarity, number> = {
  UR: 750,
  SSR: 300,
  SR: 113,
  R: 42,
  N: 18,
};

export const PACK_RARITY_RATES: readonly {
  rarity: CardRarity;
  label: string;
  rateLabel: string;
  cost: string;
}[] = [
  { rarity: "UR", label: "신화", rateLabel: "0.8%", cost: "6코스트" },
  { rarity: "SSR", label: "전설", rateLabel: "2.5%", cost: "5코스트" },
  { rarity: "SR", label: "영웅", rateLabel: "10.0%", cost: "4코스트" },
  { rarity: "R", label: "희귀", rateLabel: "30.0%", cost: "3코스트" },
  { rarity: "N", label: "일반", rateLabel: "56.7%", cost: "1~2코스트" },
];

export type ClassGroup = "strike" | "arcane" | "guard";

export function getClassGroup(cls: CardClass): ClassGroup {
  if (cls === "swordsman" || cls === "brawler") return "strike";
  if (cls === "caster" || cls === "tactician") return "arcane";
  return "guard";
}

export const CLASS_TRIANGLE_SUMMARY =
  "🗡️검호·👊무투 ▶ 🔮술사·🎯전술 ▶ 🛡️수호·💚지원 (+25% 약점 피해)";

export const CLASS_META: Record<
  CardClass,
  {
    label: string;
    emoji: string;
    thresholds: readonly number[];
    summary: string;
    preferFront: boolean;
    tacticalName: string;
    tacticalDesc: string;
  }
> = {
  swordsman: {
    label: "검호",
    emoji: "🗡️",
    thresholds: [2, 4, 5],
    summary: "2/4/5인: 치명타 피해 +20%/+38%/+55% 및 연속 참격 확률",
    preferFront: true,
    tacticalName: "일섬 발도",
    tacticalDesc: "단일 적에게 150% 예리한 참격 (치명타율 +30% · 보호막 50% 관통)",
  },
  brawler: {
    label: "무투가",
    emoji: "👊",
    thresholds: [2, 4, 5],
    summary: "2/4/5인: 공격력 +10%/+20%/+32% 및 강타 시 충격 추가 피해",
    preferFront: true,
    tacticalName: "파쇄 연타",
    tacticalDesc: "대상에게 138% 강타 + 양옆 인접 적에게 60% 충격파 확산",
  },
  caster: {
    label: "술사",
    emoji: "🔮",
    thresholds: [2, 4, 5],
    summary: "2/4/5인: 스킬 위력 +14%/+26%/+40% 및 개막 마력 보호막",
    preferFront: false,
    tacticalName: "광역 술식 방출",
    tacticalDesc: "선택한 적과 양옆 인접 적(최대 3인)에게 112% 마력 폭격",
  },
  vanguard: {
    label: "수호자",
    emoji: "🛡️",
    thresholds: [2, 3, 4],
    summary: "2/3/4인: 최대 체력 +14%/+25%/+38% 및 전열 피해 경감",
    preferFront: true,
    tacticalName: "철벽 도발 진형",
    tacticalDesc: "자신에게 최대 체력 30% 보호막 + 1턴 도발(적 단일 공격 흡수) & 아군 전체 보호막 부여",
  },
  tactician: {
    label: "전술가",
    emoji: "🎯",
    thresholds: [2, 3, 4],
    summary: "2/3/4인: 속도 +10%/+18%/+28% 및 약점 방어 무시",
    preferFront: false,
    tacticalName: "약점 간파 저격",
    tacticalDesc: "도발을 무시하고 원하는 적을 정밀 타격(132%) + 2턴 [취약(받는 피해 +25%)] 부여",
  },
  support: {
    label: "지원가",
    emoji: "💚",
    thresholds: [2, 3],
    summary: "2/3인: 매 라운드 아군 전체 체력 6%/11% 회복 및 보호막 강화",
    preferFront: false,
    tacticalName: "응급 치유 · 격려",
    tacticalDesc: "선택한 아군 체력 대폭 회복 + 디버프 정화 + 필살기 게이지(EP) +25 충전",
  },
};

export interface ActiveSynergy {
  kind: "series" | "class";
  key: string;
  label: string;
  emblem: string;
  count: number;
  tier: number;
  nextThreshold: number | null;
  description: string;
  accentHue?: number;
}

export function computeDeckSynergies(
  cards: readonly (DeckCard | null | undefined)[],
  seriesMap: ReadonlyMap<string, DeckSeries>,
): ActiveSynergy[] {
  const valid = cards.filter((c): c is DeckCard => Boolean(c));
  const seriesCounts = new Map<string, number>();
  const classCounts = new Map<CardClass, number>();

  for (const card of valid) {
    seriesCounts.set(card.seriesId, (seriesCounts.get(card.seriesId) ?? 0) + 1);
    for (const cls of card.classes) {
      classCounts.set(cls, (classCounts.get(cls) ?? 0) + 1);
    }
  }

  const out: ActiveSynergy[] = [];

  for (const [seriesId, count] of seriesCounts.entries()) {
    const s = seriesMap.get(seriesId);
    if (!s) continue;
    const thresholds = [2, 3, 5];
    const tier = count >= 5 ? 3 : count >= 3 ? 2 : count >= 2 ? 1 : 0;
    const nextThreshold = thresholds.find((t) => t > count) ?? null;
    if (tier > 0 || count >= 1) {
      out.push({
        kind: "series",
        key: seriesId,
        label: `${s.name} · ${s.synergyName}`,
        emblem: s.emblem,
        count,
        tier,
        nextThreshold,
        description: s.synergyDesc,
        accentHue: s.accentHue,
      });
    }
  }

  for (const [cls, count] of classCounts.entries()) {
    const meta = CLASS_META[cls];
    if (!meta) continue;
    let tier = 0;
    for (let i = 0; i < meta.thresholds.length; i++) {
      if (count >= meta.thresholds[i]) tier = i + 1;
    }
    const nextThreshold = meta.thresholds.find((t) => t > count) ?? null;
    if (tier > 0) {
      out.push({
        kind: "class",
        key: cls,
        label: meta.label,
        emblem: meta.emoji,
        count,
        tier,
        nextThreshold,
        description: meta.summary,
      });
    }
  }

  return out.sort((a, b) => b.tier - a.tier || b.count - a.count || (a.kind === "series" ? -1 : 1));
}

export function starStatMultiplier(stars: number): number {
  const clamped = Math.max(1, Math.min(5, Math.round(stars || 1)));
  return 1 + (clamped - 1) * 0.02;
}

export function estimateDeckPower(
  entries: readonly DeckSlotEntry[],
  seriesMap: ReadonlyMap<string, DeckSeries>,
  accessories: readonly EquippedAccessoryEntry[] = [],
): number {
  let base = 0;
  for (const e of entries) {
    const mult = starStatMultiplier(e.stars);
    base += Math.round((e.card.baseHp + e.card.baseAtk * 3 + e.card.baseSpd * 2) * mult);
  }
  const synergies = computeDeckSynergies(
    entries.map((e) => e.card),
    seriesMap,
  );
  let bonus = 0;
  for (const syn of synergies) {
    if (syn.tier > 0) bonus += syn.tier * (syn.kind === "series" ? 85 : 65);
  }
  for (const acc of accessories) {
    const tierScore = acc.accessory.rarity === "SSR" ? 180 : acc.accessory.rarity === "SR" ? 130 : acc.accessory.rarity === "R" ? 90 : 55;
    bonus += Math.round(tierScore * accessoryStatMultiplier(acc.stars));
  }
  return base + bonus;
}

/* ---------------- Smart Auto-Deck Recommender (<= 15 Cost) ---------------- */

export function recommendBestDeck(
  allCards: readonly DeckCard[],
  ownedMap: ReadonlyMap<string, OwnedCardProgress>,
  seriesMap: ReadonlyMap<string, DeckSeries>,
): DeckCard[] | null {
  const ownedCards = allCards.filter((c) => ownedMap.has(c.id));
  if (ownedCards.length < DECK_SIZE) return null;

  const scored = [...ownedCards].sort((a, b) => {
    const pa = ownedMap.get(a.id)!;
    const pb = ownedMap.get(b.id)!;
    const va = (a.baseHp + a.baseAtk * 3.2 + a.baseSpd * 2.1) * starStatMultiplier(pa.stars);
    const vb = (b.baseHp + b.baseAtk * 3.2 + b.baseSpd * 2.1) * starStatMultiplier(pb.stars);
    return vb - va;
  });

  const cheapest5 = [...ownedCards].sort((a, b) => a.cost - b.cost).slice(0, DECK_SIZE);
  const minCost = cheapest5.reduce((s, c) => s + c.cost, 0);
  if (minCost > MAX_DECK_COST) return null;

  let bestPick: DeckCard[] = cheapest5;
  let bestScore = -1;

  const anchors = scored.slice(0, Math.min(12, scored.length));
  for (let idx = 0; idx < anchors.length; idx++) {
    const pick: DeckCard[] = [anchors[idx]];
    let usedCost = anchors[idx].cost;

    while (pick.length < DECK_SIZE) {
      const slotsLeft = DECK_SIZE - pick.length;
      const remainingPool = scored.filter((c) => !pick.some((p) => p.id === c.id));
      const cheapestRest = [...remainingPool]
        .sort((a, b) => a.cost - b.cost)
        .slice(0, Math.max(0, slotsLeft - 1))
        .reduce((s, c) => s + c.cost, 0);
      const maxAllowedForThisSlot = MAX_DECK_COST - usedCost - cheapestRest;

      let candidateBest: DeckCard | null = null;
      let candidateBestValue = -1;

      for (const cand of remainingPool) {
        if (cand.cost > maxAllowedForThisSlot) continue;
        const trial = [...pick, cand];
        const trialEntries: DeckSlotEntry[] = trial.map((c) => {
          const p = ownedMap.get(c.id)!;
          return { card: c, stars: p.stars, hasFoil: p.hasFoil };
        });
        const val = estimateDeckPower(trialEntries, seriesMap);
        if (val > candidateBestValue) {
          candidateBestValue = val;
          candidateBest = cand;
        }
      }

      if (!candidateBest) break;
      pick.push(candidateBest);
      usedCost += candidateBest.cost;
    }

    if (pick.length === DECK_SIZE && usedCost <= MAX_DECK_COST) {
      const entries: DeckSlotEntry[] = pick.map((c) => {
        const p = ownedMap.get(c.id)!;
        return { card: c, stars: p.stars, hasFoil: p.hasFoil };
      });
      const totalVal = estimateDeckPower(entries, seriesMap);
      if (totalVal > bestScore) {
        bestScore = totalVal;
        bestPick = pick;
      }
    }
  }

  return [...bestPick].sort((a, b) => slotPriority(a) - slotPriority(b));
}

function slotPriority(card: DeckCard): number {
  if (card.classes.includes("vanguard")) return 0 + (6 - card.baseHp / 150);
  if (card.classes.includes("brawler")) return 10;
  if (card.classes.includes("swordsman")) return 20;
  if (card.classes.includes("tactician")) return 30;
  if (card.classes.includes("caster")) return 40;
  return 50;
}

/* ---------------- Built-in Sparring Trainers ---------------- */

export interface SparringOpponent {
  id: string;
  name: string;
  badge: string;
  description: string;
  slots: DeckSlotEntry[];
  totalCost: number;
}

export function buildSparringOpponents(allCards: readonly DeckCard[]): SparringOpponent[] {
  if (allCards.length < 15) return [];

  const byCost = (cost: number) => allCards.filter((c) => c.cost === cost);
  const pickUnique = (pools: DeckCard[][]): DeckCard[] => {
    const chosen: DeckCard[] = [];
    for (const pool of pools) {
      const found = pool.find((c) => !chosen.some((x) => x.id === c.id));
      if (found) chosen.push(found);
    }
    for (const c of allCards) {
      if (chosen.length >= 5) break;
      if (!chosen.some((x) => x.id === c.id) && chosen.reduce((s, x) => s + x.cost, 0) + c.cost <= 15) {
        chosen.push(c);
      }
    }
    return chosen.slice(0, 5).sort((a, b) => slotPriority(a) - slotPriority(b));
  };

  const c1 = byCost(1);
  const c2 = byCost(2);
  const c3 = byCost(3);
  const c4 = byCost(4);
  const c5 = byCost(5);
  const c6 = byCost(6);

  const rookieCards = pickUnique([c3, c3.slice(4), c2, c2.slice(4), c1]);
  const veteranCards = pickUnique([c4, c3.slice(3), c3.slice(7), c2.slice(3), c2.slice(6)]);
  const mythics = c6.length ? c6 : c5;
  const champCards = pickUnique([
    mythics,
    c4.length ? c4 : c3,
    c2.length > 2 ? c2.slice(2) : c2,
    c2.length > 5 ? c2.slice(5) : c1,
    c1,
  ]);

  const toOpponent = (
    id: string,
    name: string,
    badge: string,
    description: string,
    cards: DeckCard[],
    stars: number,
  ): SparringOpponent => ({
    id,
    name,
    badge,
    description,
    slots: cards.map((card) => ({ card, stars, hasFoil: stars >= 3 && card.rarity === "SSR" })),
    totalCost: cards.reduce((s, c) => s + c.cost, 0),
  });

  return [
    toOpponent("bot-rookie", "아케이드 입문 교관", "입문 스파링", "11코스트 기본 진형 · 스킬 연계 연습용", rookieCards, 1),
    toOpponent("bot-veteran", "전술 시뮬레이터 α", "숙련 스파링", "14코스트 전술 진형 · 도발·점사 카운터 훈련", veteranCards, 2),
    toOpponent("bot-champion", "올스타 그랜드마스터", "신화 스파링", "15코스트 UR 신화 에이스 포함 정예 진형", champCards, 3),
  ];
}

/* ============================================================================
 * Interactive Turn-Based Command Battle State Machine
 * ============================================================================ */

export type TeamSide = "attacker" | "defender";
export type MoveType = "basic" | "tactical" | "ultimate";
export type VfxKind = "slash" | "impact" | "blast" | "heal" | "shield";

export interface BattleFighter {
  uid: string;
  side: TeamSide;
  slot: number;
  cardId: string;
  name: string;
  title: string;
  seriesId: string;
  synergyKey: string;
  rarity: CardRarity;
  cost: number;
  classes: CardClass[];
  primaryClass: CardClass;
  emblem: string;
  imagePath: string | null;
  stars: number;
  hasFoil: boolean;
  skillName: string;
  skillKey: string;
  skillDesc: string;
  skillParam: number;
  maxHp: number;
  hp: number;
  atk: number;
  spd: number;
  ep: number; // 0..100 Ultimate Energy
  shield: number;
  barriers: number;
  tauntTurns: number;
  silencedTurns: number;
  vulnerableTurns: number;
  undyingUsed: boolean;
  awakened: boolean;
  plusUltraCharged: boolean;
  alive: boolean;
  // Combat modifiers
  turnsTaken: number;
  critChance: number;
  critMult: number;
  dodgeChance: number;
  lifesteal: number;
  dmgReduction: number;
  armorPen: boolean;
  doubleHitChance: number;
  highHpBonus: number;
  bleachTier: number;
  dbGrowth: number;
  shadowMonarchTier: number;
  ultPowerMult: number;
  totalDamageDealt: number;
}

export interface ActionImpact {
  uid: string;
  vfx: VfxKind;
  damage?: number;
  heal?: number;
  shieldGain?: number;
  crit?: boolean;
  weakness?: boolean; // Class triangle advantage (+25%)
  blocked?: boolean;
  dodged?: boolean;
  ko?: boolean;
  statusTag?: string; // e.g. "취약!", "침묵!", "불굴!", "도발!"
}

export interface CutInBanner {
  actorUid: string;
  actorName: string;
  actorTitle: string;
  skillName: string;
  skillDesc: string;
  seriesId: string;
  imagePath: string | null;
  emblem: string;
  side: TeamSide;
}

export interface BattleAnimationEvent {
  id: number;
  round: number;
  moveType: MoveType | "counter" | "opening";
  actorUid?: string;
  actorName?: string;
  actorSide?: TeamSide;
  moveLabel?: string;
  targetUids: string[];
  log: string;
  notes: string[];
  cutIn?: CutInBanner;
  impacts: ActionImpact[];
}

export interface InteractiveBattleState {
  seed: number;
  rngState: number;
  maxRounds: number;
  round: number;
  attackerLabel: string;
  defenderLabel: string;
  attackerSp: number;
  defenderSp: number;
  attackerSynergies: ActiveSynergy[];
  defenderSynergies: ActiveSynergy[];
  attackerAccessories: EquippedAccessoryEntry[];
  defenderAccessories: EquippedAccessoryEntry[];
  fighters: BattleFighter[];
  turnQueue: string[]; // Remaining fighter uids in the current round
  activeActorUid: string | null;
  eventSeq: number;
  lastEvent: BattleAnimationEvent | null;
  logs: string[];
  finished: boolean;
  attackerWon: boolean | null;
  mvpUid: string | null;
  mvpName: string | null;
  summary: string;
}

export interface MoveDescriptor {
  type: MoveType;
  name: string;
  tag: string;
  costLabel: string;
  description: string;
  usable: boolean;
  reason?: string;
  targetSide: "enemy" | "ally" | "self";
  aoeMode: "single" | "blast3" | "all";
}

function stepPrng(state: number): [number, number] {
  const next = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(next ^ (next >>> 15), 1 | next);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const val = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return [val, next];
}

/** Tactical Triangle: Strike (swordsman/brawler) > Arcane (caster/tactician) > Guard (vanguard/support) > Strike */
export function hasClassAdvantage(attackerClass: CardClass, targetClass: CardClass): boolean {
  const ga = getClassGroup(attackerClass);
  const gd = getClassGroup(targetClass);
  return (ga === "strike" && gd === "arcane") || (ga === "arcane" && gd === "guard") || (ga === "guard" && gd === "strike");
}

function vfxForClass(cls: CardClass): VfxKind {
  if (cls === "swordsman") return "slash";
  if (cls === "caster") return "blast";
  if (cls === "support") return "heal";
  if (cls === "vanguard") return "shield";
  return "impact";
}

function computeRoundQueue(fighters: readonly BattleFighter[], round: number): string[] {
  return fighters
    .filter((f) => f.alive)
    .sort((a, b) => {
      if (b.spd !== a.spd) return b.spd - a.spd;
      if (a.side !== b.side) return round % 2 === 1 ? (a.side === "attacker" ? -1 : 1) : a.side === "defender" ? -1 : 1;
      return a.slot - b.slot;
    })
    .map((f) => f.uid);
}

/** Builds the initial interactive battle session ready for turn 1. */
export function createInteractiveBattle(
  attackerEntries: readonly DeckSlotEntry[],
  defenderEntries: readonly DeckSlotEntry[],
  seriesMap: ReadonlyMap<string, DeckSeries>,
  seed: number,
  attackerLabel = "내 대표 덱",
  defenderLabel = "상대 대표 덱",
  attackerAccessories: readonly EquippedAccessoryEntry[] = [],
  defenderAccessories: readonly EquippedAccessoryEntry[] = [],
): InteractiveBattleState {
  const attackerSynergies = computeDeckSynergies(
    attackerEntries.map((e) => e.card),
    seriesMap,
  );
  const defenderSynergies = computeDeckSynergies(
    defenderEntries.map((e) => e.card),
    seriesMap,
  );

  const synTier = (list: ActiveSynergy[], kind: "series" | "class", key: string) =>
    list.find((s) => s.kind === kind && s.key === key)?.tier ?? 0;

  const seriesSynTierFor = (list: ActiveSynergy[], seriesId: string) => {
    const direct = synTier(list, "series", seriesId);
    if (direct > 0) return direct;
    return 0;
  };

  const sumAcc = (list: readonly EquippedAccessoryEntry[], key: AccessoryEffectKey) =>
    list.reduce(
      (sum, item) =>
        item.accessory.effectKey === key
          ? sum + item.accessory.effectValue * accessoryStatMultiplier(item.stars)
          : sum,
      0,
    );

  const buildTeam = (
    entries: readonly DeckSlotEntry[],
    side: TeamSide,
    syns: ActiveSynergy[],
    accs: readonly EquippedAccessoryEntry[],
  ): BattleFighter[] => {
    const vanguardTier = synTier(syns, "class", "vanguard");
    const brawlerTier = synTier(syns, "class", "brawler");
    const swordsmanTier = synTier(syns, "class", "swordsman");
    const tacticianTier = synTier(syns, "class", "tactician");
    const casterTier = synTier(syns, "class", "caster");

    const accHpPct = sumAcc(accs, "team_hp_pct");
    const accAtkPct = sumAcc(accs, "team_atk_pct");
    const accSpdPct = sumAcc(accs, "team_spd_pct");
    const accCritPct = sumAcc(accs, "team_crit_pct");
    const accShieldPct = sumAcc(accs, "team_shield_pct");
    const accStartEp = Math.round(sumAcc(accs, "start_ep_flat"));
    const accLifesteal = sumAcc(accs, "team_lifesteal_pct");
    const accUltPct = sumAcc(accs, "ult_power_pct");
    const accFrontRed = sumAcc(accs, "front_dmg_red_pct");
    const accBackAtk = sumAcc(accs, "back_atk_pct");
    const accDodge = sumAcc(accs, "team_dodge_pct");
    const accCritDmg = sumAcc(accs, "crit_dmg_pct");

    return entries.slice(0, DECK_SIZE).map((entry, slot) => {
      const c = entry.card;
      const mult = starStatMultiplier(entry.stars);
      const effKey = seriesMap.get(c.seriesId)?.synergyKey || c.seriesId;
      const ownSyn = seriesSynTierFor(syns, c.seriesId);

      const jjk = effKey === "jjk" ? ownSyn : 0;
      const aot = effKey === "aot" ? ownSyn : 0;
      const naruto = effKey === "naruto" ? ownSyn : 0;
      const onepiece = effKey === "onepiece" ? ownSyn : 0;
      const bleach = effKey === "bleach" ? ownSyn : 0;
      const berserk = effKey === "berserk" ? ownSyn : 0;
      const db = effKey === "dragonball" ? ownSyn : 0;
      const opm = effKey === "opm" ? ownSyn : 0;
      const ds = effKey === "demonslayer" ? ownSyn : 0;
      const mha = effKey === "mha" ? ownSyn : 0;
      const hxh = effKey === "hxh" ? ownSyn : 0;
      const csm = effKey === "csm" ? ownSyn : 0;
      const fma = effKey === "fma" ? ownSyn : 0;
      const frieren = effKey === "frieren" ? ownSyn : 0;
      const solo = effKey === "sololeveling" ? ownSyn : 0;

      const hpMult =
        1 +
        (vanguardTier ? [0, 0.14, 0.25, 0.38][vanguardTier] : 0) +
        (c.skillKey === "titan_rampage" ? 0.18 : 0) +
        accHpPct;
      const atkMult =
        1 +
        (brawlerTier ? [0, 0.1, 0.2, 0.32][brawlerTier] : 0) +
        (csm ? [0, 0.12, 0.22, 0.35][csm] : 0) +
        (hxh ? [0, 0.08, 0.16, 0.26][hxh] : 0) +
        accAtkPct +
        (slot >= 3 ? accBackAtk : 0);
      const spdMult =
        1 +
        (tacticianTier ? [0, 0.1, 0.18, 0.28][tacticianTier] : 0) +
        (naruto ? [0, 0.12, 0.22, 0.35][naruto] : 0) +
        (ds ? [0, 0.1, 0.18, 0.28][ds] : 0) +
        (solo ? [0, 0.1, 0.18, 0.28][solo] : 0) +
        accSpdPct;

      // Slightly higher HP pool so tactical combos & ultimates shine across 3-6 rounds
      const maxHp = Math.round(c.baseHp * mult * hpMult * 1.65);
      const atk = Math.round(c.baseAtk * mult * atkMult);
      const spd = Math.round(c.baseSpd * mult * spdMult);

      let shield = 0;
      if (casterTier > 0) shield += Math.round(maxHp * [0, 0.08, 0.14, 0.22][casterTier]);
      if (mha > 0) shield += Math.round(maxHp * [0, 0.12, 0.22, 0.35][mha]);
      if (fma > 0) shield += Math.round(maxHp * [0, 0.14, 0.24, 0.36][fma]);
      if (accShieldPct > 0) shield += Math.round(maxHp * accShieldPct);
      if (c.skillKey === "iron_fortress") shield += Math.round(maxHp * 0.32);
      if (c.skillKey === "titan_rampage") shield += Math.round(maxHp * 0.18);

      // Starting EP
      const frierenEp = frieren ? [0, 15, 25, 40][frieren] : 0;
      const startEp = Math.min(
        95,
        (c.skillKey === "late_one_punch" ? 15 : naruto > 0 || casterTier > 0 ? 50 : 35) + frierenEp + accStartEp,
      );

      const critChance =
        0.14 +
        (jjk ? [0, 0.14, 0.24, 0.38][jjk] : 0) +
        (hxh ? [0, 0.1, 0.18, 0.28][hxh] : 0) +
        (solo ? [0, 0.1, 0.18, 0.3][solo] : 0) +
        (swordsmanTier ? [0, 0.08, 0.15, 0.22][swordsmanTier] : 0) +
        (ds ? 0.08 * ds : 0) +
        accCritPct;
      const critMult = 1.48 + (swordsmanTier ? [0, 0.2, 0.38, 0.55][swordsmanTier] : 0) + accCritDmg;
      const dodgeChance =
        (naruto ? [0, 0.1, 0.16, 0.24][naruto] : 0) + (c.skillKey === "copy_counter" ? 0.18 : 0) + accDodge;
      const lifesteal =
        (berserk ? [0, 0.12, 0.2, 0.3][berserk] : 0) + (csm ? [0, 0.14, 0.22, 0.32][csm] : 0) + accLifesteal;
      let dmgReduction = slot <= 1 && vanguardTier ? [0, 0.08, 0.14, 0.2][vanguardTier] : 0;
      if (slot <= 1 && opm) dmgReduction += [0, 0.1, 0.18, 0.26][opm];
      if (slot <= 1 && accFrontRed > 0) dmgReduction += accFrontRed;
      if (fma > 0) dmgReduction += [0, 0.08, 0.14, 0.22][fma];

      return {
        uid: `${side}-${slot}`,
        side,
        slot,
        cardId: c.id,
        name: c.name,
        title: c.title,
        seriesId: c.seriesId,
        synergyKey: effKey,
        rarity: c.rarity,
        cost: c.cost,
        classes: c.classes,
        primaryClass: c.classes[0] ?? "brawler",
        emblem: c.emblem,
        imagePath: c.imagePath,
        stars: entry.stars,
        hasFoil: entry.hasFoil,
        skillName: c.skillName,
        skillKey: c.skillKey,
        skillDesc: c.skillDesc,
        skillParam: Math.round((c.skillParam || 115) * (frieren ? [1, 1.15, 1.28, 1.45][frieren] : 1)),
        maxHp,
        hp: maxHp,
        atk,
        spd,
        ep: startEp,
        shield,
        barriers: c.skillKey === "infinity_barrier" ? 2 : 0,
        tauntTurns: 0,
        silencedTurns: 0,
        vulnerableTurns: 0,
        undyingUsed: false,
        awakened: false,
        plusUltraCharged: false,
        alive: true,
        turnsTaken: 0,
        critChance: Math.min(0.85, critChance),
        critMult,
        dodgeChance: Math.min(0.45, dodgeChance),
        lifesteal,
        dmgReduction: Math.min(0.6, dmgReduction),
        armorPen: jjk >= 2 || hxh >= 2 || tacticianTier >= 2,
        doubleHitChance: onepiece ? [0, 0.14, 0.24, 0.36][onepiece] : 0,
        highHpBonus: aot ? [0, 0.15, 0.28, 0.42][aot] : 0,
        bleachTier: bleach,
        dbGrowth: db ? [0, 0.06, 0.1, 0.16][db] : 0,
        shadowMonarchTier: solo,
        ultPowerMult: 1 + accUltPct,
        totalDamageDealt: 0,
      };
    });
  };

  const attTeam = buildTeam(attackerEntries, "attacker", attackerSynergies, attackerAccessories);
  const defTeam = buildTeam(defenderEntries, "defender", defenderSynergies, defenderAccessories);

  // Opening passives
  const applyOpening = (team: BattleFighter[], foes: BattleFighter[], syns: ActiveSynergy[]) => {
    const opTier = syns.reduce((best, s) => {
      if (s.kind !== "series") return best;
      const effKey = seriesMap.get(s.key)?.synergyKey || s.key;
      return effKey === "onepiece" ? Math.max(best, s.tier) : best;
    }, 0);
    if (opTier > 0) {
      const cut = [0, 0.08, 0.14, 0.22][opTier];
      foes.forEach((e) => {
        e.atk = Math.max(20, Math.round(e.atk * (1 - cut)));
      });
    }
    for (const f of team) {
      if (f.skillKey === "conqueror_haki") {
        foes.forEach((e) => {
          e.atk = Math.max(20, Math.round(e.atk * 0.9));
        });
      } else if (f.skillKey === "shadow_summon") {
        team.forEach((a) => {
          a.shield += Math.round(a.maxHp * 0.1);
          a.critChance = Math.min(0.9, a.critChance + 0.08);
        });
      } else if (f.skillKey === "undying_rider" && f.slot <= 1) {
        team.forEach((a) => {
          a.shield += Math.round(a.maxHp * 0.1);
        });
      }
    }
  };

  applyOpening(attTeam, defTeam, attackerSynergies);
  applyOpening(defTeam, attTeam, defenderSynergies);

  const fighters = [...attTeam, ...defTeam];
  const queue = computeRoundQueue(fighters, 1);
  const firstActor = queue[0] ?? null;

  const attActiveSyns = attackerSynergies.filter((s) => s.tier > 0);
  const defActiveSyns = defenderSynergies.filter((s) => s.tier > 0);
  const openingNotes: string[] = [
    attActiveSyns.length > 0
      ? `아군 발동 시너지: ${attActiveSyns.map((s) => `${s.emblem} ${s.label}(${s.count}인)`).join(" · ")}`
      : "아군 발동 시너지 없음 (같은 세계관이나 클래스 2명 이상 배치 시 추가 버프가 켜져요)",
    defActiveSyns.length > 0
      ? `상대 발동 시너지: ${defActiveSyns.map((s) => `${s.emblem} ${s.label}(${s.count}인)`).join(" · ")}`
      : "상대 발동 시너지 없음",
    "전투 팁: 일반 공격으로 팀 전술 포인트(+1 SP)를 모으고, 핵심 타이밍에 전술기(-1 SP)와 고유 필살기(100 EP)를 터뜨리세요!",
  ];

  const openingLog = `🎙️ 1라운드 개막! [${attackerLabel}] 진영과 [${defenderLabel}] 진영의 대결이 시작됩니다!`;

  return {
    seed,
    rngState: seed >>> 0 || 0x6d2b79f5,
    maxRounds: 10,
    round: 1,
    attackerLabel,
    defenderLabel,
    attackerSp: INITIAL_TEAM_SP,
    defenderSp: INITIAL_TEAM_SP,
    attackerSynergies,
    defenderSynergies,
    attackerAccessories: [...attackerAccessories],
    defenderAccessories: [...defenderAccessories],
    fighters,
    turnQueue: queue.slice(1),
    activeActorUid: firstActor,
    eventSeq: 1,
    lastEvent: {
      id: 1,
      round: 1,
      moveType: "opening",
      moveLabel: "전투 개막 브리핑",
      targetUids: [],
      log: openingLog,
      notes: openingNotes,
      impacts: [],
    },
    logs: [openingLog],
    finished: false,
    attackerWon: null,
    mvpUid: null,
    mvpName: null,
    summary: "",
  };
}

/** Describes the 3 command cards (Basic / Tactical / Ultimate) for the current active fighter. */
export function getFighterMoves(state: InteractiveBattleState, actor: BattleFighter): MoveDescriptor[] {
  const sp = actor.side === "attacker" ? state.attackerSp : state.defenderSp;
  const clsMeta = CLASS_META[actor.primaryClass];
  const silenced = actor.silencedTurns > 0;

  const ultTargetInfo = getUltimateTargetRule(actor.skillKey);

  return [
    {
      type: "basic",
      name: "일반 공격",
      tag: "기본기 · +25 EP",
      costLabel: "+1 SP 회복",
      description: "단일 적을 타격(105%)하고 팀 전술 포인트(+1 SP)와 필살기 게이지(+25 EP)를 충전합니다.",
      usable: true,
      targetSide: "enemy",
      aoeMode: "single",
    },
    {
      type: "tactical",
      name: clsMeta.tacticalName,
      tag: `${clsMeta.emoji} ${clsMeta.label} 전술 · +35 EP`,
      costLabel: "1 SP 소모",
      description: clsMeta.tacticalDesc,
      usable: !silenced && sp >= 1,
      reason: silenced ? "침묵 상태" : sp < 1 ? "SP 부족" : undefined,
      targetSide: actor.primaryClass === "support" ? "ally" : actor.primaryClass === "vanguard" ? "self" : "enemy",
      aoeMode:
        actor.primaryClass === "caster" || actor.primaryClass === "brawler"
          ? "blast3"
          : "single",
    },
    {
      type: "ultimate",
      name: actor.skillName,
      tag: "🌟 고유 필살기",
      costLabel: `${actor.ep}/${MAX_FIGHTER_EP} EP`,
      description: actor.skillDesc,
      usable: !silenced && actor.ep >= MAX_FIGHTER_EP,
      reason: silenced ? "침묵 상태" : actor.ep < MAX_FIGHTER_EP ? `EP ${MAX_FIGHTER_EP - actor.ep} 부족` : undefined,
      targetSide: ultTargetInfo.targetSide,
      aoeMode: ultTargetInfo.aoeMode,
    },
  ];
}

function getUltimateTargetRule(skillKey: string): {
  targetSide: "enemy" | "ally" | "self";
  aoeMode: "single" | "blast3" | "all";
  ignoreTaunt?: boolean;
} {
  if (skillKey === "healing_blossom") {
    return { targetSide: "ally", aoeMode: "all" };
  }
  if (skillKey === "iron_fortress" || skillKey === "shadow_summon" || skillKey === "undying_rider") {
    return { targetSide: "ally", aoeMode: "all" };
  }
  if (skillKey === "infinity_barrier" || skillKey === "malevolent_cleave" || skillKey === "conqueror_haki") {
    return { targetSide: "enemy", aoeMode: "all", ignoreTaunt: true };
  }
  if (skillKey === "meteor_aoe" || skillKey === "resonance_strike") {
    return { targetSide: "enemy", aoeMode: "blast3", ignoreTaunt: true };
  }
  if (skillKey === "flash_assassin" || skillKey === "quirk_erase" || skillKey === "giant_slayer") {
    return { targetSide: "enemy", aoeMode: "single", ignoreTaunt: true };
  }
  return { targetSide: "enemy", aoeMode: "single" };
}

/** Returns valid selectable target UIDs for the given actor and moveType. */
export function getValidTargetUids(
  state: InteractiveBattleState,
  actor: BattleFighter,
  moveType: MoveType,
): string[] {
  const allies = state.fighters.filter((f) => f.side === actor.side && f.alive);
  const foes = state.fighters.filter((f) => f.side !== actor.side && f.alive);
  if (foes.length === 0) return [];

  if (moveType === "tactical") {
    if (actor.primaryClass === "support") return allies.map((a) => a.uid);
    if (actor.primaryClass === "vanguard") return [actor.uid];
    if (actor.primaryClass === "tactician" || actor.primaryClass === "caster") {
      return foes.map((e) => e.uid);
    }
  }

  if (moveType === "ultimate") {
    const rule = getUltimateTargetRule(actor.skillKey);
    if (rule.targetSide === "ally") return allies.map((a) => a.uid);
    if (rule.targetSide === "self") return [actor.uid];
    if (rule.ignoreTaunt || rule.aoeMode === "all") return foes.map((e) => e.uid);
  }

  // Respect enemy Taunt for standard single/blast attacks!
  const taunters = foes.filter((e) => e.tauntTurns > 0);
  if (taunters.length > 0) {
    return taunters.map((t) => t.uid);
  }
  return foes.map((e) => e.uid);
}

/** Smart AI decision for async coworker defense decks (and player AUTO mode). */
export function pickAiBattleAction(
  state: InteractiveBattleState,
  actor: BattleFighter,
): { moveType: MoveType; targetUid: string } {
  const moves = getFighterMoves(state, actor);
  const ult = moves.find((m) => m.type === "ultimate")!;
  const tac = moves.find((m) => m.type === "tactical")!;
  const allies = state.fighters.filter((f) => f.side === actor.side && f.alive);

  // 1. Always unleash Ultimate when ready (unless healing full-HP team, still shields/buffs!)
  let chosenType: MoveType = "basic";
  if (ult.usable) {
    chosenType = "ultimate";
  } else if (tac.usable) {
    const sp = actor.side === "attacker" ? state.attackerSp : state.defenderSp;
    const woundedAlly = allies.some((a) => a.hp <= a.maxHp * 0.72);
    if (actor.primaryClass === "support") {
      chosenType = woundedAlly ? "tactical" : "basic";
    } else if (actor.primaryClass === "vanguard") {
      chosenType = actor.tauntTurns === 0 && sp >= 2 ? "tactical" : "basic";
    } else if (sp >= 2 || actor.rarity === "UR" || actor.rarity === "SSR" || actor.rarity === "SR") {
      chosenType = "tactical";
    }
  }

  const validTargets = getValidTargetUids(state, actor, chosenType);
  const candidates = validTargets
    .map((uid) => state.fighters.find((f) => f.uid === uid))
    .filter((f): f is BattleFighter => Boolean(f));

  if (candidates.length === 0) {
    return { moveType: "basic", targetUid: actor.uid };
  }

  // Pick optimal target
  if (candidates[0].side === actor.side) {
    // Heal lowest HP ratio ally
    const lowest = [...candidates].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    return { moveType: chosenType, targetUid: lowest.uid };
  }

  // Score enemy targets: finish low-HP targets, exploit class advantage, or snipe backline/high-ATK
  const scored = [...candidates].sort((a, b) => {
    const score = (e: BattleFighter) => {
      let s = 0;
      if (e.hp <= actor.atk * 1.35) s += 60; // Finisher priority!
      if (hasClassAdvantage(actor.primaryClass, e.primaryClass)) s += 32;
      if (e.vulnerableTurns > 0) s += 22;
      if (chosenType === "ultimate" && actor.skillKey === "flash_assassin") s += e.slot * 18;
      else if (chosenType === "ultimate" && actor.skillKey === "giant_slayer") s += e.hp / 25;
      else s += (4 - e.slot) * 6;
      return s;
    };
    return score(b) - score(a);
  });

  return { moveType: chosenType, targetUid: scored[0].uid };
}

/** Executes one turn action and returns the updated immutable battle state. */
export function executeBattleAction(
  prev: InteractiveBattleState,
  moveType: MoveType,
  requestedTargetUid?: string,
): InteractiveBattleState {
  if (prev.finished || !prev.activeActorUid) return prev;

  // Deep clone mutable parts
  const fighters: BattleFighter[] = prev.fighters.map((f) => ({ ...f, classes: [...f.classes] }));
  let rng = prev.rngState;
  const rand = () => {
    const [val, next] = stepPrng(rng);
    rng = next;
    return val;
  };

  const actor = fighters.find((f) => f.uid === prev.activeActorUid);
  if (!actor || !actor.alive) {
    return advanceToNextTurn({ ...prev, fighters, rngState: rng }, null);
  }

  const moves = getFighterMoves(prev, actor);
  const selectedMove = moves.find((m) => m.type === moveType && m.usable) ?? moves[0];
  const actualType = selectedMove.type;

  let attSp = prev.attackerSp;
  let defSp = prev.defenderSp;
  const adjustSp = (side: TeamSide, delta: number) => {
    if (side === "attacker") attSp = Math.max(0, Math.min(MAX_TEAM_SP, attSp + delta));
    else defSp = Math.max(0, Math.min(MAX_TEAM_SP, defSp + delta));
  };

  if (actualType === "basic") {
    adjustSp(actor.side, +1);
    actor.ep = Math.min(MAX_FIGHTER_EP, actor.ep + 28);
  } else if (actualType === "tactical") {
    adjustSp(actor.side, -1);
    actor.ep = Math.min(MAX_FIGHTER_EP, actor.ep + 36);
  } else if (actualType === "ultimate") {
    actor.ep = 0;
  }

  actor.turnsTaken += 1;
  const validUids = getValidTargetUids({ ...prev, fighters }, actor, actualType);
  const resolvedTargetUid =
    requestedTargetUid && validUids.includes(requestedTargetUid) ? requestedTargetUid : validUids[0];
  const primaryTarget = fighters.find((f) => f.uid === resolvedTargetUid) ?? fighters.find((f) => f.side !== actor.side && f.alive);

  if (!primaryTarget) {
    return finalizeBattleIfOver({ ...prev, fighters, attackerSp: attSp, defenderSp: defSp, rngState: rng });
  }

  const alliesOf = (side: TeamSide) => fighters.filter((f) => f.side === side && f.alive);
  const foesOf = (side: TeamSide) => fighters.filter((f) => f.side !== side && f.alive);
  const synTier = (side: TeamSide, kind: "series" | "class", key: string) =>
    (side === "attacker" ? prev.attackerSynergies : prev.defenderSynergies).find((s) => s.kind === kind && s.key === key)
      ?.tier ?? 0;

  const impacts: ActionImpact[] = [];
  const notes: string[] = [];
  const pushNote = (msg: string) => {
    if (msg && !notes.includes(msg)) notes.push(msg);
  };
  let cutIn: CutInBanner | undefined;
  let logText = "";
  const moveLabel =
    actualType === "basic"
      ? "일반 공격 (+1 SP)"
      : actualType === "tactical"
        ? `전술기 · ${CLASS_META[actor.primaryClass].tacticalName} (-1 SP)`
        : `고유 필살기 · ${actor.skillName} (100 EP)`;

  if (actualType === "basic") {
    pushNote(`기본 공격으로 팀 전술 포인트(+1 SP → 현재 ${actor.side === "attacker" ? attSp : defSp} SP)와 필살기 게이지(+28 EP)를 충전했습니다.`);
  } else if (actualType === "tactical") {
    pushNote(`팀 전술 포인트 1개를 소모해 [${CLASS_META[actor.primaryClass].label}] 클래스 전술기를 구사했습니다. (필살기 게이지 +36 EP)`);
  } else {
    pushNote(`100 EP 완충 필살기 발동: ${actor.skillDesc}`);
  }

  // Helper to deal damage to one target
  const applyDamage = (
    attacker: BattleFighter,
    target: BattleFighter,
    rawDmg: number,
    opts: { ignoreShield?: boolean; halfIgnoreShield?: boolean; extraCrit?: number; vfx?: VfxKind; isCounter?: boolean } = {},
  ): ActionImpact => {
    const vfx = opts.vfx ?? vfxForClass(attacker.primaryClass);
    if (!target.alive) return { uid: target.uid, vfx };

    if (!opts.isCounter && target.dodgeChance > 0 && rand() < target.dodgeChance) {
      target.dodgeChance = Math.max(0.04, target.dodgeChance * 0.55);
      pushNote(`민첩 회피: [${target.name}]이(가) 재빠른 몸놀림으로 공격을 흘려내 피해를 받지 않았습니다!`);
      return { uid: target.uid, vfx, dodged: true, damage: 0 };
    }

    if (target.barriers > 0 && !opts.ignoreShield && !attacker.armorPen) {
      target.barriers -= 1;
      pushNote(`절대 배리어 방어: [${target.name}]의 무효화 배리어가 직격탄을 완전히 막아냈습니다! (남은 배리어 ${target.barriers}회)`);
      return { uid: target.uid, vfx: "shield", blocked: true, damage: 0, statusTag: "무하한 방어!" };
    }

    let dmg = rawDmg;

    // Class tactical triangle advantage (+25%)
    const weakness = hasClassAdvantage(attacker.primaryClass, target.primaryClass);
    if (weakness) {
      dmg *= 1.25;
      if (!opts.isCounter) {
        pushNote(
          `상성 우위(+25%): [${CLASS_META[attacker.primaryClass].label}] 클래스는 [${CLASS_META[target.primaryClass].label}]에게 약점 추가 피해를 입힙니다.`,
        );
      }
    }

    // Berserker missing HP bonus
    if (attacker.skillKey === "berserker_rage" || attacker.synergyKey === "berserk") {
      const missing = 1 - attacker.hp / attacker.maxHp;
      if (missing >= 0.25 && !opts.isCounter) {
        pushNote(`광전사 투지: [${attacker.name}]이(가) 잃은 체력(${Math.round(missing * 100)}%)에 비례해 공격력이 크게 증폭되었습니다!`);
      }
      dmg *= 1 + missing * (attacker.skillKey === "berserker_rage" ? 0.95 : 0.4);
    }

    if (attacker.highHpBonus > 0 && target.hp / target.maxHp >= 0.6) {
      dmg *= 1 + attacker.highHpBonus;
    }

    let crit = false;
    if (rand() < Math.min(0.95, attacker.critChance + (opts.extraCrit ?? 0))) {
      crit = true;
      dmg *= attacker.critMult;
    }

    if (target.vulnerableTurns > 0) {
      dmg *= 1.25;
      if (!opts.isCounter) {
        pushNote(`취약 표적 공격: [${target.name}]의 방어선이 무너져 있어 피해량이 +25% 증폭되었습니다.`);
      }
    }
    dmg *= 1 - target.dmgReduction;
    dmg *= 0.95 + rand() * 0.1;

    let finalDmg = Math.max(15, Math.round(dmg));
    let absorbed = 0;

    if (target.shield > 0 && !opts.ignoreShield && !attacker.armorPen) {
      const maxAbsorb = opts.halfIgnoreShield ? Math.round(finalDmg * 0.5) : finalDmg;
      absorbed = Math.min(target.shield, maxAbsorb);
      target.shield -= absorbed;
      finalDmg -= absorbed;
      if (absorbed > 0) {
        pushNote(`보호막 완충: [${target.name}]의 보호막이 피해량 중 ${absorbed}만큼을 흡수했습니다.`);
      }
    } else if (target.shield > 0 && (opts.ignoreShield || attacker.armorPen)) {
      pushNote(`방어 관통: [${attacker.name}]의 공격이 보호막을 무시하고 본체 체력을 직접 타격했습니다!`);
    }

    target.hp -= finalDmg;
    target.ep = Math.min(MAX_FIGHTER_EP, target.ep + 16);
    const shownDmg = finalDmg + absorbed;
    attacker.totalDamageDealt += shownDmg;

    if (attacker.lifesteal > 0 && finalDmg > 0 && attacker.alive) {
      const drained = Math.round(finalDmg * attacker.lifesteal);
      attacker.hp = Math.min(attacker.maxHp, attacker.hp + drained);
      if (drained > 0) pushNote(`낙인 흡혈: [${attacker.name}]이(가) 타격과 동시에 체력을 +${drained} 흡수했습니다.`);
    }

    let statusTag: string | undefined;

    // Berserker Undying
    if (target.hp <= 0 && target.skillKey === "berserker_rage" && !target.undyingUsed) {
      target.hp = 1;
      target.undyingUsed = true;
      target.shield += Math.round(target.maxHp * 0.18);
      target.atk = Math.round(target.atk * 1.25);
      target.ep = MAX_FIGHTER_EP;
      statusTag = "불굴 각성!";
      pushNote(`🔥 불굴 패시브 발동! [${target.name}]이(가) 쓰러지지 않고 체력 1로 버텨내며 공격력 상승 + 필살기(100 EP)가 즉시 충전됩니다!`);
    }

    // Bleach / Plus Ultra threshold triggers
    if (target.hp > 0 && target.hp <= target.maxHp * 0.52) {
      if (target.bleachTier > 0 && !target.awakened) {
        target.awakened = true;
        target.atk = Math.round(target.atk * (1 + [0, 0.18, 0.3, 0.45][target.bleachTier]));
        target.shield += Math.round(target.maxHp * 0.15);
        target.ep = Math.min(MAX_FIGHTER_EP, target.ep + 25);
        statusTag = statusTag ?? "만해 각성!";
        pushNote(`🌙 영압 시너지 각성! [${target.name}]의 체력이 절반 이하가 되어 공격력·보호막과 EP(+25)가 급상승했습니다!`);
      }
      for (const ally of alliesOf(target.side)) {
        if (ally.skillKey === "plus_ultra_smash" && !ally.plusUltraCharged) {
          ally.plusUltraCharged = true;
          ally.ep = Math.min(MAX_FIGHTER_EP, ally.ep + 35);
          target.shield += Math.round(target.maxHp * 0.16);
          pushNote(`⚡ 위기 수호 패시브: 동료의 위기에 반응해 [${ally.name}]이(가) 긴급 보호막을 지원하고 자신의 EP(+35)를 끌어올렸습니다!`);
        }
      }
    }

    let ko = false;
    if (target.hp <= 0) {
      target.hp = 0;
      target.alive = false;
      ko = true;
      attacker.ep = Math.min(MAX_FIGHTER_EP, attacker.ep + 24);
      if (attacker.shadowMonarchTier > 0) {
        attacker.atk = Math.round(attacker.atk * (1 + 0.1 * attacker.shadowMonarchTier));
        pushNote(`🌑 그림자 군주 시너지: 적 처치로 [${attacker.name}]의 공격력이 영구 상승했습니다!`);
      }
      pushNote(`💥 격파! [${target.name}] 전투불능 — 처치 보너스로 [${attacker.name}]의 필살기 게이지가 +24 EP 충전됩니다.`);

      const survivors = alliesOf(target.side);
      const aotTier = target.synergyKey === "aot" ? synTier(target.side, "series", target.seriesId) : 0;
      if ((target.skillKey === "undying_rider" || aotTier > 0) && survivors.length > 0) {
        const boost = target.skillKey === "undying_rider" ? 0.22 : 0.1;
        survivors.forEach((s) => {
          s.atk = Math.round(s.atk * (1 + boost));
          s.ep = Math.min(MAX_FIGHTER_EP, s.ep + 20);
        });
        pushNote(`🚩 유산 계승 발동: 쓰러진 [${target.name}]의 결의가 남은 동료들의 공격력(+${Math.round(boost * 100)}%)과 EP(+20)를 깨웠습니다!`);
      }
    }

    return {
      uid: target.uid,
      vfx,
      damage: shownDmg,
      crit,
      weakness,
      ko,
      statusTag,
    };
  };

  // Helper for adjacent enemies (Blast 3)
  const getBlastTargets = (center: BattleFighter): BattleFighter[] => {
    const sameSide = fighters.filter((f) => f.side === center.side && f.alive);
    return sameSide.filter((f) => Math.abs(f.slot - center.slot) <= 1);
  };

  /* ---------------- 1. BASIC ATTACK (+1 SP) ---------------- */
  if (actualType === "basic") {
    const mult = rand() < actor.doubleHitChance ? 1.38 : 1.05;
    const imp = applyDamage(actor, primaryTarget, actor.atk * mult);
    impacts.push(imp);
    logText = `${actor.name}의 일반 공격(+1 SP) → ${primaryTarget.name} ${
      imp.blocked ? "무하한 방어!" : imp.dodged ? "회피!" : `${imp.weakness ? "[상성 우위] " : ""}${imp.crit ? "치명타 " : ""}${imp.damage ?? 0} 피해!`
    }`;
  }
  /* ---------------- 2. TACTICAL SKILL (-1 SP) ---------------- */
  else if (actualType === "tactical") {
    const cls = actor.primaryClass;
    const tacName = CLASS_META[cls].tacticalName;

    if (cls === "swordsman") {
      const imp = applyDamage(actor, primaryTarget, actor.atk * 1.52, {
        extraCrit: 0.3,
        halfIgnoreShield: true,
        vfx: "slash",
      });
      impacts.push(imp);
      logText = `${actor.name}의 [${tacName}]! ${primaryTarget.name}에게 ${imp.crit ? "섬광 치명타 " : ""}${imp.damage ?? 0} 참격 피해!`;
    } else if (cls === "brawler") {
      const blast = getBlastTargets(primaryTarget);
      for (const t of blast) {
        const isMain = t.uid === primaryTarget.uid;
        impacts.push(applyDamage(actor, t, actor.atk * (isMain ? 1.4 : 0.62), { vfx: "impact" }));
      }
      const sum = impacts.reduce((s, x) => s + (x.damage ?? 0), 0);
      logText = `${actor.name}의 [${tacName}]! ${primaryTarget.name} 중심 ${blast.length}명에게 합계 ${sum} 강타!`;
    } else if (cls === "caster") {
      const blast = getBlastTargets(primaryTarget);
      for (const t of blast) {
        impacts.push(applyDamage(actor, t, actor.atk * 1.14, { vfx: "blast" }));
      }
      const sum = impacts.reduce((s, x) => s + (x.damage ?? 0), 0);
      logText = `${actor.name}의 [${tacName}]! ${blast.length}명에게 합계 ${sum} 술식 폭격!`;
    } else if (cls === "vanguard") {
      const selfShield = Math.round(actor.maxHp * 0.3);
      actor.shield += selfShield;
      actor.tauntTurns = 2;
      impacts.push({ uid: actor.uid, vfx: "shield", shieldGain: selfShield, statusTag: "도발 수호!" });
      for (const ally of alliesOf(actor.side)) {
        if (ally.uid === actor.uid) continue;
        const sm = Math.round(ally.maxHp * 0.12);
        ally.shield += sm;
        impacts.push({ uid: ally.uid, vfx: "shield", shieldGain: sm });
      }
      pushNote(`도발 효과(2턴): 적의 일반·단일 공격이 [${actor.name}]에게 강제로 집중되어 후열 딜러들을 안전하게 보호합니다.`);
      logText = `${actor.name}의 [${tacName}]! 두꺼운 보호막(+${selfShield})과 도발 진형으로 아군 전열을 굳건히 지킵니다!`;
    } else if (cls === "tactician") {
      primaryTarget.vulnerableTurns = 2;
      const imp = applyDamage(actor, primaryTarget, actor.atk * 1.32, { halfIgnoreShield: true, vfx: "slash" });
      imp.statusTag = imp.statusTag ?? "취약 부여!";
      impacts.push(imp);
      pushNote(`취약 디버프 부여(2턴): [${primaryTarget.name}]이(가) 앞으로 받는 모든 피해가 +25% 증가합니다. 아군 에이스로 집중 공격하세요!`);
      logText = `${actor.name}의 [${tacName}]! 도발을 뚫고 ${primaryTarget.name}의 약점을 저격(${imp.damage ?? 0})해 [취약] 상태로 만들었습니다!`;
    } else {
      // Support heal + cleanse + +25 EP
      const healTarget = primaryTarget.side === actor.side ? primaryTarget : actor;
      const healAmt = Math.round(healTarget.maxHp * 0.28 + actor.atk * 1.1);
      healTarget.hp = Math.min(healTarget.maxHp, healTarget.hp + healAmt);
      healTarget.vulnerableTurns = 0;
      healTarget.silencedTurns = 0;
      healTarget.ep = Math.min(MAX_FIGHTER_EP, healTarget.ep + 25);
      impacts.push({ uid: healTarget.uid, vfx: "heal", heal: healAmt, statusTag: "+25 EP!" });
      pushNote(`지원 격려: [${healTarget.name}]의 디버프(취약·봉인)를 모두 해제하고 필살기 게이지를 +25 EP 주유했습니다.`);
      logText = `${actor.name}의 [${tacName}]! ${healTarget.name}의 체력을 +${healAmt} 회복시키고 필살기 에너지를 불어넣습니다!`;
    }
  }
  /* ---------------- 3. ULTIMATE FINISHER (100 EP + Cinematic Cut-in!) ---------------- */
  else {
    cutIn = {
      actorUid: actor.uid,
      actorName: actor.name,
      actorTitle: actor.title,
      skillName: actor.skillName,
      skillDesc: actor.skillDesc,
      seriesId: actor.seriesId,
      imagePath: actor.imagePath,
      emblem: actor.emblem,
      side: actor.side,
    };

    const scale = (actor.skillParam / 100) * actor.ultPowerMult;
    const foes = foesOf(actor.side);
    const allies = alliesOf(actor.side);
    const sk = actor.skillKey;

    if (sk === "late_one_punch") {
      const imp = applyDamage(actor, primaryTarget, actor.atk * 3.45 * (scale / 1.4), {
        ignoreShield: true,
        extraCrit: 0.5,
        vfx: "impact",
      });
      impacts.push(imp);
      logText = `💥 ${actor.name} 필살기 [${actor.skillName}]!! ${primaryTarget.name}에게 ${imp.damage ?? 0} 규격 외 일격!!`;
    } else if (sk === "infinity_barrier" || sk === "malevolent_cleave" || sk === "conqueror_haki") {
      if (sk === "infinity_barrier") actor.barriers = Math.min(3, actor.barriers + 1);
      for (const e of foes) {
        const bleed = sk === "malevolent_cleave" ? e.maxHp * 0.08 : 0;
        const execBonus = sk === "conqueror_haki" && e.hp <= e.maxHp * 0.4 ? 1.35 : 1;
        impacts.push(
          applyDamage(actor, e, (actor.atk * 1.32 * (scale / 1.2) + bleed) * execBonus, {
            ignoreShield: sk === "infinity_barrier",
            vfx: sk === "malevolent_cleave" ? "slash" : "blast",
          }),
        );
      }
      const sum = impacts.reduce((s, x) => s + (x.damage ?? 0), 0);
      logText = `🌟 ${actor.name} 필살기 [${actor.skillName}]! 적 전체에 합계 ${sum} 초광역 폭격!`;
    } else if (sk === "healing_blossom") {
      for (const a of allies) {
        const h = Math.round(a.maxHp * 0.28 + actor.atk * 0.9);
        a.hp = Math.min(a.maxHp, a.hp + h);
        a.vulnerableTurns = 0;
        a.silencedTurns = 0;
        impacts.push({ uid: a.uid, vfx: "heal", heal: h });
      }
      logText = `🌸 ${actor.name} 필살기 [${actor.skillName}]! 아군 전원 대량 치유 및 상태이상 정화!`;
    } else if (sk === "iron_fortress" || sk === "shadow_summon" || sk === "undying_rider") {
      for (const a of allies) {
        const sh = Math.round(a.maxHp * 0.26);
        a.shield += sh;
        a.atk = Math.round(a.atk * 1.15);
        impacts.push({ uid: a.uid, vfx: "shield", shieldGain: sh, statusTag: "결계·공격↑" });
      }
      if (sk === "iron_fortress") actor.tauntTurns = 2;
      logText = `🛡️ ${actor.name} 필살기 [${actor.skillName}]! 아군 전원 결계 보호막 및 공격력 상승!`;
    } else if (sk === "meteor_aoe" || sk === "resonance_strike") {
      const blast = getBlastTargets(primaryTarget);
      for (const e of blast) {
        impacts.push(applyDamage(actor, e, actor.atk * 1.56 * (scale / 1.15), { vfx: "blast" }));
      }
      const sum = impacts.reduce((s, x) => s + (x.damage ?? 0), 0);
      logText = `☄️ ${actor.name} 필살기 [${actor.skillName}]! ${blast.length}명에게 합계 ${sum} 연쇄 폭격!`;
    } else if (sk === "quirk_erase") {
      primaryTarget.silencedTurns = 2;
      primaryTarget.vulnerableTurns = 2;
      primaryTarget.ep = Math.max(0, primaryTarget.ep - 35);
      const imp = applyDamage(actor, primaryTarget, actor.atk * 1.75 * (scale / 1.1), {
        ignoreShield: true,
        vfx: "blast",
      });
      imp.statusTag = "스킬 봉인!";
      impacts.push(imp);
      pushNote(`스킬 봉인(2턴): [${primaryTarget.name}]은(는) 2턴간 전술기·필살기가 잠기고 EP가 35 깎였습니다!`);
      logText = `🔇 ${actor.name} 필살기 [${actor.skillName}]! ${primaryTarget.name}의 능력을 말소하고 ${imp.damage ?? 0} 피해!`;
    } else if (sk === "decay_erosion") {
      primaryTarget.shield = 0;
      primaryTarget.barriers = 0;
      primaryTarget.vulnerableTurns = 2;
      const imp = applyDamage(actor, primaryTarget, actor.atk * 2.05 * (scale / 1.2), {
        ignoreShield: true,
        vfx: "blast",
      });
      imp.statusTag = "방어 붕괴!";
      impacts.push(imp);
      pushNote(`방어 완전 붕괴: [${primaryTarget.name}]의 모든 보호막과 무효화 배리어가 파괴되고 2턴간 [취약] 상태에 빠집니다!`);
      logText = `🖐️ ${actor.name} 필살기 [${actor.skillName}]! ${primaryTarget.name}의 방어를 흔적 없이 무너뜨리며 ${imp.damage ?? 0} 피해!`;
    } else {
      // Single-target hyper finishers (super_awakening, berserker_rage, plus_ultra_smash, giant_slayer, flash_assassin, titan_rampage, eight_gates_burst, copy_counter)
      if (sk === "super_awakening" || sk === "eight_gates_burst") {
        actor.atk = Math.round(actor.atk * 1.2);
        actor.awakened = true;
      }
      if (sk === "plus_ultra_smash") {
        actor.plusUltraCharged = false;
        allies.forEach((a) => {
          a.shield += Math.round(a.maxHp * 0.12);
        });
      }
      const selfHealRatio = sk === "super_awakening" || sk === "berserker_rage" ? 0.2 : 0;
      if (selfHealRatio > 0) {
        actor.hp = Math.min(actor.maxHp, actor.hp + Math.round(actor.maxHp * selfHealRatio));
      }
      const imp = applyDamage(actor, primaryTarget, actor.atk * 2.35 * (scale / 1.25), {
        halfIgnoreShield: true,
        extraCrit: 0.25,
        vfx: actor.primaryClass === "swordsman" ? "slash" : "impact",
      });
      impacts.push(imp);
      logText = `⚡ ${actor.name} 필살기 [${actor.skillName}]!! ${primaryTarget.name}에게 ${imp.crit ? "극한 치명타 " : ""}${imp.damage ?? 0} 결정타!`;
    }
  }

  // Reactive counterattack check (Titan Rampage / Copy Counter)
  if (
    primaryTarget.side !== actor.side &&
    primaryTarget.alive &&
    actor.alive &&
    primaryTarget.silencedTurns <= 0 &&
    (primaryTarget.skillKey === "titan_rampage" || (primaryTarget.skillKey === "copy_counter" && rand() < 0.45))
  ) {
    const cImp = applyDamage(primaryTarget, actor, primaryTarget.atk * 0.72, { isCounter: true });
    impacts.push({ ...cImp, statusTag: cImp.statusTag ?? "반격!" });
    pushNote(`↩️ 카운터 패시브 발동: [${primaryTarget.name}]이(가) 공격을 받아넘기며 [${actor.name}]에게 즉시 ${cImp.damage ?? 0} 반격 피해를 입혔습니다!`);
    logText += ` (${primaryTarget.name} 반격 -${cImp.damage ?? 0}!)`;
  }

  // Tick down actor durations
  if (actor.tauntTurns > 0) actor.tauntTurns -= 1;
  if (actor.silencedTurns > 0) actor.silencedTurns -= 1;
  if (actor.vulnerableTurns > 0) actor.vulnerableTurns -= 1;

  const eventSeq = prev.eventSeq + 1;
  const event: BattleAnimationEvent = {
    id: eventSeq,
    round: prev.round,
    moveType: actualType,
    actorUid: actor.uid,
    actorName: actor.name,
    actorSide: actor.side,
    moveLabel,
    targetUids: [...new Set(impacts.map((i) => i.uid))],
    log: logText,
    notes: notes.slice(0, 4),
    cutIn,
    impacts,
  };

  const nextState: InteractiveBattleState = {
    ...prev,
    rngState: rng,
    attackerSp: attSp,
    defenderSp: defSp,
    fighters,
    eventSeq,
    lastEvent: event,
    logs: [...prev.logs, `[${prev.round}R] ${logText}`],
  };

  return advanceToNextTurn(nextState, event);
}

function advanceToNextTurn(
  state: InteractiveBattleState,
  lastEvent: BattleAnimationEvent | null,
): InteractiveBattleState {
  const checked = finalizeBattleIfOver(state);
  if (checked.finished) return checked;

  const fighters = checked.fighters.map((f) => ({ ...f }));
  let queue = checked.turnQueue.filter((uid) => fighters.some((f) => f.uid === uid && f.alive));
  let round = checked.round;
  const logs = [...checked.logs];

  if (queue.length === 0) {
    if (round >= checked.maxRounds) {
      return forceRoundLimitResolution({ ...checked, fighters });
    }
    round += 1;

    // Round-start passives: Support class heal & round-based scaling synergy
    for (const side of ["attacker", "defender"] as const) {
      const aliveSide = fighters.filter((f) => f.side === side && f.alive);
      const syns = side === "attacker" ? checked.attackerSynergies : checked.defenderSynergies;
      const supTier = syns.find((s) => s.kind === "class" && s.key === "support")?.tier ?? 0;
      if (supTier > 0) {
        const ratio = supTier >= 2 ? 0.1 : 0.06;
        aliveSide.forEach((m) => {
          m.hp = Math.min(m.maxHp, m.hp + Math.round(m.maxHp * ratio));
        });
      }
      aliveSide.forEach((m) => {
        if (m.dbGrowth > 0) {
          m.atk = Math.round(m.atk * (1 + m.dbGrowth));
          m.spd = Math.round(m.spd * (1 + m.dbGrowth * 0.4));
        }
      });
    }

    queue = computeRoundQueue(fighters, round);
    logs.push(`── ${round}라운드 돌입 ──`);
  }

  const nextActor = queue[0] ?? null;
  return {
    ...checked,
    round,
    fighters,
    turnQueue: queue.slice(1),
    activeActorUid: nextActor,
    lastEvent: lastEvent ?? checked.lastEvent,
    logs,
  };
}

function finalizeBattleIfOver(state: InteractiveBattleState): InteractiveBattleState {
  const attAlive = state.fighters.filter((f) => f.side === "attacker" && f.alive);
  const defAlive = state.fighters.filter((f) => f.side === "defender" && f.alive);
  if (attAlive.length > 0 && defAlive.length > 0) return state;

  const attackerWon = attAlive.length > 0;
  return buildFinishedState(state, attackerWon);
}

function forceRoundLimitResolution(state: InteractiveBattleState): InteractiveBattleState {
  const attAlive = state.fighters.filter((f) => f.side === "attacker" && f.alive);
  const defAlive = state.fighters.filter((f) => f.side === "defender" && f.alive);
  let attackerWon: boolean;
  if (attAlive.length !== defAlive.length) {
    attackerWon = attAlive.length > defAlive.length;
  } else {
    const attRatio =
      state.fighters.filter((f) => f.side === "attacker").reduce((s, f) => s + f.hp, 0) /
      Math.max(1, state.fighters.filter((f) => f.side === "attacker").reduce((s, f) => s + f.maxHp, 0));
    const defRatio =
      state.fighters.filter((f) => f.side === "defender").reduce((s, f) => s + f.hp, 0) /
      Math.max(1, state.fighters.filter((f) => f.side === "defender").reduce((s, f) => s + f.maxHp, 0));
    attackerWon = attRatio >= defRatio;
  }
  return buildFinishedState(state, attackerWon);
}

function buildFinishedState(state: InteractiveBattleState, attackerWon: boolean): InteractiveBattleState {
  const winners = state.fighters.filter((f) => f.side === (attackerWon ? "attacker" : "defender"));
  const mvp =
    [...winners].sort((a, b) => b.totalDamageDealt + b.hp * 0.4 - (a.totalDamageDealt + a.hp * 0.4))[0] ?? winners[0];
  const summary = `${state.attackerLabel} vs ${state.defenderLabel} · ${state.round}라운드 ${
    attackerWon ? `${state.attackerLabel} 승리!` : `${state.defenderLabel} 방어 성공!`
  } (MVP: ${mvp.name})`;

  return {
    ...state,
    activeActorUid: null,
    turnQueue: [],
    finished: true,
    attackerWon,
    mvpUid: mvp.uid,
    mvpName: mvp.name,
    summary,
    logs: [...state.logs, `🏆 ${summary}`],
  };
}

/** Auto-plays any remaining turns using smart AI when the user presses Skip / Auto-Finish. */
export function autoFinishBattle(initial: InteractiveBattleState): InteractiveBattleState {
  let cur = initial;
  let safety = 0;
  while (!cur.finished && cur.activeActorUid && safety < 140) {
    safety += 1;
    const actor = cur.fighters.find((f) => f.uid === cur.activeActorUid);
    if (!actor) break;
    const choice = pickAiBattleAction(cur, actor);
    cur = executeBattleAction(cur, choice.moveType, choice.targetUid);
  }
  return cur;
}

/** Upcoming turn order preview (active actor + next up to 7 fighters). */
export function getUpcomingTurnPreview(state: InteractiveBattleState): BattleFighter[] {
  const byUid = new Map(state.fighters.map((f) => [f.uid, f]));
  const uids: string[] = [];
  if (state.activeActorUid) uids.push(state.activeActorUid);
  for (const uid of state.turnQueue) {
    if (uids.length >= 8) break;
    uids.push(uid);
  }
  if (uids.length < 6 && !state.finished) {
    const nextRoundOrder = computeRoundQueue(state.fighters, state.round + 1);
    for (const uid of nextRoundOrder) {
      if (uids.length >= 8) break;
      uids.push(uid);
    }
  }
  return uids.map((u) => byUid.get(u)).filter((f): f is BattleFighter => Boolean(f && f.alive));
}
