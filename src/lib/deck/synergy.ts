/**
 * Class meta, combat triangle, synergy computation, deck validation (unique characterKey + max 1 UR),
 * unified power score (synced 1:1 with SQL `private.compute_deck_power_score`), smart recommender,
 * and sparring trainer builder.
 */
import { accessoryStatMultiplier, starStatMultiplier } from "./economy";
import {
  type ActiveSynergy,
  type CardClass,
  type ClassGroup,
  DECK_SIZE,
  type DeckCard,
  type DeckSeries,
  type DeckSlotEntry,
  type DeckValidationResult,
  type EquippedAccessoryEntry,
  FOIL_POWER_BONUS,
  MAX_DECK_COST,
  MAX_UR_PER_DECK,
  type OwnedCardProgress,
  type RecommenderMode,
  type SparringOpponent,
} from "./types";

export function getClassGroup(cls: CardClass): ClassGroup {
  if (cls === "swordsman" || cls === "brawler") return "strike";
  if (cls === "caster" || cls === "tactician") return "arcane";
  return "guard";
}

/** Tactical Triangle: Strike (swordsman/brawler) > Arcane (caster/tactician) > Guard (vanguard/support) > Strike */
export function hasClassAdvantage(attackerClass: CardClass, targetClass: CardClass): boolean {
  const ga = getClassGroup(attackerClass);
  const gd = getClassGroup(targetClass);
  return (ga === "strike" && gd === "arcane") || (ga === "arcane" && gd === "guard") || (ga === "guard" && gd === "strike");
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
    summary: "2/4/5인: 치명타 피해 +20%/+38%/+55% 및 연속 참격 확률(+12%/+22%/+34%)",
    preferFront: true,
    tacticalName: "일섬 발도",
    tacticalDesc: "단일 적에게 152% 예리한 참격 (치명타율 +30% · 보호막 50% 관통 · 시너지 시 연속 참격)",
  },
  brawler: {
    label: "무투가",
    emoji: "👊",
    thresholds: [2, 4, 5],
    summary: "2/4/5인: 공격력 +10%/+20%/+32% 및 강타 시 충격 추가 피해",
    preferFront: true,
    tacticalName: "파쇄 연타",
    tacticalDesc: "대상에게 140% 강타 + 양옆 인접 적에게 62% 충격파 확산",
  },
  caster: {
    label: "술사",
    emoji: "🔮",
    thresholds: [2, 4, 5],
    summary: "2/4/5인: 스킬 위력 +14%/+26%/+40% 및 개막 마력 보호막",
    preferFront: false,
    tacticalName: "광역 술식 방출",
    tacticalDesc: "선택한 적과 양옆 인접 적(최대 3인)에게 114% 마력 폭격",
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
    summary: "2/3인: 매 라운드 아군 전체 체력 6%/11% 회복 및 보호막(+3%/+6%) 강화",
    preferFront: false,
    tacticalName: "응급 치유 · 격려",
    tacticalDesc: "선택한 아군 체력 대폭 회복 + 디버프 정화 + 필살기 게이지(EP) +25 충전",
  },
};

/** Generic character key preventing duplicate base + awakened variants in the same 5-card deck. */
export function getCardCharacterKey(card: DeckCard): string {
  if (card.characterKey) return card.characterKey;
  const baseName = card.name.replace(/\s*\([^)]+\)\s*$/, "").trim();
  return `${card.seriesId}:${baseName}`;
}

