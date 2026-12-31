/**
 * All 20 `skill_key` ultimate definitions, target rules, and unique combat executions.
 * Zero copyrighted names live here — all mechanics operate purely on generic identifiers.
 */
import {
  type ActionImpact,
  type BattleFighter,
  MAX_FIGHTER_EP,
  type VfxKind,
} from "./types";

export const ALL_SKILL_KEYS = [
  "healing_blossom",
  "iron_fortress",
  "flash_assassin",
  "meteor_aoe",
  "quirk_erase",
  "copy_counter",
  "resonance_strike",
  "shadow_summon",
  "giant_slayer",
  "decay_erosion",
  "undying_rider",
  "eight_gates_burst",
  "berserker_rage",
  "titan_rampage",
  "malevolent_cleave",
  "plus_ultra_smash",
  "super_awakening",
  "infinity_barrier",
  "conqueror_haki",
  "late_one_punch",
  "ultra_instinct",
  "fusion_resonance",
  "final_explosion",
] as const;

export function getUltimateTargetRule(skillKey: string): {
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
  if (
    skillKey === "infinity_barrier" ||
    skillKey === "malevolent_cleave" ||
    skillKey === "conqueror_haki" ||
    skillKey === "final_explosion"
  ) {
    return { targetSide: "enemy", aoeMode: "all", ignoreTaunt: true };
  }
  if (
    skillKey === "meteor_aoe" ||
    skillKey === "resonance_strike" ||
    skillKey === "titan_rampage" ||
    skillKey === "fusion_resonance"
  ) {
    return { targetSide: "enemy", aoeMode: "blast3", ignoreTaunt: skillKey !== "titan_rampage" };
  }
  if (
    skillKey === "flash_assassin" ||
    skillKey === "quirk_erase" ||
    skillKey === "giant_slayer" ||
    skillKey === "ultra_instinct"
  ) {
    return { targetSide: "enemy", aoeMode: "single", ignoreTaunt: true };
  }
  return { targetSide: "enemy", aoeMode: "single" };
}

export interface UltimateExecutionContext {
  actor: BattleFighter;
  primaryTarget: BattleFighter;
  allies: BattleFighter[];
  foes: BattleFighter[];
  getBlastTargets: (center: BattleFighter) => BattleFighter[];
  applyDamage: (
    attacker: BattleFighter,
    target: BattleFighter,
    rawDmg: number,
    opts?: {
      ignoreShield?: boolean;
      halfIgnoreShield?: boolean;
      extraCrit?: number;
      vfx?: VfxKind;
      isCounter?: boolean;
      shockBonus?: boolean;
    },
  ) => ActionImpact;
  pushNote: (msg: string) => void;
}

