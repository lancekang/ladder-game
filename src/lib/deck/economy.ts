/**
 * Economy constants, star/accessory progression multipliers, daily pickup rotation,
 * and monthly KST season tier helpers.
 */
import type {
  AccessoryEffectKey,
  CardRarity,
  DeckAccessory,
  DeckSeries,
  SeasonTierInfo,
} from "./types";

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

export const PREMIUM_PACK_RATE_SUMMARY =
  "1~2번째 R+ 보장(UR 1.6% / SSR 6.4% / SR 27% / R 65%) · 3번째 SR+ 확정(UR 3% / SSR 12% / SR 85%) · 포일 10%";

/** Meaningful card star breakthrough scaling: +5% per star (up to +20% at ★5). Synced with SQL power_score. */
export function starStatMultiplier(stars: number): number {
  const clamped = Math.max(1, Math.min(5, Math.round(stars || 1)));
  return 1 + (clamped - 1) * 0.05;
}

/** Accessory star scaling: +15% per star (up to +60% at ★5). Synced with SQL power_score. */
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

/** Deterministic KST daily 3-world pickup rotation synced 1:1 with SQL `claim_and_open_pack`. */
export function getDailyPickupSeries(series: readonly DeckSeries[], kstDate: string): DeckSeries[] {
  if (series.length === 0) return [];
  const sorted = [...series].sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
  const baseUtc = Date.UTC(2026, 0, 1);
  const [y, m, d] = kstDate.split("-").map(Number);
  const todayUtc = Date.UTC(y || 2026, (m || 1) - 1, d || 1);
  const dayIdx = Math.max(0, Math.floor((todayUtc - baseUtc) / 86_400_000));
  const len = sorted.length;
  const count = Math.min(3, len);
  const picked: DeckSeries[] = [];
  for (let i = 0; i < count; i++) {
    picked.push(sorted[(dayIdx * 3 + i) % len]);
  }
  return picked;
}

export function formatKstSeasonLabel(kstDate: string): string {
  const [y, m] = kstDate.split("-").map(Number);
  return `${y || 2026}년 ${m || 1}월 시즌`;
}

export function getArenaSeasonTier(rating: number): SeasonTierInfo {
  if (rating >= 1300) {
    return {
      id: "grandmaster",
      label: "그랜드마스터",
      emoji: "👑",
      minRating: 1300,
      badgeClass: "border-hot bg-hot text-hot-foreground",
    };
  }
  if (rating >= 1200) {
    return {
      id: "diamond",
      label: "다이아몬드",
      emoji: "💠",
      minRating: 1200,
      badgeClass: "border-primary-line bg-primary-soft text-primary",
    };
  }
  if (rating >= 1100) {
    return {
      id: "platinum",
      label: "플래티넘",
      emoji: "🏆",
      minRating: 1100,
      badgeClass: "border-success-line bg-success-soft text-success",
    };
  }
  if (rating >= 1020) {
    return {
      id: "gold",
      label: "골드",
      emoji: "🥇",
      minRating: 1020,
      badgeClass: "border-warn-line bg-warn-soft text-warn-ink",
    };
  }
  if (rating >= 950) {
    return {
      id: "silver",
      label: "실버",
      emoji: "🥈",
      minRating: 950,
      badgeClass: "border-control bg-secondary text-secondary-foreground",
    };
  }
  return {
    id: "bronze",
    label: "브론즈",
    emoji: "🥉",
    minRating: 0,
    badgeClass: "border-border bg-well text-subtle",
  };
}