export function validateDeckCards(
  cards: readonly (DeckCard | null | undefined)[],
): DeckValidationResult {
  const valid = cards.filter((c): c is DeckCard => Boolean(c));
  const usedCost = valid.reduce((sum, c) => sum + c.cost, 0);

  const idCounts = new Map<string, number>();
  const charCounts = new Map<string, number>();
  let urCount = 0;

  for (const c of valid) {
    idCounts.set(c.id, (idCounts.get(c.id) ?? 0) + 1);
    const ck = getCardCharacterKey(c);
    charCounts.set(ck, (charCounts.get(ck) ?? 0) + 1);
    if (c.rarity === "UR") urCount += 1;
  }

  const duplicateCardIds = [...idCounts.entries()].filter(([, cnt]) => cnt > 1).map(([id]) => id);
  const duplicateCharacterKeys = [...charCounts.entries()].filter(([, cnt]) => cnt > 1).map(([ck]) => ck);

  let errorReason: string | null = null;
  if (valid.length < DECK_SIZE) errorReason = "5개 슬롯을 모두 채워야 해요.";
  else if (duplicateCardIds.length > 0) errorReason = "같은 카드를 중복 배치할 수 없어요.";
  else if (duplicateCharacterKeys.length > 0) errorReason = "같은 캐릭터의 다른 버전(각성·폼)은 동시에 배치할 수 없어요.";
  else if (urCount > MAX_UR_PER_DECK) errorReason = `UR 신화 에이스는 한 덱에 최대 ${MAX_UR_PER_DECK}장까지만 편성할 수 있어요.`;
  else if (usedCost > MAX_DECK_COST) errorReason = `코스트 합계를 ${MAX_DECK_COST} 이하로 맞춰 주세요. (현재 ${usedCost})`;

  return {
    ok: errorReason === null,
    errorReason,
    usedCost,
    urCount,
    duplicateCardIds,
    duplicateCharacterKeys,
  };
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

  // Rule 1: Partner / Fusion resonance when partner character keys fight together
  const deckCharKeys = new Set(valid.map((c) => getCardCharacterKey(c)));
  for (const card of valid) {
    const pKeys = card.partnerKeys ?? [];
    if (pKeys.length === 0) continue;
    const ownKey = getCardCharacterKey(card);
    const matched = pKeys.filter((pk) => pk !== ownKey && deckCharKeys.has(pk)).length;
    if (matched >= 1) {
      const s = seriesMap.get(card.seriesId);
      const tier = matched >= 2 ? 2 : 1;
      out.push({
        kind: "partner",
        key: `${card.seriesId}:${card.id}`,
        label: `${card.name} 합체·유대 공명`,
        emblem: "🔗",
        count: matched,
        tier,
        nextThreshold: matched < 2 && pKeys.length >= 2 ? 2 : null,
        description:
          tier >= 2
            ? "개막 공격력·속도 +24% · EP +45 · 최대 체력 20% 보호막 (전투력 +160)"
            : "개막 공격력·속도 +12% · EP +25 (전투력 +75)",
        accentHue: card.auraHue ?? s?.accentHue,
      });
    }
  }

  return out.sort((a, b) => b.tier - a.tier || b.count - a.count || (a.kind === "partner" ? -1 : a.kind === "series" ? -1 : 1));
}