export function executeUltimateSkill(ctx: UltimateExecutionContext): {
  impacts: ActionImpact[];
  logText: string;
} {
  const { actor, primaryTarget, allies, foes, getBlastTargets, applyDamage, pushNote } = ctx;
  const impacts: ActionImpact[] = [];
  const scale = (actor.skillParam / 100) * actor.ultPowerMult;
  const sk = actor.skillKey;
  const hasShock = actor.brawlerShockTier > 0;

  if (sk === "ultra_instinct") {
    actor.dodgeChance = Math.min(0.45, Math.max(actor.dodgeChance, 0.32));
    actor.barriers = Math.min(3, actor.barriers + 1);
    actor.counterStanceTurns = Math.max(actor.counterStanceTurns, 2);
    const imp = applyDamage(actor, primaryTarget, actor.atk * 2.45 * (scale / 1.3), {
      ignoreShield: true,
      extraCrit: 0.4,
      vfx: "slash",
      shockBonus: hasShock,
    });
    imp.statusTag = imp.statusTag ?? "극의 일섬!";
    impacts.push(imp);
    impacts.push({ uid: actor.uid, vfx: "shield", statusTag: "자동 회피·반격" });
    pushNote(`극의 태세: [${actor.name}]이(가) 회피 집중(32%)과 절대 배리어 1회를 재충전하고, 적 회피 시 자동 반격합니다.`);
    return {
      impacts,
      logText: `✨ ${actor.name} 극의 필살기 [${actor.skillName}]!! 방어를 무시하며 ${primaryTarget.name}에게 ${imp.damage ?? 0} 무결의 일격!`,
    };
  }

  if (sk === "fusion_resonance") {
    const blast = getBlastTargets(primaryTarget);
    const resMult = 1 + actor.partnerMatchCount * 0.14;
    for (const e of blast) {
      const isMain = e.uid === primaryTarget.uid;
      impacts.push(
        applyDamage(actor, e, actor.atk * (isMain ? 2.35 : 0.85) * resMult * (scale / 1.28), {
          halfIgnoreShield: isMain,
          extraCrit: isMain ? 0.34 : 0.12,
          vfx: isMain ? "blast" : "impact",
          shockBonus: hasShock && isMain,
        }),
      );
    }
    if (actor.partnerKeys.length > 0) {
      for (const ally of allies) {
        if (ally.uid !== actor.uid && actor.partnerKeys.includes(ally.characterKey)) {
          ally.ep = Math.min(MAX_FIGHTER_EP, ally.ep + 15);
          impacts.push({ uid: ally.uid, vfx: "heal", statusTag: "공명 +15 EP" });
        }
      }
    }
    const sum = impacts.reduce((s, x) => s + (x.damage ?? 0), 0);
    pushNote(
      actor.partnerMatchCount > 0
        ? `합체 공명 x${actor.partnerMatchCount}: 동료와의 공명으로 위력이 +${actor.partnerMatchCount * 14}% 증폭되고 파트너에게 +15 EP를 전달했습니다!`
        : `합체 연격: 도발을 무시하고 중심 표적과 양옆 인접 적에게 합체 에너지를 연쇄 방출했습니다.`,
    );
    return {
      impacts,
      logText: `🔗 ${actor.name} 합체 필살기 [${actor.skillName}]!! ${blast.length}명에게 합계 ${sum} 공명 연격!`,
    };
  }

  if (sk === "final_explosion") {
    const burn = Math.max(0, Math.min(actor.hp - 1, Math.round(actor.hp * 0.22)));
    actor.hp = Math.max(1, actor.hp - burn);
    for (const e of foes) {
      impacts.push(
        applyDamage(actor, e, (actor.atk * 1.58 + burn * 1.15) * (scale / 1.28), {
          ignoreShield: true,
          extraCrit: 0.2,
          vfx: "blast",
          shockBonus: hasShock,
        }),
      );
    }
    const sum = impacts.reduce((s, x) => s + (x.damage ?? 0), 0);
    pushNote(`결사의 연소: [${actor.name}]이(가) 체력 ${burn}을 태워 보호막을 무시하는 광역 초폭발을 일으켰습니다!`);
    return {
      impacts,
      logText: `🔥 ${actor.name} 결사기 [${actor.skillName}]!! 체력 ${burn} 소모로 적 전체에 합계 ${sum} 초폭발 피해!`,
    };
  }

  if (sk === "late_one_punch") {
    const imp = applyDamage(actor, primaryTarget, actor.atk * 3.45 * (scale / 1.4), {
      ignoreShield: true,
      extraCrit: 0.5,
      vfx: "impact",
      shockBonus: hasShock,
    });
    impacts.push(imp);
    return {
      impacts,
      logText: `💥 ${actor.name} 필살기 [${actor.skillName}]!! ${primaryTarget.name}에게 ${imp.damage ?? 0} 규격 외 일격!!`,
    };
  }

  if (sk === "infinity_barrier" || sk === "malevolent_cleave" || sk === "conqueror_haki") {
    if (sk === "infinity_barrier") actor.barriers = Math.min(3, actor.barriers + 1);
    for (const e of foes) {
      const bleed = sk === "malevolent_cleave" ? e.maxHp * 0.08 : 0;
      const execBonus = sk === "conqueror_haki" && e.hp <= e.maxHp * 0.4 ? 1.35 : 1;
      impacts.push(
        applyDamage(actor, e, (actor.atk * 1.32 * (scale / 1.2) + bleed) * execBonus, {
          ignoreShield: sk === "infinity_barrier",
          vfx: sk === "malevolent_cleave" ? "slash" : "blast",
          shockBonus: hasShock,
        }),
      );
    }
    const sum = impacts.reduce((s, x) => s + (x.damage ?? 0), 0);
    return {
      impacts,
      logText: `🌟 ${actor.name} 필살기 [${actor.skillName}]! 적 전체에 합계 ${sum} 초광역 폭격!`,
    };
  }

  if (sk === "healing_blossom") {
    for (const a of allies) {
      const h = Math.round(a.maxHp * 0.28 + actor.atk * 0.9);
      a.hp = Math.min(a.maxHp, a.hp + h);
      a.vulnerableTurns = 0;
      a.silencedTurns = 0;
      impacts.push({ uid: a.uid, vfx: "heal", heal: h });
    }
    return {
      impacts,
      logText: `🌸 ${actor.name} 필살기 [${actor.skillName}]! 아군 전원 대량 치유 및 상태이상 정화!`,
    };
  }

  if (sk === "iron_fortress" || sk === "shadow_summon" || sk === "undying_rider") {
    for (const a of allies) {
      const sh = Math.round(a.maxHp * 0.26);
      a.shield += sh;
      a.atk = Math.round(a.atk * 1.15);
      impacts.push({ uid: a.uid, vfx: "shield", shieldGain: sh, statusTag: "결계·공격↑" });
    }
    if (sk === "iron_fortress") actor.tauntTurns = 2;
    return {
      impacts,
      logText: `🛡️ ${actor.name} 필살기 [${actor.skillName}]! 아군 전원 결계 보호막 및 공격력 상승!`,
    };
  }

  if (sk === "meteor_aoe" || sk === "resonance_strike") {
    const blast = getBlastTargets(primaryTarget);
    for (const e of blast) {
      impacts.push(
        applyDamage(actor, e, actor.atk * 1.56 * (scale / 1.15), {
          vfx: "blast",
          shockBonus: hasShock,
        }),
      );
    }
    const sum = impacts.reduce((s, x) => s + (x.damage ?? 0), 0);
    return {
      impacts,
      logText: `☄️ ${actor.name} 필살기 [${actor.skillName}]! ${blast.length}명에게 합계 ${sum} 연쇄 폭격!`,
    };
  }

  if (sk === "quirk_erase") {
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
    return {
      impacts,
      logText: `🔇 ${actor.name} 필살기 [${actor.skillName}]! ${primaryTarget.name}의 능력을 말소하고 ${imp.damage ?? 0} 피해!`,
    };
  }

  if (sk === "decay_erosion") {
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
    return {
      impacts,
      logText: `🖐️ ${actor.name} 필살기 [${actor.skillName}]! ${primaryTarget.name}의 방어를 흔적 없이 무너뜨리며 ${imp.damage ?? 0} 피해!`,
    };
  }

  // Distinct mechanics for the 4 previously generic ultimates:
  if (sk === "giant_slayer") {
    const hpRatioBonus = (primaryTarget.hp / Math.max(1, primaryTarget.maxHp)) * 0.45;
    const tankBonus = primaryTarget.maxHp > actor.maxHp ? 0.25 : 0;
    const raw = actor.atk * (2.15 + hpRatioBonus + tankBonus) * (scale / 1.25);
    const imp = applyDamage(actor, primaryTarget, raw, {
      halfIgnoreShield: true,
      extraCrit: 0.38,
      vfx: "slash",
      shockBonus: hasShock,
    });
    imp.statusTag = imp.statusTag ?? "거인 사냥!";
    impacts.push(imp);
    pushNote(`거인 사냥 특효: [${primaryTarget.name}]의 높은 체력에 비례해 보호막 반감 관통 · 고치명타(+38%) 참격을 꽂았습니다!`);
    return {
      impacts,
      logText: `⚔️ ${actor.name} 필살기 [${actor.skillName}]! ${primaryTarget.name}의 거대한 체력을 꿰뚫는 ${imp.damage ?? 0} 일격!`,
    };
  }

  if (sk === "flash_assassin") {
    const backlineMult = primaryTarget.slot >= 2 ? 1.24 : 1.0;
    const execMult = primaryTarget.hp <= primaryTarget.maxHp * 0.5 ? 1.2 : 1.0;
    const raw = actor.atk * 2.1 * backlineMult * execMult * (scale / 1.25);
    const imp = applyDamage(actor, primaryTarget, raw, {
      halfIgnoreShield: true,
      extraCrit: 0.45,
      vfx: "slash",
      shockBonus: hasShock,
    });
    if (imp.ko) {
      actor.ep = Math.min(MAX_FIGHTER_EP, actor.ep + 20);
      pushNote(`암살 연쇄 환급: 적을 단번에 격파해 [${actor.name}]의 필살기 게이지가 추가로 +20 EP 충전됩니다!`);
    } else if (backlineMult > 1) {
      pushNote(`후열 암살 특효: 도발을 무시하고 적 후열 핵심 [${primaryTarget.name}]에게 +24% 암살 보너스를 적용했습니다!`);
    }
    imp.statusTag = imp.statusTag ?? (backlineMult > 1 ? "후열 암살!" : "급소 기습!");
    impacts.push(imp);
    return {
      impacts,
      logText: `⚡ ${actor.name} 필살기 [${actor.skillName}]! 도발을 뚫고 ${primaryTarget.name}에게 ${imp.crit ? "극한 치명타 " : ""}${imp.damage ?? 0} 암살!`,
    };
  }

  if (sk === "copy_counter") {
    const shieldGain = Math.round(actor.maxHp * 0.16);
    actor.shield += shieldGain;
    actor.counterStanceTurns = 2;
    const imp = applyDamage(actor, primaryTarget, actor.atk * 2.15 * (scale / 1.25), {
      halfIgnoreShield: true,
      extraCrit: 0.3,
      vfx: actor.primaryClass === "swordsman" ? "slash" : "impact",
      shockBonus: hasShock,
    });
    imp.statusTag = imp.statusTag ?? "간파 반격!";
    impacts.push(imp);
    impacts.push({ uid: actor.uid, vfx: "shield", shieldGain, statusTag: "반격태세!" });
    pushNote(`간파 반격태세(2턴): [${actor.name}]의 회피율이 +18% 상승하고, 피격 시 100% 확정 카운터 반격을 가합니다!`);
    return {
      impacts,
      logText: `🪞 ${actor.name} 필살기 [${actor.skillName}]! ${imp.damage ?? 0} 피해와 함께 보호막(+${shieldGain})·확정 반격 태세 돌입!`,
    };
  }

  if (sk === "titan_rampage") {
    const shieldGain = Math.round(actor.maxHp * 0.24);
    actor.shield += shieldGain;
    actor.tauntTurns = 2;
    const blast = getBlastTargets(primaryTarget);
    for (const e of blast) {
      const isMain = e.uid === primaryTarget.uid;
      const slamDmg = (actor.atk * 1.85 + actor.maxHp * 0.18) * (scale / 1.35) * (isMain ? 1 : 0.5);
      impacts.push(
        applyDamage(actor, e, slamDmg, {
          vfx: "impact",
          shockBonus: hasShock && isMain,
        }),
      );
    }
    impacts.push({ uid: actor.uid, vfx: "shield", shieldGain, statusTag: "거신 도발!" });
    const sum = impacts.reduce((s, x) => s + (x.damage ?? 0), 0);
    pushNote(`거신 맹공: 최대 체력 비례 강타 + 인접 적 여진 확산, 자가 보호막(+${shieldGain})과 도발로 반격 패시브를 유도합니다!`);
    return {
      impacts,
      logText: `🔥 ${actor.name} 필살기 [${actor.skillName}]! ${blast.length}명에게 합계 ${sum} 거신 강타 & 보호막 도발 전개!`,
    };
  }

  // Remaining hyper single-target finishers: super_awakening, berserker_rage, plus_ultra_smash, eight_gates_burst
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
    shockBonus: hasShock,
  });
  impacts.push(imp);
  return {
    impacts,
    logText: `⚡ ${actor.name} 필살기 [${actor.skillName}]!! ${primaryTarget.name}에게 ${imp.crit ? "극한 치명타 " : ""}${imp.damage ?? 0} 결정타!`,
  };
}
