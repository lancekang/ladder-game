/**
 * Interactive 5v5 Turn-Based Command Battle State Machine & Deterministic Replay Engine.
 * Fixes all 6 phantom/mismatched combat mechanics:
 *  - `demonslayer`/`sao` breath bonus slash on crit
 *  - `opm`/`sds` backline ultimate damage amplification
 *  - `swordsman` double-hit chance & `brawler` shock bonus damage
 *  - `support` round-start heal (6%/11%) + shield boost (3%/6%)
 *  - Distinct ultimates for `giant_slayer`, `flash_assassin`, `copy_counter`, `titan_rampage`
 *  - Synced EP gains (+28/+36) & taunt duration descriptions
 */
import { accessoryStatMultiplier, starStatMultiplier } from "./economy";
import { executeUltimateSkill, getUltimateTargetRule } from "./skills-registry";
import { CLASS_META, computeDeckSynergies, getCardCharacterKey, hasClassAdvantage } from "./synergy";
import {
  type AccessoryEffectKey,
  type ActionImpact,
  type ActiveSynergy,
  BASIC_EP_GAIN,
  type BattleAnimationEvent,
  type BattleFighter,
  type BattleReplayPayload,
  type CardClass,
  type CutInBanner,
  DECK_SIZE,
  type DeckCard,
  type DeckSeries,
  type DeckSlotEntry,
  type EquippedAccessoryEntry,
  INITIAL_TEAM_SP,
  type InteractiveBattleState,
  MAX_FIGHTER_EP,
  MAX_TEAM_SP,
  MAX_UNDYING_LEGACY_PER_TEAM,
  type MoveDescriptor,
  type MoveType,
  TACTICAL_EP_GAIN,
  type TeamSide,
  type VfxKind,
} from "./types";