/** Synergies that need exactly 1 more card to activate or reach the next tier (clickable filter hints). */
export function computeNearSynergies(
  cards: readonly (DeckCard | null | undefined)[],
  seriesMap: ReadonlyMap<string, DeckSeries>,
): ActiveSynergy[] {
  const valid = cards.filter((c): c is DeckCard => Boolean(c));
  if (valid.length === 0) return [];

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
    if (nextThreshold !== null && nextThreshold - count === 1) {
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
    if (nextThreshold !== null && nextThreshold - count === 1) {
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

  // Near partner/fusion resonances (1 partner missing to unlock or upgrade)
  const deckCharKeys = new Set(valid.map((c) => getCardCharacterKey(c)));
  for (const card of valid) {
    const pKeys = card.partnerKeys ?? [];
    if (pKeys.length === 0) continue;
    const ownKey = getCardCharacterKey(card);
    const matched = pKeys.filter((pk) => pk !== ownKey && deckCharKeys.has(pk)).length;
    if (matched < Math.min(2, pKeys.length)) {
      const s = seriesMap.get(card.seriesId);
      out.push({
        kind: "partner",
        key: `${card.seriesId}:${card.id}`,
        label: `${card.name} 합체·유대 파트너`,
        emblem: "🔗",
        count: matched,
        tier: matched,
        nextThreshold: matched + 1,
        description: "같은 세계관의 지정 파트너를 함께 편성하면 공명 버프가 발동해요!",
        accentHue: card.auraHue ?? s?.accentHue,
      });
    }
  }

  return out.sort((a, b) => (a.tier === 0 ? -1 : 1) - (b.tier === 0 ? -1 : 1) || b.count - a.count).slice(0, 6);
}

/** Synced 1:1 with SQL `private.compute_deck_power_score`. */
export function estimateDeckPower(
  entries: readonly DeckSlotEntry[],
  seriesMap: ReadonlyMap<string, DeckSeries>,
  accessories: readonly EquippedAccessoryEntry[] = [],
): number {
  let base = 0;
  for (const e of entries) {
    const mult = starStatMultiplier(e.stars);
    base += Math.round((e.card.baseHp + e.card.baseAtk * 3 + e.card.baseSpd * 2) * mult);
    if (e.hasFoil) base += FOIL_POWER_BONUS;
  }
  const synergies = computeDeckSynergies(
    entries.map((e) => e.card),
    seriesMap,
  );
  let bonus = 0;
  for (const syn of synergies) {
    if (syn.tier <= 0) continue;
    if (syn.kind === "partner") bonus += syn.tier >= 2 ? 160 : 75;
    else bonus += syn.tier * (syn.kind === "series" ? 85 : 65);
  }
  for (const acc of accessories) {
    const tierScore =
      acc.accessory.rarity === "SSR"
        ? 180
        : acc.accessory.rarity === "SR"
          ? 130
          : acc.accessory.rarity === "R"
            ? 90
            : 55;
    bonus += Math.round(tierScore * accessoryStatMultiplier(acc.stars));
  }
  return base + bonus;
}

export function slotPriority(card: DeckCard): number {
  if (card.classes.includes("vanguard")) return 0 + (6 - card.baseHp / 150);
  if (card.classes.includes("brawler")) return 10;
  if (card.classes.includes("swordsman")) return 20;
  if (card.classes.includes("tactician")) return 30;
  if (card.classes.includes("caster")) return 40;
  return 50;
}

export function recommendBestDeck(
  allCards: readonly DeckCard[],
  ownedMap: ReadonlyMap<string, OwnedCardProgress>,
  seriesMap: ReadonlyMap<string, DeckSeries>,
  options: {
    mode?: RecommenderMode;
    counterCards?: readonly DeckCard[];
    equippedAccessories?: readonly EquippedAccessoryEntry[];
  } = {},
): DeckCard[] | null {
  const mode = options.mode ?? "balanced";
  const counterGroups = new Map<ClassGroup, number>();
  if (mode === "counter" && options.counterCards?.length) {
    for (const ec of options.counterCards) {
      const grp = getClassGroup(ec.classes[0] ?? "brawler");
      counterGroups.set(grp, (counterGroups.get(grp) ?? 0) + 1);
    }
  }

  const ownedCards = allCards.filter((c) => ownedMap.has(c.id));
  if (ownedCards.length < DECK_SIZE) return null;

  const scoreTrial = (trial: DeckCard[]): number => {
    const entries: DeckSlotEntry[] = trial.map((c) => {
      const p = ownedMap.get(c.id)!;
      return { card: c, stars: p.stars, hasFoil: p.hasFoil };
    });
    const basePower = estimateDeckPower(entries, seriesMap, options.equippedAccessories ?? []);
    if (mode === "balanced") return basePower;

    if (mode === "synergy") {
      const syns = computeDeckSynergies(trial, seriesMap);
      const extraSyn = syns.reduce(
        (sum, s) =>
          sum +
          (s.kind === "partner"
            ? s.tier >= 2
              ? 620
              : 340
            : s.tier > 0
              ? s.tier * 240
              : s.count * 22),
        0,
      );
      return basePower + extraSyn;
    }

    // Counter mode: reward class triangle advantage vs target coworker deck
    let counterBonus = 0;
    for (const c of trial) {
      const myGrp = getClassGroup(c.classes[0] ?? "brawler");
      if (myGrp === "strike") counterBonus += (counterGroups.get("arcane") ?? 0) * 190;
      if (myGrp === "arcane") counterBonus += (counterGroups.get("guard") ?? 0) * 190;
      if (myGrp === "guard") counterBonus += (counterGroups.get("strike") ?? 0) * 190;
    }
    return basePower + counterBonus;
  };

  const scored = [...ownedCards].sort((a, b) => {
    const pa = ownedMap.get(a.id)!;
    const pb = ownedMap.get(b.id)!;
    const va = (a.baseHp + a.baseAtk * 3.2 + a.baseSpd * 2.1) * starStatMultiplier(pa.stars);
    const vb = (b.baseHp + b.baseAtk * 3.2 + b.baseSpd * 2.1) * starStatMultiplier(pb.stars);
    return vb - va;
  });

  const isLegalAdd = (pick: DeckCard[], cand: DeckCard): boolean => {
    if (pick.some((p) => p.id === cand.id)) return false;
    const candKey = getCardCharacterKey(cand);
    if (pick.some((p) => getCardCharacterKey(p) === candKey)) return false;
    if (cand.rarity === "UR" && pick.filter((p) => p.rarity === "UR").length >= MAX_UR_PER_DECK) return false;
    return true;
  };

  const findLegalFallback = (): DeckCard[] | null => {
    const sortedCheap = [...ownedCards].sort((a, b) => a.cost - b.cost || (a.rarity === "UR" ? 1 : 0));
    const pick: DeckCard[] = [];
    for (const c of sortedCheap) {
      if (pick.length >= DECK_SIZE) break;
      if (isLegalAdd(pick, c)) pick.push(c);
    }
    if (pick.length < DECK_SIZE) return null;
    if (pick.reduce((s, c) => s + c.cost, 0) > MAX_DECK_COST) return null;
    return pick;
  };

  const fallback = findLegalFallback();
  if (!fallback) return null;

  let bestPick: DeckCard[] = fallback;
  let bestScore = scoreTrial(fallback);

  const anchors = scored.slice(0, Math.min(14, scored.length));
  for (let idx = 0; idx < anchors.length; idx++) {
    const pick: DeckCard[] = [anchors[idx]];
    let usedCost = anchors[idx].cost;

    while (pick.length < DECK_SIZE) {
      const slotsLeft = DECK_SIZE - pick.length;
      const remainingPool = scored.filter((c) => isLegalAdd(pick, c));
      if (remainingPool.length < slotsLeft) break;

      const cheapestRest = [...remainingPool]
        .sort((a, b) => a.cost - b.cost)
        .slice(0, Math.max(0, slotsLeft - 1))
        .reduce((s, c) => s + c.cost, 0);
      const maxAllowedForThisSlot = MAX_DECK_COST - usedCost - cheapestRest;

      let candidateBest: DeckCard | null = null;
      let candidateBestValue = -1;

      for (const cand of remainingPool) {
        if (cand.cost > maxAllowedForThisSlot) continue;
        const val = scoreTrial([...pick, cand]);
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
      const totalVal = scoreTrial(pick);
      if (totalVal > bestScore) {
        bestScore = totalVal;
        bestPick = pick;
      }
    }
  }

  return [...bestPick].sort((a, b) => slotPriority(a) - slotPriority(b));
}

export function buildSparringOpponents(allCards: readonly DeckCard[]): SparringOpponent[] {
  if (allCards.length < 15) return [];

  const byCost = (cost: number) => allCards.filter((c) => c.cost === cost);
  const pickUnique = (pools: DeckCard[][]): DeckCard[] => {
    const chosen: DeckCard[] = [];
    const canAdd = (c: DeckCard) => {
      if (chosen.some((x) => x.id === c.id)) return false;
      if (chosen.some((x) => getCardCharacterKey(x) === getCardCharacterKey(c))) return false;
      if (c.rarity === "UR" && chosen.some((x) => x.rarity === "UR")) return false;
      return true;
    };
    for (const pool of pools) {
      const found = pool.find(canAdd);
      if (found) chosen.push(found);
    }
    for (const c of allCards) {
      if (chosen.length >= DECK_SIZE) break;
      if (canAdd(c) && chosen.reduce((s, x) => s + x.cost, 0) + c.cost <= MAX_DECK_COST) {
        chosen.push(c);
      }
    }
    return chosen.slice(0, DECK_SIZE).sort((a, b) => slotPriority(a) - slotPriority(b));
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
    recordsProgress: boolean,
    cards: DeckCard[],
    stars: number,
  ): SparringOpponent => ({
    id,
    name,
    badge,
    description,
    recordsProgress,
    slots: cards.map((card) => ({ card, stars, hasFoil: stars >= 3 && card.rarity === "SSR" })),
    totalCost: cards.reduce((s, c) => s + c.cost, 0),
  });

  return [
    toOpponent(
      "bot-rookie",
      "아케이드 입문 교관",
      "연습 전용 · 미기록",
      "11코스트 기본 진형 · 순수 스킬 연계 연습(미션·피드 미반영)",
      false,
      rookieCards,
      1,
    ),
    toOpponent(
      "bot-veteran",
      "전술 시뮬레이터 α",
      "연습 전용 · 미기록",
      "14코스트 전술 진형 · 도발·점사 카운터 훈련(미션·피드 미반영)",
      false,
      veteranCards,
      2,
    ),
    toOpponent(
      "bot-champion",
      "올스타 그랜드마스터",
      "15코 정예 스파링",
      "15코스트 UR 신화 에이스 정예 진형 · 일일 미션 인정",
      true,
      champCards,
      3,
    ),
  ];
}
