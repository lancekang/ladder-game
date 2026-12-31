/**
 * Shared TypeScript types and immutable game-rule constants for All-Star Deck Arena.
 * Zero copyrighted series or character names live in this module.
 */

export type CardRarity = "UR" | "SSR" | "SR" | "R" | "N";
export type SynthesisSourceRarity = Exclude<CardRarity, "UR">;
export type PortraitCrop = "close" | "hero" | "upper" | "wide";
export type CardClass = "swordsman" | "brawler" | "caster" | "vanguard" | "tactician" | "support";
export type ClassGroup = "strike" | "arcane" | "guard";
export type DeckPresetSlot = 1 | 2 | 3;
export type RecommenderMode = "balanced" | "synergy" | "counter";

export interface SynthesisRecipe {
  sourceRarity: SynthesisSourceRarity;
  targetRarity: CardRarity;
  requiredCount: number;
  label: string;
}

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

export interface DeckCard {
  id: string;
  seriesId: string;
  characterKey?: string;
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
  formTag?: string | null;
  auraHue?: number | null;
  portraitCrop?: PortraitCrop | null;
  partnerKeys?: string[];
}

export interface OwnedCardProgress {
  cardId: string;
  quantity: number;
  stars: number;
  hasFoil: boolean;
  obtainedAt?: string | null;
}

export interface DeckSlotEntry {
  card: DeckCard;
  stars: number;
  hasFoil: boolean;
}

export interface UserDeckPreset {
  presetSlot: DeckPresetSlot;
  deckName: string;
  slotCardIds: string[];
  equippedAccessoryIds: string[];
  totalCost: number;
  powerScore: number;
  updatedAt: string;
}

export interface ActiveSynergy {
  kind: "series" | "class" | "partner";
  key: string;
  label: string;
  emblem: string;
  count: number;
  tier: number;
  nextThreshold: number | null;
  description: string;
  accentHue?: number;
}

export interface DeckValidationResult {
  ok: boolean;
  errorReason: string | null;
  usedCost: number;
  urCount: number;
  duplicateCardIds: string[];
  duplicateCharacterKeys: string[];
}

export interface SparringOpponent {
  id: string;
  name: string;
  badge: string;
  description: string;
  recordsProgress: boolean;
  slots: DeckSlotEntry[];
  totalCost: number;
}

export interface SeasonTierInfo {
  id: "grandmaster" | "diamond" | "platinum" | "gold" | "silver" | "bronze";
  label: string;
  emoji: string;
  minRating: number;
  badgeClass: string;
}

export type TeamSide = "attacker" | "defender";
export type MoveType = "basic" | "tactical" | "ultimate";
export type VfxKind = "slash" | "impact" | "blast" | "heal" | "shield";

export interface BattleFighter {
  uid: string;
  side: TeamSide;
  slot: number;
  cardId: string;
  characterKey: string;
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
  formTag?: string | null;
  auraHue?: number | null;
  portraitCrop?: PortraitCrop | null;
  partnerKeys: string[];
  partnerMatchCount: number;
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
  ep: number;
  shield: number;
  barriers: number;
  tauntTurns: number;
  silencedTurns: number;
  vulnerableTurns: number;
  counterStanceTurns: number;
  undyingUsed: boolean;
  awakened: boolean;
  plusUltraCharged: boolean;
  alive: boolean;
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
  breathSlashTier: number;
  brawlerShockTier: number;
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
  weakness?: boolean;
  blocked?: boolean;
  dodged?: boolean;
  ko?: boolean;
  statusTag?: string;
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
  formTag?: string | null;
  auraHue?: number | null;
  portraitCrop?: PortraitCrop | null;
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

export interface BattleReplayAction {
  m: MoveType;
  t?: string;
}

export interface BattleReplaySnapshotEntry {
  id: string;
  stars: number;
  hasFoil: boolean;
}

export interface BattleReplayAccessoryEntry {
  id: string;
  stars: number;
}

export interface BattleReplayPayload {
  v: 1;
  seed: number;
  rounds: number;
  attackerLabel: string;
  defenderLabel: string;
  attackerSlots: BattleReplaySnapshotEntry[];
  defenderSlots: BattleReplaySnapshotEntry[];
  attackerAccs: BattleReplayAccessoryEntry[];
  defenderAccs: BattleReplayAccessoryEntry[];
  actions: BattleReplayAction[];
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
  turnQueue: string[];
  activeActorUid: string | null;
  eventSeq: number;
  lastEvent: BattleAnimationEvent | null;
  logs: string[];
  recordedActions: BattleReplayAction[];
  undyingLegacyUsedAtt: number;
  undyingLegacyUsedDef: number;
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

export const DECK_SIZE = 5;
export const MAX_DECK_COST = 15;
export const MAX_UR_PER_DECK = 1;
export const FOIL_POWER_BONUS = 18;
export const DAILY_RANKED_LIMIT = 5;
export const MAX_TEAM_SP = 5;
export const INITIAL_TEAM_SP = 3;
export const MAX_FIGHTER_EP = 100;
export const BASIC_EP_GAIN = 28;
export const TACTICAL_EP_GAIN = 36;
export const MAX_UNDYING_LEGACY_PER_TEAM = 2;

export const RARITY_ORDER: Record<CardRarity, number> = {
  UR: 0,
  SSR: 1,
  SR: 2,
  R: 3,
  N: 4,
};