function stepPrng(state: number): [number, number] {
  const next = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(next ^ (next >>> 15), 1 | next);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const val = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return [val, next];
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

    const teamCharKeys = new Set(entries.slice(0, DECK_SIZE).map((e) => getCardCharacterKey(e.card)));
    const teamSeriesCounts = new Map<string, number>();
    for (const e of entries.slice(0, DECK_SIZE)) {
      teamSeriesCounts.set(e.card.seriesId, (teamSeriesCounts.get(e.card.seriesId) ?? 0) + 1);
    }

    return entries.slice(0, DECK_SIZE).map((entry, slot) => {
      const c = entry.card;
      const charKey = getCardCharacterKey(c);
      const pKeys = c.partnerKeys ?? [];
      const partnerMatchCount = pKeys.filter((pk) => pk !== charKey && teamCharKeys.has(pk)).length;
      const hasSameWorldAlly = (teamSeriesCounts.get(c.seriesId) ?? 0) >= 2;
      const fusionBaseBonus = partnerMatchCount === 0 && c.skillKey === "fusion_resonance" && hasSameWorldAlly ? 0.08 : 0;
      const partnerStatBonus = partnerMatchCount >= 2 ? 0.24 : partnerMatchCount === 1 ? 0.12 : fusionBaseBonus;
      const mult = starStatMultiplier(entry.stars);
      const effKey = seriesMap.get(c.seriesId)?.synergyKey || c.seriesId;
      const ownSyn = synTier(syns, "series", c.seriesId);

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
        partnerStatBonus +
        accAtkPct +
        (slot >= 3 ? accBackAtk : 0);
      const spdMult =
        1 +
        (tacticianTier ? [0, 0.1, 0.18, 0.28][tacticianTier] : 0) +
        (naruto ? [0, 0.12, 0.22, 0.35][naruto] : 0) +
        (ds ? [0, 0.1, 0.18, 0.28][ds] : 0) +
        (solo ? [0, 0.1, 0.18, 0.28][solo] : 0) +
        (partnerMatchCount >= 2 ? 0.24 : partnerMatchCount === 1 ? 0.12 : 0) +
        accSpdPct;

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
      if (partnerMatchCount >= 2) shield += Math.round(maxHp * 0.2);

      const frierenEp = frieren ? [0, 15, 25, 40][frieren] : 0;
      const partnerEp = partnerMatchCount >= 2 ? 45 : partnerMatchCount === 1 ? 25 : fusionBaseBonus > 0 ? 15 : 0;
      const finalExpEp = c.skillKey === "final_explosion" ? 15 : 0;
      const startEp = Math.min(
        95,
        (c.skillKey === "late_one_punch" ? 15 : naruto > 0 || casterTier > 0 ? 50 : 35) +
          frierenEp +
          partnerEp +
          finalExpEp +
          accStartEp,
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
        (naruto ? [0, 0.1, 0.16, 0.24][naruto] : 0) +
        (c.skillKey === "copy_counter" ? 0.18 : 0) +
        (c.skillKey === "ultra_instinct" ? 0.28 : 0) +
        accDodge;
      const lifesteal =
        (berserk ? [0, 0.12, 0.2, 0.3][berserk] : 0) + (csm ? [0, 0.14, 0.22, 0.32][csm] : 0) + accLifesteal;
      let dmgReduction = slot <= 1 && vanguardTier ? [0, 0.08, 0.14, 0.2][vanguardTier] : 0;
      if (slot <= 1 && opm) dmgReduction += [0, 0.1, 0.18, 0.26][opm];
      if (slot <= 1 && accFrontRed > 0) dmgReduction += accFrontRed;
      if (fma > 0) dmgReduction += [0, 0.08, 0.14, 0.22][fma];

      // Fix: swordsman class synergy now contributes double-hit chance
      const doubleHitChance = Math.min(
        0.65,
        (onepiece ? [0, 0.14, 0.24, 0.36][onepiece] : 0) +
          (swordsmanTier ? [0, 0.12, 0.22, 0.34][swordsmanTier] : 0),
      );

      // Fix: opm/sds synergy now boosts backline (slot >= 2) ultimate damage
      const backlineUltBonus = slot >= 2 && opm ? [0, 0.14, 0.24, 0.38][opm] : 0;

      // Fix: giant_slayer naturally excels against high-HP targets
      const highHpBonus = (aot ? [0, 0.15, 0.28, 0.42][aot] : 0) + (c.skillKey === "giant_slayer" ? 0.2 : 0);

      return {
        uid: `${side}-${slot}`,
        side,
        slot,
        cardId: c.id,
        characterKey: charKey,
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
        formTag: c.formTag ?? null,
        auraHue: c.auraHue ?? null,
        portraitCrop: c.portraitCrop ?? null,
        partnerKeys: [...pKeys],
        partnerMatchCount,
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
        counterStanceTurns: 0,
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
        doubleHitChance,
        highHpBonus,
        bleachTier: bleach,
        dbGrowth: db ? [0, 0.06, 0.1, 0.16][db] : 0,
        shadowMonarchTier: solo,
        breathSlashTier: ds,
        brawlerShockTier: brawlerTier,
        ultPowerMult: 1 + accUltPct + backlineUltBonus,
        totalDamageDealt: 0,
      };
    });
  };

  const attTeam = buildTeam(attackerEntries, "attacker", attackerSynergies, attackerAccessories);
  const defTeam = buildTeam(defenderEntries, "defender", defenderSynergies, defenderAccessories);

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
    `전투 팁: 일반 공격으로 전술 포인트(+1 SP · +${BASIC_EP_GAIN} EP)를 모으고, 핵심 타이밍에 전술기(-1 SP · +${TACTICAL_EP_GAIN} EP)와 필살기(100 EP)를 터뜨리세요!`,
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
    recordedActions: [],
    undyingLegacyUsedAtt: 0,
    undyingLegacyUsedDef: 0,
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
      tag: `기본기 · +${BASIC_EP_GAIN} EP`,
      costLabel: "+1 SP 회복",
      description: `단일 적을 타격(105%)하고 팀 전술 포인트(+1 SP)와 필살기 게이지(+${BASIC_EP_GAIN} EP)를 충전합니다.`,
      usable: true,
      targetSide: "enemy",
      aoeMode: "single",
    },
    {
      type: "tactical",
      name: clsMeta.tacticalName,
      tag: `${clsMeta.emoji} ${clsMeta.label} 전술 · +${TACTICAL_EP_GAIN} EP`,
      costLabel: "1 SP 소모",
      description: clsMeta.tacticalDesc,
      usable: !silenced && sp >= 1,
      reason: silenced ? "침묵 상태" : sp < 1 ? "SP 부족" : undefined,
      targetSide: actor.primaryClass === "support" ? "ally" : actor.primaryClass === "vanguard" ? "self" : "enemy",
      aoeMode: actor.primaryClass === "caster" || actor.primaryClass === "brawler" ? "blast3" : "single",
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

  if (candidates[0].side === actor.side) {
    const lowest = [...candidates].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    return { moveType: chosenType, targetUid: lowest.uid };
  }

  const scored = [...candidates].sort((a, b) => {
    const score = (e: BattleFighter) => {
      let s = 0;
      if (e.hp <= actor.atk * 1.35) s += 60;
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

  const fighters: BattleFighter[] = prev.fighters.map((f) => ({ ...f, classes: [...f.classes] }));
  let rng = prev.rngState;
  const rand = () => {
    const [val, next] = stepPrng(rng);
    rng = next;
    return val;
  };

  let legacyAtt = prev.undyingLegacyUsedAtt;
  let legacyDef = prev.undyingLegacyUsedDef;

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
    actor.ep = Math.min(MAX_FIGHTER_EP, actor.ep + BASIC_EP_GAIN);
  } else if (actualType === "tactical") {
    adjustSp(actor.side, -1);
    actor.ep = Math.min(MAX_FIGHTER_EP, actor.ep + TACTICAL_EP_GAIN);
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
    pushNote(`기본 공격으로 팀 전술 포인트(+1 SP → 현재 ${actor.side === "attacker" ? attSp : defSp} SP)와 필살기 게이지(+${BASIC_EP_GAIN} EP)를 충전했습니다.`);
  } else if (actualType === "tactical") {
    pushNote(`팀 전술 포인트 1개를 소모해 [${CLASS_META[actor.primaryClass].label}] 클래스 전술기를 구사했습니다. (필살기 게이지 +${TACTICAL_EP_GAIN} EP)`);
  } else {
    pushNote(`100 EP 완충 필살기 발동: ${actor.skillDesc}`);
  }

  const applyDamage = (
    attacker: BattleFighter,
    target: BattleFighter,
    rawDmg: number,
    opts: {
      ignoreShield?: boolean;
      halfIgnoreShield?: boolean;
      extraCrit?: number;
      vfx?: VfxKind;
      isCounter?: boolean;
      shockBonus?: boolean;
    } = {},
  ): ActionImpact => {
    const vfx = opts.vfx ?? vfxForClass(attacker.primaryClass);
    if (!target.alive) return { uid: target.uid, vfx };

    const effectiveDodge = Math.min(0.65, target.dodgeChance + (target.counterStanceTurns > 0 ? 0.18 : 0));
    if (!opts.isCounter && effectiveDodge > 0 && rand() < effectiveDodge) {
      target.dodgeChance = Math.max(
        target.skillKey === "ultra_instinct" ? 0.16 : 0.04,
        target.dodgeChance * (target.skillKey === "ultra_instinct" ? 0.8 : 0.55),
      );
      if (target.skillKey === "ultra_instinct" && target.silencedTurns <= 0 && attacker.alive) {
        const uiImp = applyDamage(target, attacker, target.atk * 0.88, {
          halfIgnoreShield: true,
          vfx: "slash",
          isCounter: true,
        });
        target.ep = Math.min(MAX_FIGHTER_EP, target.ep + 18);
        impacts.push({ ...uiImp, statusTag: "극의 반격!" });
        pushNote(`✨ 극의 자동 반격: [${target.name}]이(가) 공격을 흘려내며 즉시 ${uiImp.damage ?? 0} 반격 피해(+18 EP)!`);
      } else {
        pushNote(`민첩 회피: [${target.name}]이(가) 재빠른 몸놀림으로 공격을 흘려내 피해를 받지 않았습니다!`);
      }
      return { uid: target.uid, vfx, dodged: true, damage: 0 };
    }

    if (target.barriers > 0 && !opts.ignoreShield && !attacker.armorPen) {
      target.barriers -= 1;
      pushNote(`절대 배리어 방어: [${target.name}]의 무효화 배리어가 직격탄을 완전히 막아냈습니다! (남은 배리어 ${target.barriers}회)`);
      return { uid: target.uid, vfx: "shield", blocked: true, damage: 0, statusTag: "배리어 방어!" };
    }

    let dmg = rawDmg;

    const weakness = hasClassAdvantage(attacker.primaryClass, target.primaryClass);
    if (weakness) {
      dmg *= 1.25;
      if (!opts.isCounter) {
        pushNote(`상성 우위(+25%): [${CLASS_META[attacker.primaryClass].label}] 클래스는 [${CLASS_META[target.primaryClass].label}]에게 약점 추가 피해를 입힙니다.`);
      }
    }

    if (attacker.skillKey === "final_explosion" && attacker.hp <= attacker.maxHp * 0.7) {
      dmg *= 1.15;
    }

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

    // Fix: Brawler synergy shock bonus damage
    if (opts.shockBonus && attacker.brawlerShockTier > 0 && !opts.isCounter) {
      const shockRatio = [0, 0.04, 0.07, 0.11][attacker.brawlerShockTier];
      const shockDmg = Math.min(attacker.atk * 0.35, target.maxHp * shockRatio);
      dmg += shockDmg;
      pushNote(`무투 충격파: [${attacker.name}]의 강타가 적 내부에 +${Math.round(shockDmg)} 충격 추가 피해를 남겼습니다!`);
    }

    let crit = false;
    if (rand() < Math.min(0.95, attacker.critChance + (opts.extraCrit ?? 0))) {
      crit = true;
      dmg *= attacker.critMult;
      // Fix: demonslayer / sao breath bonus slash on critical hit
      if (attacker.breathSlashTier > 0 && !opts.isCounter) {
        const extraRatio = [0, 0.22, 0.34, 0.48][attacker.breathSlashTier];
        const bonusSlash = Math.round(attacker.atk * extraRatio);
        dmg += bonusSlash;
        pushNote(`호흡 연계 참격: 치명타 적중으로 [${attacker.name}]의 +${bonusSlash} 추가 참격이 작렬했습니다!`);
      }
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

    if (target.hp <= 0 && target.skillKey === "berserker_rage" && !target.undyingUsed) {
      target.hp = 1;
      target.undyingUsed = true;
      target.shield += Math.round(target.maxHp * 0.18);
      target.atk = Math.round(target.atk * 1.25);
      target.ep = MAX_FIGHTER_EP;
      statusTag = "불굴 각성!";
      pushNote(`🔥 불굴 패시브 발동! [${target.name}]이(가) 쓰러지지 않고 체력 1로 버텨내며 공격력 상승 + 필살기(100 EP)가 즉시 충전됩니다!`);
    }

    if (target.hp > 0 && target.hp <= target.maxHp * 0.52) {
      if (target.bleachTier > 0 && !target.awakened) {
        target.awakened = true;
        target.atk = Math.round(target.atk * (1 + [0, 0.18, 0.3, 0.45][target.bleachTier]));
        target.shield += Math.round(target.maxHp * 0.15);
        target.ep = Math.min(MAX_FIGHTER_EP, target.ep + 25);
        statusTag = statusTag ?? "각성!";
        pushNote(`🌙 위기 각성 시너지! [${target.name}]의 체력이 절반 이하가 되어 공격력·보호막과 EP(+25)가 급상승했습니다!`);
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
        pushNote(`🌑 처치 성장 시너지: 적 처치로 [${attacker.name}]의 공격력이 영구 상승했습니다!`);
      }
      pushNote(`💥 격파! [${target.name}] 전투불능 — 처치 보너스로 [${attacker.name}]의 필살기 게이지가 +24 EP 충전됩니다.`);

      const survivors = alliesOf(target.side);
      const aotTier = target.synergyKey === "aot" ? synTier(target.side, "series", target.seriesId) : 0;
      const legacyUsed = target.side === "attacker" ? legacyAtt : legacyDef;
      if ((target.skillKey === "undying_rider" || aotTier > 0) && survivors.length > 0 && legacyUsed < MAX_UNDYING_LEGACY_PER_TEAM) {
        if (target.side === "attacker") legacyAtt += 1;
        else legacyDef += 1;
        const boost = target.skillKey === "undying_rider" ? 0.22 : 0.1;
        survivors.forEach((s) => {
          s.atk = Math.round(s.atk * (1 + boost));
          s.ep = Math.min(MAX_FIGHTER_EP, s.ep + 20);
        });
        pushNote(`🚩 유산 계승 발동(${legacyUsed + 1}/${MAX_UNDYING_LEGACY_PER_TEAM}): 쓰러진 [${target.name}]의 결의가 남은 동료 공격력(+${Math.round(boost * 100)}%)과 EP(+20)를 깨웠습니다!`);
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

  const getBlastTargets = (center: BattleFighter): BattleFighter[] => {
    const sameSide = fighters.filter((f) => f.side === center.side && f.alive);
    return sameSide.filter((f) => Math.abs(f.slot - center.slot) <= 1);
  };

  /* ---------------- 1. BASIC ATTACK (+1 SP) ---------------- */
  if (actualType === "basic") {
    const triggeredDouble = actor.doubleHitChance > 0 && rand() < actor.doubleHitChance;
    const mult = triggeredDouble ? 1.42 : 1.05;
    if (triggeredDouble) {
      pushNote(`연속 참격 발동! [${actor.name}]이(가) 날카로운 2연타(142%)로 적을 베어냈습니다!`);
    }
    const imp = applyDamage(actor, primaryTarget, actor.atk * mult);
    impacts.push(imp);
    logText = `${actor.name}의 일반 공격(+1 SP) → ${primaryTarget.name} ${
      imp.blocked ? "배리어 방어!" : imp.dodged ? "회피!" : `${triggeredDouble ? "[연타] " : ""}${imp.weakness ? "[상성 우위] " : ""}${imp.crit ? "치명타 " : ""}${imp.damage ?? 0} 피해!`
    }`;
  }
  /* ---------------- 2. TACTICAL SKILL (-1 SP) ---------------- */
  else if (actualType === "tactical") {
    const cls = actor.primaryClass;
    const tacName = CLASS_META[cls].tacticalName;

    if (cls === "swordsman") {
      const triggeredDouble = actor.doubleHitChance > 0 && rand() < actor.doubleHitChance * 0.7;
      if (triggeredDouble) {
        pushNote(`연속 일섬 발동! [${actor.name}]의 검호 시너지가 추가 추격을 이어갔습니다!`);
      }
      const imp = applyDamage(actor, primaryTarget, actor.atk * (triggeredDouble ? 1.85 : 1.52), {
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
        impacts.push(
          applyDamage(actor, t, actor.atk * (isMain ? 1.4 : 0.62), {
            vfx: "impact",
            shockBonus: isMain,
          }),
        );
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
      pushNote(`도발 효과(다음 내 차례까지 1턴 유지): 적의 일반·단일 공격이 [${actor.name}]에게 강제로 집중되어 후열 딜러들을 보호합니다.`);
      logText = `${actor.name}의 [${tacName}]! 두꺼운 보호막(+${selfShield})과 도발 진형으로 아군 전열을 굳건히 지킵니다!`;
    } else if (cls === "tactician") {
      primaryTarget.vulnerableTurns = 2;
      const imp = applyDamage(actor, primaryTarget, actor.atk * 1.32, { halfIgnoreShield: true, vfx: "slash" });
      imp.statusTag = imp.statusTag ?? "취약 부여!";
      impacts.push(imp);
      pushNote(`취약 디버프 부여(2턴): [${primaryTarget.name}]이(가) 앞으로 받는 모든 피해가 +25% 증가합니다. 아군 에이스로 집중 공격하세요!`);
      logText = `${actor.name}의 [${tacName}]! 도발을 뚫고 ${primaryTarget.name}의 약점을 저격(${imp.damage ?? 0})해 [취약] 상태로 만들었습니다!`;
    } else {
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
      formTag: actor.formTag ?? null,
      auraHue: actor.auraHue ?? null,
      portraitCrop: actor.portraitCrop ?? null,
    };

    const res = executeUltimateSkill({
      actor,
      primaryTarget,
      allies: alliesOf(actor.side),
      foes: foesOf(actor.side),
      getBlastTargets,
      applyDamage,
      pushNote,
    });
    impacts.push(...res.impacts);
    logText = res.logText;
  }

  // Reactive counterattack check (Titan Rampage / Copy Counter / Counter Stance guaranteed!)
  if (
    primaryTarget.side !== actor.side &&
    primaryTarget.alive &&
    actor.alive &&
    primaryTarget.silencedTurns <= 0 &&
    (primaryTarget.counterStanceTurns > 0 ||
      primaryTarget.skillKey === "titan_rampage" ||
      (primaryTarget.skillKey === "copy_counter" && rand() < 0.45))
  ) {
    const isStance = primaryTarget.counterStanceTurns > 0;
    const cImp = applyDamage(primaryTarget, actor, primaryTarget.atk * (isStance ? 0.85 : 0.72), { isCounter: true });
    impacts.push({ ...cImp, statusTag: cImp.statusTag ?? (isStance ? "확정 반격!" : "반격!") });
    pushNote(`↩️ 카운터 발동: [${primaryTarget.name}]이(가) 공격을 받아넘기며 [${actor.name}]에게 즉시 ${cImp.damage ?? 0} 반격 피해를 입혔습니다!`);
    logText += ` (${primaryTarget.name} 반격 -${cImp.damage ?? 0}!)`;
  }

  // Tick down actor durations
  if (actor.tauntTurns > 0) actor.tauntTurns -= 1;
  if (actor.silencedTurns > 0) actor.silencedTurns -= 1;
  if (actor.vulnerableTurns > 0) actor.vulnerableTurns -= 1;
  if (actor.counterStanceTurns > 0) actor.counterStanceTurns -= 1;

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
    recordedActions: [...prev.recordedActions, { m: actualType, t: resolvedTargetUid }],
    undyingLegacyUsedAtt: legacyAtt,
    undyingLegacyUsedDef: legacyDef,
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

    // Round-start passives: Support class heal (6%/11%) + shield boost (3%/6%) & scaling synergy
    for (const side of ["attacker", "defender"] as const) {
      const aliveSide = fighters.filter((f) => f.side === side && f.alive);
      const syns = side === "attacker" ? checked.attackerSynergies : checked.defenderSynergies;
      const supTier = syns.find((s) => s.kind === "class" && s.key === "support")?.tier ?? 0;
      if (supTier > 0) {
        const healRatio = supTier >= 2 ? 0.11 : 0.06;
        const shieldRatio = supTier >= 2 ? 0.06 : 0.03;
        aliveSide.forEach((m) => {
          m.hp = Math.min(m.maxHp, m.hp + Math.round(m.maxHp * healRatio));
          m.shield += Math.round(m.maxHp * shieldRatio);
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

  return buildFinishedState(state, attAlive.length > 0);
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

/** Rebuilds the initial InteractiveBattleState from a persisted replay payload. */
export function buildInitialBattleFromReplay(
  replay: BattleReplayPayload,
  cardMap: ReadonlyMap<string, DeckCard>,
  seriesMap: ReadonlyMap<string, DeckSeries>,
  accessoriesMap: ReadonlyMap<string, import("./types").DeckAccessory>,
): InteractiveBattleState | null {
  const toEntries = (list: BattleReplayPayload["attackerSlots"]): DeckSlotEntry[] => {
    const out: DeckSlotEntry[] = [];
    for (const s of list) {
      const c = cardMap.get(s.id);
      if (!c) return [];
      out.push({ card: c, stars: s.stars, hasFoil: s.hasFoil });
    }
    return out;
  };
  const toAccs = (list: BattleReplayPayload["attackerAccs"]): EquippedAccessoryEntry[] => {
    const out: EquippedAccessoryEntry[] = [];
    for (const a of list) {
      const acc = accessoriesMap.get(a.id);
      if (acc) out.push({ accessory: acc, stars: a.stars });
    }
    return out;
  };

  const attEntries = toEntries(replay.attackerSlots);
  const defEntries = toEntries(replay.defenderSlots);
  if (attEntries.length !== DECK_SIZE || defEntries.length !== DECK_SIZE) return null;

  return createInteractiveBattle(
    attEntries,
    defEntries,
    seriesMap,
    replay.seed,
    replay.attackerLabel,
    replay.defenderLabel,
    toAccs(replay.attackerAccs),
    toAccs(replay.defenderAccs),
  );
}

/** Replays a full recorded action list instantaneously for skipping to the final result. */
export function fastForwardReplay(
  initial: InteractiveBattleState,
  actions: BattleReplayPayload["actions"],
): InteractiveBattleState {
  let cur = initial;
  for (const act of actions) {
    if (cur.finished) break;
    cur = executeBattleAction(cur, act.m, act.t);
  }
  return cur.finished ? cur : autoFinishBattle(cur);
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
