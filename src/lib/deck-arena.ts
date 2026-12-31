"use client";

import { authStore, onAuthProfileChange } from "./auth";
import {
  type AccessoryEffectKey,
  type BattleReplayPayload,
  type CardClass,
  type CardRarity,
  type DeckAccessory,
  type DeckCard,
  type DeckPresetSlot,
  type DeckSeries,
  type DeckSlotEntry,
  type EquippedAccessoryEntry,
  type OwnedAccessoryProgress,
  type OwnedCardProgress,
  type PortraitCrop,
  RARITY_ORDER,
  type SynthesisSourceRarity,
  type UserDeckPreset,
} from "./card-battle";
import { createMemoryStore, useStore } from "./local-store";
import { getSupabaseClient, supabaseEnabled } from "./supabase";

export type PackSource =
  | "starter"
  | "daily_checkin"
  | "arcade_play_1"
  | "arcade_play_2"
  | "ticket_standard"
  | "ticket_premium";

export interface DrawnCardResult {
  cardId: string;
  isNew: boolean;
  isFoil: boolean;
  newFoil: boolean;
  stars: number;
  quantity: number;
  shardsGained: number;
}

export interface AccessoryDrawResult {
  accessoryId: string;
  isNew: boolean;
  stars: number;
  quantity: number;
  shardsGained: number;
  boxesRemaining: number;
  shards: number;
}

export interface UserArenaStats {
  shards: number;
  packTickets: number;
  premiumTickets: number;
  accessoryBoxes: number;
  attendanceStreak: number;
  attendanceTotalDays: number;
  lastAttendanceDate: string | null;
  starterClaimed: boolean;
  rating: number;
  wins: number;
  losses: number;
  defenseWins: number;
  defenseLosses: number;
  totalPacksOpened: number;
}

export interface SavedUserDeck {
  userId: string;
  displayName: string;
  squadId: string | null;
  squadName: string | null;
  deckName: string;
  slotCardIds: string[];
  equippedAccessoryIds: string[];
  totalCost: number;
  powerScore: number;
  rating: number;
  wins: number;
  losses: number;
  defenseWins: number;
  defenseLosses: number;
  updatedAt: string;
}

export interface MissionProgress {
  todayArenaBattles: number;
  todayArenaWins: number;
  todayScoreRuns: number;
  hasDeck: boolean;
  weekAttendanceDays: number;
  weekScoreRuns: number;
  weekArenaBattles: number;
  weekArenaWins: number;
  weekPacksOpened: number;
}

export interface BattleLogEntry {
  id: number;
  attackerId: string;
  attackerName: string;
  defenderId: string | null;
  defenderName: string;
  isRanked: boolean;
  attackerWon: boolean;
  ratingDelta: number;
  summary: string;
  seasonYm: string | null;
  battleReplay: BattleReplayPayload | null;
  createdAt: string;
}

export interface DeckArenaState {
  status: "idle" | "loading" | "ready" | "error";
  errorMessage: string | null;
  series: DeckSeries[];
  cards: DeckCard[];
  accessories: DeckAccessory[];
  artUrls: Record<string, string>;
  myStats: UserArenaStats;
  myCards: Record<string, OwnedCardProgress>;
  myAccessories: Record<string, OwnedAccessoryProgress>;
  myDeck: {
    deckName: string;
    slotCardIds: string[];
    equippedAccessoryIds: string[];
    totalCost: number;
    powerScore: number;
  } | null;
  myPresets: UserDeckPreset[];
  claimedToday: PackSource[];
  attendedToday: boolean;
  missionClaims: string[];
  missionProgress: MissionProgress;
  todayScoreRuns: number;
  todayDistinctScoreGames: number;
  rankedUsedToday: number;
  coworkerDecks: SavedUserDeck[];
  coworkerCardProgress: Record<string, Record<string, OwnedCardProgress>>;
  coworkerAccessoryProgress: Record<string, Record<string, OwnedAccessoryProgress>>;
  recentBattles: BattleLogEntry[];
}

const DEFAULT_STATS: UserArenaStats = {
  shards: 0,
  packTickets: 0,
  premiumTickets: 0,
  accessoryBoxes: 0,
  attendanceStreak: 0,
  attendanceTotalDays: 0,
  lastAttendanceDate: null,
  starterClaimed: false,
  rating: 1000,
  wins: 0,
  losses: 0,
  defenseWins: 0,
  defenseLosses: 0,
  totalPacksOpened: 0,
};

const DEFAULT_MISSION_PROGRESS: MissionProgress = {
  todayArenaBattles: 0,
  todayArenaWins: 0,
  todayScoreRuns: 0,
  hasDeck: false,
  weekAttendanceDays: 0,
  weekScoreRuns: 0,
  weekArenaBattles: 0,
  weekArenaWins: 0,
  weekPacksOpened: 0,
};

const INITIAL_STATE: DeckArenaState = {
  status: "idle",
  errorMessage: null,
  series: [],
  cards: [],
  accessories: [],
  artUrls: {},
  myStats: DEFAULT_STATS,
  myCards: {},
  myAccessories: {},
  myDeck: null,
  myPresets: [],
  claimedToday: [],
  attendedToday: false,
  missionClaims: [],
  missionProgress: DEFAULT_MISSION_PROGRESS,
  todayScoreRuns: 0,
  todayDistinctScoreGames: 0,
  rankedUsedToday: 0,
  coworkerDecks: [],
  coworkerCardProgress: {},
  coworkerAccessoryProgress: {},
  recentBattles: [],
};

export const deckArenaStore = createMemoryStore<DeckArenaState>(() => INITIAL_STATE);

export function useDeckArena(): DeckArenaState {
  return useStore(deckArenaStore);
}

/** Returns today's YYYY-MM-DD in Asia/Seoul (KST) to match Postgres daily reset boundaries. */
export function getKstDateString(): string {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return fmt.format(new Date());
}

function getKstDayRangeIso(): {
  startIso: string;
  endIso: string;
  kstDate: string;
  weekStartDate: string;
  weekStartIso: string;
  weekEndIso: string;
} {
  const kstDate = getKstDateString();
  const start = new Date(`${kstDate}T00:00:00+09:00`);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  const kstMidnightUtc = new Date(`${kstDate}T00:00:00Z`);
  const dayOfWeek = kstMidnightUtc.getUTCDay();
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(kstMidnightUtc.getTime() + diffToMonday * 86_400_000);
  const weekStartDate = monday.toISOString().slice(0, 10);
  const weekStart = new Date(`${weekStartDate}T00:00:00+09:00`);
  const weekEnd = new Date(weekStart.getTime() + 7 * 86_400_000);
  return {
    startIso: start.toISOString(),
    endIso: end.toISOString(),
    kstDate,
    weekStartDate,
    weekStartIso: weekStart.toISOString(),
    weekEndIso: weekEnd.toISOString(),
  };
}

async function fetchAllRows<T = Record<string, unknown>>(
  fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  pageSize = 1000,
): Promise<{ data: T[]; error: { message: string } | null }> {
  const out: T[] = [];
  let from = 0;
  for (let page = 0; page < 25; page++) {
    const res = await fetchPage(from, from + pageSize - 1);
    if (res.error) return { data: out, error: res.error };
    const rows = res.data ?? [];
    out.push(...rows);
    if (rows.length < pageSize) break;
    from += pageSize;
  }
  return { data: out, error: null };
}

interface CatalogCache {
  series: DeckSeries[];
  cards: DeckCard[];
  accessories: DeckAccessory[];
  artUrls: Record<string, string>;
}

let inflightLoad: Promise<void> | null = null;
let catalogCache: CatalogCache | null = null;
const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

async function resolveArtSignedUrls(imagePaths: string[]): Promise<Record<string, string>> {
  if (imagePaths.length === 0) return {};

  const now = Date.now();
  const out: Record<string, string> = {};
  const missingStoragePaths: string[] = [];

  for (const p of imagePaths) {
    if (/^https?:\/\//i.test(p)) {
      out[p] = p;
      continue;
    }
    const cached = signedUrlCache.get(p);
    if (cached && cached.expiresAt > now + 60_000) {
      out[p] = cached.url;
    } else {
      missingStoragePaths.push(p);
    }
  }

  const client = getSupabaseClient();
  if (client && missingStoragePaths.length > 0) {
    const { data, error } = await client.storage.from("card-art").createSignedUrls(missingStoragePaths, 3600);
    if (!error && Array.isArray(data)) {
      for (const item of data) {
        if (item.path && item.signedUrl) {
          out[item.path] = item.signedUrl;
          signedUrlCache.set(item.path, { url: item.signedUrl, expiresAt: now + 3500_000 });
        }
      }
    }
  }

  return out;
}

async function loadStaticCatalog(forceCatalog: boolean): Promise<CatalogCache> {
  if (catalogCache && !forceCatalog) return catalogCache;
  const client = getSupabaseClient();
  if (!client) throw new Error("서버 연결 설정이 필요해요.");

  const [seriesRes, cardsRes, accessoriesRes] = await Promise.all([
    client.from("deck_series").select("*").order("sort_order", { ascending: true }),
    fetchAllRows((from, to) =>
      client
        .from("deck_cards")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to),
    ),
    client.from("deck_accessories").select("*").order("sort_order", { ascending: true }),
  ]);

  if (seriesRes.error) throw seriesRes.error;
  if (cardsRes.error) throw new Error(cardsRes.error.message);

  const series: DeckSeries[] = (seriesRes.data ?? []).map((r) => ({
    id: String(r.id),
    name: String(r.name),
    emblem: String(r.emblem ?? "✦"),
    synergyKey: typeof r.synergy_key === "string" && r.synergy_key ? r.synergy_key : String(r.id),
    synergyName: String(r.synergy_name),
    synergyDesc: String(r.synergy_desc),
    accentHue: Number(r.accent_hue ?? 250),
    sortOrder: Number(r.sort_order ?? 0),
  }));

  const seriesOrder = new Map(series.map((s, idx) => [s.id, idx]));

  const cards: DeckCard[] = (cardsRes.data ?? [])
    .map((r) => ({
      id: String(r.id),
      seriesId: String(r.series_id),
      characterKey: typeof r.character_key === "string" && r.character_key ? r.character_key : undefined,
      name: String(r.name),
      title: String(r.title),
      rarity: (r.rarity as CardRarity) ?? "N",
      cost: Number(r.cost ?? 1),
      classes: (Array.isArray(r.classes) ? r.classes : ["brawler"]) as CardClass[],
      baseHp: Number(r.base_hp ?? 300),
      baseAtk: Number(r.base_atk ?? 80),
      baseSpd: Number(r.base_spd ?? 100),
      skillName: String(r.skill_name),
      skillKey: String(r.skill_key),
      skillDesc: String(r.skill_desc),
      skillParam: Number(r.skill_param ?? 100),
      emblem: String(r.emblem ?? "✦"),
      imagePath: typeof r.image_path === "string" && r.image_path ? r.image_path : null,
      sortOrder: Number(r.sort_order ?? 0),
      formTag: typeof r.form_tag === "string" && r.form_tag ? r.form_tag : null,
      auraHue: typeof r.aura_hue === "number" && Number.isFinite(r.aura_hue) ? r.aura_hue : null,
      portraitCrop:
        r.portrait_crop === "close" ||
        r.portrait_crop === "hero" ||
        r.portrait_crop === "upper" ||
        r.portrait_crop === "wide"
          ? (r.portrait_crop as PortraitCrop)
          : null,
      partnerKeys: Array.isArray(r.partner_keys) ? r.partner_keys.map(String).filter(Boolean) : [],
    }))
    .sort(
      (a, b) =>
        (seriesOrder.get(a.seriesId) ?? 99) - (seriesOrder.get(b.seriesId) ?? 99) ||
        a.sortOrder - b.sortOrder ||
        RARITY_ORDER[a.rarity] - RARITY_ORDER[b.rarity],
    );

  const accessories: DeckAccessory[] = (accessoriesRes.data ?? []).map((r) => ({
    id: String(r.id),
    name: String(r.name),
    title: String(r.title),
    rarity: (r.rarity as DeckAccessory["rarity"]) ?? "N",
    emblem: String(r.emblem ?? "💍"),
    effectKey: (r.effect_key as AccessoryEffectKey) ?? "team_hp_pct",
    effectValue: Number(r.effect_value ?? 0.05),
    effectDesc: String(r.effect_desc ?? ""),
    accentHue: Number(r.accent_hue ?? 250),
    sortOrder: Number(r.sort_order ?? 0),
  }));

  const imagePaths = cards.map((c) => c.imagePath).filter((p): p is string => Boolean(p));
  const artUrls = await resolveArtSignedUrls(imagePaths);

  catalogCache = { series, cards, accessories, artUrls };
  return catalogCache;
}

function parseReplay(raw: unknown): BattleReplayPayload | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<BattleReplayPayload>;
  if (r.v !== 1 || !r.seed || !Array.isArray(r.actions) || !Array.isArray(r.attackerSlots) || !Array.isArray(r.defenderSlots)) {
    return null;
  }
  return r as BattleReplayPayload;
}

export async function loadDeckArenaData(force = false, forceCatalog = false): Promise<void> {
  const client = getSupabaseClient();
  const profile = authStore.get().profile;
  if (!supabaseEnabled || !client || !profile) {
    deckArenaStore.set(INITIAL_STATE);
    return;
  }

  if (inflightLoad && !force) return inflightLoad;

  if (deckArenaStore.get().status === "idle") {
    deckArenaStore.update((s) => ({ ...s, status: "loading", errorMessage: null }));
  }

  const job = (async () => {
    try {
      const { startIso, endIso, kstDate, weekStartDate, weekStartIso, weekEndIso } = getKstDayRangeIso();
      const uid = profile.userId;
      const dailyPeriodKey = `D:${kstDate}`;
      const weeklyPeriodKey = `W:${weekStartDate}`;

      // Fast path: 1-call consolidated user snapshot RPC + cached catalog (2 requests cold, 1 on refresh)
      const [catalog, snapRes] = await Promise.all([
        loadStaticCatalog(forceCatalog),
        client.rpc("get_deck_arena_user_snapshot"),
      ]);

      if (!snapRes.error && snapRes.data && typeof snapRes.data === "object") {
        const snap = snapRes.data as {
          kstDate?: string;
          stats?: Record<string, unknown> | null;
          cards?: Record<string, unknown>[];
          accessories?: Record<string, unknown>[];
          myDeck?: DeckArenaState["myDeck"];
          myPresets?: UserDeckPreset[];
          claimedToday?: PackSource[];
          weekPacksOpened?: number;
          attendedToday?: boolean;
          weekAttendanceDays?: number;
          missionClaims?: string[];
          todayScoreRuns?: number;
          todayDistinctScoreGames?: number;
          rankedUsedToday?: number;
          weekScoreRuns?: number;
          todayArenaBattles?: number;
          todayArenaWins?: number;
          weekArenaBattles?: number;
          weekArenaWins?: number;
          coworkers?: {
            decks?: SavedUserDeck[];
            cardProgress?: Record<string, Record<string, OwnedCardProgress>>;
            accessoryProgress?: Record<string, Record<string, OwnedAccessoryProgress>>;
          };
          recentBattles?: Record<string, unknown>[];
        };

        const st = snap.stats;
        const myStats: UserArenaStats = st
          ? {
              shards: Number(st.shards ?? 0),
              packTickets: Number(st.pack_tickets ?? 0),
              premiumTickets: Number(st.premium_tickets ?? 0),
              accessoryBoxes: Number(st.accessory_boxes ?? 0),
              attendanceStreak: Number(st.attendance_streak ?? 0),
              attendanceTotalDays: Number(st.attendance_total_days ?? 0),
              lastAttendanceDate: typeof st.last_attendance_date === "string" ? st.last_attendance_date : null,
              starterClaimed: Boolean(st.starter_claimed),
              rating: Number(st.rating ?? 1000),
              wins: Number(st.wins ?? 0),
              losses: Number(st.losses ?? 0),
              defenseWins: Number(st.defense_wins ?? 0),
              defenseLosses: Number(st.defense_losses ?? 0),
              totalPacksOpened: Number(st.total_packs_opened ?? 0),
            }
          : DEFAULT_STATS;

        const myCards: Record<string, OwnedCardProgress> = {};
        for (const uc of Array.isArray(snap.cards) ? snap.cards : []) {
          const cid = String(uc.cardId ?? "");
          if (!cid) continue;
          myCards[cid] = {
            cardId: cid,
            quantity: Number(uc.quantity ?? 1),
            stars: Number(uc.stars ?? 1),
            hasFoil: Boolean(uc.hasFoil),
            obtainedAt: typeof uc.obtainedAt === "string" ? uc.obtainedAt : null,
          };
        }

        const myAccessories: Record<string, OwnedAccessoryProgress> = {};
        for (const ua of Array.isArray(snap.accessories) ? snap.accessories : []) {
          const aid = String(ua.accessoryId ?? "");
          if (!aid) continue;
          myAccessories[aid] = {
            accessoryId: aid,
            quantity: Number(ua.quantity ?? 1),
            stars: Number(ua.stars ?? 1),
          };
        }

        const myDeck =
          snap.myDeck && Array.isArray(snap.myDeck.slotCardIds) && snap.myDeck.slotCardIds.length === 5
            ? {
                deckName: String(snap.myDeck.deckName ?? "대표 올스타 덱"),
                slotCardIds: snap.myDeck.slotCardIds.map(String),
                equippedAccessoryIds: Array.isArray(snap.myDeck.equippedAccessoryIds)
                  ? snap.myDeck.equippedAccessoryIds.map(String).slice(0, 2)
                  : [],
                totalCost: Number(snap.myDeck.totalCost ?? 0),
                powerScore: Number(snap.myDeck.powerScore ?? 0),
              }
            : null;

        const myPresets: UserDeckPreset[] = (Array.isArray(snap.myPresets) ? snap.myPresets : [])
          .filter(
            (pr) =>
              (pr.presetSlot === 1 || pr.presetSlot === 2 || pr.presetSlot === 3) &&
              Array.isArray(pr.slotCardIds) &&
              pr.slotCardIds.length === 5,
          )
          .map((pr) => ({
            presetSlot: pr.presetSlot as DeckPresetSlot,
            deckName: String(pr.deckName ?? `전술 프리셋 ${pr.presetSlot}`),
            slotCardIds: pr.slotCardIds.map(String),
            equippedAccessoryIds: Array.isArray(pr.equippedAccessoryIds)
              ? pr.equippedAccessoryIds.map(String).slice(0, 2)
              : [],
            totalCost: Number(pr.totalCost ?? 0),
            powerScore: Number(pr.powerScore ?? 0),
            updatedAt: String(pr.updatedAt ?? ""),
          }));

        const cw = snap.coworkers ?? {};
        const coworkerDecks = Array.isArray(cw.decks) ? cw.decks : [];
        const coworkerCardProgress = { ...(cw.cardProgress ?? {}), [uid]: myCards };
        const coworkerAccessoryProgress = { ...(cw.accessoryProgress ?? {}), [uid]: myAccessories };

        const recentBattles: BattleLogEntry[] = (Array.isArray(snap.recentBattles) ? snap.recentBattles : []).map(
          (b) => ({
            id: Number(b.id),
            attackerId: String(b.attackerId ?? ""),
            attackerName: String(b.attackerName ?? "구성원"),
            defenderId: b.defenderId ? String(b.defenderId) : null,
            defenderName: String(b.defenderName ?? "상대"),
            isRanked: Boolean(b.isRanked),
            attackerWon: Boolean(b.attackerWon),
            ratingDelta: Number(b.ratingDelta ?? 0),
            summary: String(b.summary ?? ""),
            seasonYm: typeof b.seasonYm === "string" ? b.seasonYm : null,
            battleReplay: parseReplay(b.battleReplay),
            createdAt: String(b.createdAt ?? ""),
          }),
        );

        const snapKst = typeof snap.kstDate === "string" ? snap.kstDate : kstDate;
        const attendedToday = Boolean(snap.attendedToday) || myStats.lastAttendanceDate === snapKst;

        deckArenaStore.set({
          status: "ready",
          errorMessage: null,
          series: catalog.series,
          cards: catalog.cards,
          accessories: catalog.accessories,
          artUrls: catalog.artUrls,
          myStats,
          myCards,
          myAccessories,
          myDeck,
          myPresets,
          claimedToday: Array.isArray(snap.claimedToday) ? (snap.claimedToday as PackSource[]) : [],
          attendedToday,
          missionClaims: Array.isArray(snap.missionClaims) ? snap.missionClaims.map(String) : [],
          missionProgress: {
            todayArenaBattles: Number(snap.todayArenaBattles ?? 0),
            todayArenaWins: Number(snap.todayArenaWins ?? 0),
            todayScoreRuns: Number(snap.todayScoreRuns ?? 0),
            hasDeck: Boolean(myDeck),
            weekAttendanceDays: Number(snap.weekAttendanceDays ?? 0),
            weekScoreRuns: Number(snap.weekScoreRuns ?? 0),
            weekArenaBattles: Number(snap.weekArenaBattles ?? 0),
            weekArenaWins: Number(snap.weekArenaWins ?? 0),
            weekPacksOpened: Number(snap.weekPacksOpened ?? 0),
          },
          todayScoreRuns: Number(snap.todayScoreRuns ?? 0),
          todayDistinctScoreGames: Number(snap.todayDistinctScoreGames ?? 0),
          rankedUsedToday: Number(snap.rankedUsedToday ?? 0),
          coworkerDecks,
          coworkerCardProgress,
          coworkerAccessoryProgress,
          recentBattles,
        });
        return;
      }

      // Legacy fallback (pre-v3.1 snapshot RPC migration)
      const [
        myStatsRes,
        myCardsRes,
        myAccRes,
        myDeckRes,
        myPresetsRes,
        claimsRes,
        weekClaimsRes,
        attendanceWeekRes,
        missionClaimsRes,
        weekRunsRes,
        myWeekBattlesRes,
        coworkerRpcRes,
        profilesRes,
        membersRes,
        battlesRes,
      ] = await Promise.all([
        client.from("user_card_stats").select("*").eq("user_id", uid).maybeSingle(),
        fetchAllRows((from, to) =>
          client
            .from("user_cards")
            .select("card_id, quantity, stars, has_foil, obtained_at")
            .eq("user_id", uid)
            .order("card_id", { ascending: true })
            .range(from, to),
        ),
        client
          .from("user_accessories")
          .select("accessory_id, quantity, stars")
          .eq("user_id", uid),
        client.from("user_decks").select("*").eq("user_id", uid).maybeSingle(),
        client.from("user_deck_presets").select("*").eq("user_id", uid).order("preset_slot", { ascending: true }),
        client.from("user_pack_claims").select("source").eq("user_id", uid).eq("kst_date", kstDate),
        client.from("user_pack_claims").select("id", { count: "exact", head: true }).eq("user_id", uid).gte("kst_date", weekStartDate),
        client.from("user_attendance_logs").select("kst_date, cycle_day").eq("user_id", uid).gte("kst_date", weekStartDate),
        client
          .from("user_mission_claims")
          .select("period_key, mission_key")
          .eq("user_id", uid)
          .in("period_key", [dailyPeriodKey, weeklyPeriodKey]),
        client
          .from("personal_score_runs")
          .select("game, played_at")
          .eq("user_id", uid)
          .gte("played_at", weekStartIso)
          .lt("played_at", weekEndIso),
        client
          .from("deck_battles")
          .select("kst_date, attacker_won, is_ranked")
          .eq("attacker_id", uid)
          .gte("kst_date", weekStartDate),
        client.rpc("get_arena_coworker_decks"),
        client.from("profiles").select("user_id, display_name, member_id"),
        client.from("squad_members").select("id, name"),
        client
          .from("deck_battles")
          .select("id, attacker_id, defender_id, defender_name, is_ranked, attacker_won, rating_delta, summary, season_ym, battle_replay, created_at")
          .not("defender_id", "is", null)
          .order("created_at", { ascending: false })
          .limit(35),
      ]);

      const memberNameById = new Map<string, string>();
      for (const m of membersRes.data ?? []) {
        memberNameById.set(String(m.id), String(m.name));
      }
      const displayNameByUserId = new Map<string, string>();
      for (const p of profilesRes.data ?? []) {
        const mName = p.member_id ? memberNameById.get(String(p.member_id)) : undefined;
        displayNameByUserId.set(String(p.user_id), mName ?? String(p.display_name ?? "구성원"));
      }

      // Stats
      const st = myStatsRes.data;
      const myStats: UserArenaStats = st
        ? {
            shards: Number(st.shards ?? 0),
            packTickets: Number(st.pack_tickets ?? 0),
            premiumTickets: Number(st.premium_tickets ?? 0),
            accessoryBoxes: Number(st.accessory_boxes ?? 0),
            attendanceStreak: Number(st.attendance_streak ?? 0),
            attendanceTotalDays: Number(st.attendance_total_days ?? 0),
            lastAttendanceDate: typeof st.last_attendance_date === "string" ? st.last_attendance_date : null,
            starterClaimed: Boolean(st.starter_claimed),
            rating: Number(st.rating ?? 1000),
            wins: Number(st.wins ?? 0),
            losses: Number(st.losses ?? 0),
            defenseWins: Number(st.defense_wins ?? 0),
            defenseLosses: Number(st.defense_losses ?? 0),
            totalPacksOpened: Number(st.total_packs_opened ?? 0),
          }
        : DEFAULT_STATS;

      // My cards (only mine fetched!)
      const myCards: Record<string, OwnedCardProgress> = {};
      for (const uc of myCardsRes.data ?? []) {
        const cid = String(uc.card_id);
        myCards[cid] = {
          cardId: cid,
          quantity: Number(uc.quantity ?? 1),
          stars: Number(uc.stars ?? 1),
          hasFoil: Boolean(uc.has_foil),
          obtainedAt: typeof uc.obtained_at === "string" ? uc.obtained_at : null,
        };
      }

      // My accessories
      const myAccessories: Record<string, OwnedAccessoryProgress> = {};
      for (const ua of myAccRes.data ?? []) {
        const aid = String(ua.accessory_id);
        myAccessories[aid] = {
          accessoryId: aid,
          quantity: Number(ua.quantity ?? 1),
          stars: Number(ua.stars ?? 1),
        };
      }

      // My saved representative deck
      const md = myDeckRes.data;
      const myDeckSlots = md && Array.isArray(md.slot_card_ids) ? md.slot_card_ids.map(String) : [];
      const myDeck: DeckArenaState["myDeck"] =
        md && myDeckSlots.length === 5
          ? {
              deckName: String(md.deck_name ?? "대표 올스타 덱"),
              slotCardIds: myDeckSlots,
              equippedAccessoryIds: Array.isArray(md.equipped_accessory_ids)
                ? md.equipped_accessory_ids.map(String).slice(0, 2)
                : [],
              totalCost: Number(md.total_cost ?? 0),
              powerScore: Number(md.power_score ?? 0),
            }
          : null;

      // My 3 tactical presets (gracefully empty if table unavailable)
      const myPresets: UserDeckPreset[] = [];
      if (!myPresetsRes.error && Array.isArray(myPresetsRes.data)) {
        for (const pr of myPresetsRes.data) {
          const slotNum = Number(pr.preset_slot);
          const cards = Array.isArray(pr.slot_card_ids) ? pr.slot_card_ids.map(String) : [];
          if ((slotNum === 1 || slotNum === 2 || slotNum === 3) && cards.length === 5) {
            myPresets.push({
              presetSlot: slotNum as DeckPresetSlot,
              deckName: String(pr.deck_name ?? `전술 프리셋 ${slotNum}`),
              slotCardIds: cards,
              equippedAccessoryIds: Array.isArray(pr.equipped_accessory_ids)
                ? pr.equipped_accessory_ids.map(String).slice(0, 2)
                : [],
              totalCost: Number(pr.total_cost ?? 0),
              powerScore: Number(pr.power_score ?? 0),
              updatedAt: String(pr.updated_at ?? ""),
            });
          }
        }
      }

      // Compact coworker decks & equipped-card snapshots from RPC
      let coworkerDecks: SavedUserDeck[] = [];
      let coworkerCardProgress: Record<string, Record<string, OwnedCardProgress>> = {};
      let coworkerAccessoryProgress: Record<string, Record<string, OwnedAccessoryProgress>> = {};

      if (!coworkerRpcRes.error && coworkerRpcRes.data && typeof coworkerRpcRes.data === "object") {
        const payload = coworkerRpcRes.data as {
          decks?: SavedUserDeck[];
          cardProgress?: Record<string, Record<string, OwnedCardProgress>>;
          accessoryProgress?: Record<string, Record<string, OwnedAccessoryProgress>>;
        };
        coworkerDecks = Array.isArray(payload.decks) ? payload.decks : [];
        coworkerCardProgress = payload.cardProgress ?? {};
        coworkerAccessoryProgress = payload.accessoryProgress ?? {};
      }
      coworkerCardProgress[uid] = myCards;
      coworkerAccessoryProgress[uid] = myAccessories;

      // Claims, attendance, missions
      const claimedToday = (claimsRes.data ?? []).map((c) => c.source as PackSource);
      const weekRuns = weekRunsRes.data ?? [];
      const todayRuns = weekRuns.filter((r) => {
        const t = String(r.played_at ?? "");
        return t >= startIso && t < endIso;
      });
      const todayScoreRuns = todayRuns.length;
      const todayDistinctScoreGames = new Set(todayRuns.map((r) => String(r.game))).size;

      const attWeekRows = attendanceWeekRes.data ?? [];
      const attendedToday = attWeekRows.some((r) => String(r.kst_date) === kstDate) || myStats.lastAttendanceDate === kstDate;
      const missionClaims = (missionClaimsRes.data ?? []).map((r) => `${r.period_key}:${r.mission_key}`);

      const myWeekBattles = myWeekBattlesRes.data ?? [];
      const todayMyBattles = myWeekBattles.filter((b) => String(b.kst_date) === kstDate);
      const rankedUsedToday = todayMyBattles.filter((b) => Boolean(b.is_ranked)).length;

      // Recent coworker-vs-coworker battle feed (no sparring pollution)
      const recentBattles: BattleLogEntry[] = (battlesRes.data ?? []).map((b) => {
        const attId = String(b.attacker_id);
        const defId = b.defender_id ? String(b.defender_id) : null;
        return {
          id: Number(b.id),
          attackerId: attId,
          attackerName: displayNameByUserId.get(attId) ?? "구성원",
          defenderId: defId,
          defenderName: String(b.defender_name ?? (defId ? (displayNameByUserId.get(defId) ?? "상대") : "상대")),
          isRanked: Boolean(b.is_ranked),
          attackerWon: Boolean(b.attacker_won),
          ratingDelta: Number(b.rating_delta ?? 0),
          summary: String(b.summary ?? ""),
          seasonYm: typeof b.season_ym === "string" ? b.season_ym : null,
          battleReplay: parseReplay(b.battle_replay),
          createdAt: String(b.created_at ?? ""),
        };
      });

      const missionProgress: MissionProgress = {
        todayArenaBattles: todayMyBattles.length,
        todayArenaWins: todayMyBattles.filter((b) => Boolean(b.attacker_won)).length,
        todayScoreRuns,
        hasDeck: Boolean(myDeck),
        weekAttendanceDays: attWeekRows.length,
        weekScoreRuns: weekRuns.length,
        weekArenaBattles: myWeekBattles.length,
        weekArenaWins: myWeekBattles.filter((b) => Boolean(b.attacker_won)).length,
        weekPacksOpened: typeof weekClaimsRes.count === "number" ? weekClaimsRes.count : 0,
      };

      deckArenaStore.set({
        status: "ready",
        errorMessage: null,
        series: catalog.series,
        cards: catalog.cards,
        accessories: catalog.accessories,
        artUrls: catalog.artUrls,
        myStats,
        myCards,
        myAccessories,
        myDeck,
        myPresets,
        claimedToday,
        attendedToday,
        missionClaims,
        missionProgress,
        todayScoreRuns,
        todayDistinctScoreGames,
        rankedUsedToday,
        coworkerDecks,
        coworkerCardProgress,
        coworkerAccessoryProgress,
        recentBattles,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "올스타 덱 데이터를 불러오지 못했어요.";
      deckArenaStore.update((s) => ({ ...s, status: "error", errorMessage: msg }));
    } finally {
      inflightLoad = null;
    }
  })();

  inflightLoad = job;
  return job;
}

onAuthProfileChange((profile) => {
  if (!profile) {
    catalogCache = null;
    signedUrlCache.clear();
    deckArenaStore.set(INITIAL_STATE);
  } else if (deckArenaStore.get().status !== "idle") {
    void loadDeckArenaData(true, false);
  }
});

/* ---------------- Local Patch Helpers (Zero Redundant Refetches) ---------------- */

function applyDrawnCardsToMap(
  prev: Record<string, OwnedCardProgress>,
  drawn: DrawnCardResult[],
  nowIso: string,
): Record<string, OwnedCardProgress> {
  const next = { ...prev };
  for (const d of drawn) {
    const existing = next[d.cardId];
    next[d.cardId] = {
      cardId: d.cardId,
      quantity: d.quantity,
      stars: d.stars,
      hasFoil: d.isFoil || Boolean(existing?.hasFoil),
      obtainedAt: existing?.obtainedAt ?? nowIso,
    };
  }
  return next;
}

function patchOwnCoworkerDeck(
  s: DeckArenaState,
  uid: string,
  displayName: string,
  patch: {
    deckName?: string;
    slotCardIds?: string[];
    equippedAccessoryIds?: string[];
    totalCost?: number;
    powerScore?: number;
    rating?: number;
    wins?: number;
    losses?: number;
  },
): SavedUserDeck[] {
  const existingIdx = s.coworkerDecks.findIndex((d) => d.userId === uid);
  const nextDeck = s.myDeck;
  if (!nextDeck) return s.coworkerDecks;

  const updated: SavedUserDeck =
    existingIdx >= 0
      ? {
          ...s.coworkerDecks[existingIdx],
          ...patch,
          updatedAt: new Date().toISOString(),
        }
      : {
          userId: uid,
          displayName,
          squadId: null,
          squadName: null,
          deckName: patch.deckName ?? nextDeck.deckName,
          slotCardIds: patch.slotCardIds ?? nextDeck.slotCardIds,
          equippedAccessoryIds: patch.equippedAccessoryIds ?? nextDeck.equippedAccessoryIds,
          totalCost: patch.totalCost ?? nextDeck.totalCost,
          powerScore: patch.powerScore ?? nextDeck.powerScore,
          rating: patch.rating ?? s.myStats.rating,
          wins: patch.wins ?? s.myStats.wins,
          losses: patch.losses ?? s.myStats.losses,
          defenseWins: s.myStats.defenseWins,
          defenseLosses: s.myStats.defenseLosses,
          updatedAt: new Date().toISOString(),
        };

  const list =
    existingIdx >= 0
      ? s.coworkerDecks.map((d, i) => (i === existingIdx ? updated : d))
      : [...s.coworkerDecks, updated];
  return list.sort((a, b) => b.rating - a.rating || b.powerScore - a.powerScore);
}

/* ---------------- Mutations via Server-Authoritative RPCs ---------------- */

export async function claimAndOpenPack(
  source: PackSource,
  count = 1,
  pickupBoost = false,
): Promise<{ ok: true; drawn: DrawnCardResult[]; shards: number; count: number } | { ok: false; msg: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, msg: "서버 연결 설정이 필요해요." };

  const { data, error } = await client.rpc("claim_and_open_pack", {
    p_source: source,
    p_count: count,
    p_pickup_boost: pickupBoost,
  });
  if (error) return { ok: false, msg: error.message || "팩을 개봉하지 못했어요." };

  const payload = data as {
    drawn?: DrawnCardResult[];
    count?: number;
    shards?: number;
    packTickets?: number;
    premiumTickets?: number;
    totalPacksOpened?: number;
  };
  const drawn = Array.isArray(payload?.drawn) ? payload.drawn : [];
  const openedCount = Number(payload?.count ?? count);
  const uid = authStore.get().profile?.userId;
  const nowIso = new Date().toISOString();

  deckArenaStore.update((s) => {
    const myCards = applyDrawnCardsToMap(s.myCards, drawn, nowIso);
    const isDaily = source === "daily_checkin" || source === "arcade_play_1" || source === "arcade_play_2";
    const claimedToday = isDaily && !s.claimedToday.includes(source) ? [...s.claimedToday, source] : s.claimedToday;
    return {
      ...s,
      myCards,
      coworkerCardProgress: uid ? { ...s.coworkerCardProgress, [uid]: myCards } : s.coworkerCardProgress,
      claimedToday,
      myStats: {
        ...s.myStats,
        starterClaimed: source === "starter" ? true : s.myStats.starterClaimed,
        shards: Number(payload?.shards ?? s.myStats.shards),
        packTickets: Number(payload?.packTickets ?? s.myStats.packTickets),
        premiumTickets: Number(payload?.premiumTickets ?? s.myStats.premiumTickets),
        totalPacksOpened: Number(payload?.totalPacksOpened ?? s.myStats.totalPacksOpened),
      },
      missionProgress: {
        ...s.missionProgress,
        weekPacksOpened: s.missionProgress.weekPacksOpened + openedCount,
      },
    };
  });

  return { ok: true, drawn, shards: Number(payload?.shards ?? 0), count: openedCount };
}

export async function craftCardWithShards(
  cardId: string,
): Promise<{ ok: true; stars: number; shardsRemaining: number } | { ok: false; msg: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, msg: "서버 연결 설정이 필요해요." };

  const { data, error } = await client.rpc("craft_deck_card", { p_card_id: cardId });
  if (error) return { ok: false, msg: error.message || "카드 제작에 실패했어요." };

  const payload = data as { quantity?: number; stars?: number; shardsRemaining?: number };
  const stars = Number(payload?.stars ?? 1);
  const shardsRemaining = Number(payload?.shardsRemaining ?? 0);
  const uid = authStore.get().profile?.userId;
  const nowIso = new Date().toISOString();

  deckArenaStore.update((s) => {
    const prev = s.myCards[cardId];
    const myCards = {
      ...s.myCards,
      [cardId]: {
        cardId,
        quantity: Number(payload?.quantity ?? (prev ? prev.quantity + 1 : 1)),
        stars,
        hasFoil: Boolean(prev?.hasFoil),
        obtainedAt: prev?.obtainedAt ?? nowIso,
      },
    };
    return {
      ...s,
      myCards,
      coworkerCardProgress: uid ? { ...s.coworkerCardProgress, [uid]: myCards } : s.coworkerCardProgress,
      myStats: { ...s.myStats, shards: shardsRemaining },
    };
  });

  return { ok: true, stars, shardsRemaining };
}

export interface SynthesisResult {
  drawn: DrawnCardResult;
  sourceRarity: SynthesisSourceRarity;
  targetRarity: CardRarity;
  requiredCount: number;
  resonanceSeriesId: string | null;
  shards: number;
  deckPowerScore: number | null;
}

/** Synthesizes N(3)/R(4)/SR(5)/SSR(6) material cards into 1 higher-tier card via server RPC. */
export async function synthesizeDeckCards(
  sourceRarity: SynthesisSourceRarity,
  materialCardIds: string[],
): Promise<{ ok: true; result: SynthesisResult } | { ok: false; msg: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, msg: "서버 연결 설정이 필요해요." };

  const { data, error } = await client.rpc("synthesize_deck_cards", {
    p_source_rarity: sourceRarity,
    p_material_card_ids: materialCardIds,
  });
  if (error) return { ok: false, msg: error.message || "카드 합성에 실패했어요." };

  const payload = data as {
    drawn?: DrawnCardResult;
    sourceRarity?: SynthesisSourceRarity;
    targetRarity?: CardRarity;
    requiredCount?: number;
    resonanceSeriesId?: string | null;
    updatedMaterials?: { cardId: string; quantity: number; stars: number }[];
    shards?: number;
    deckPowerScore?: number | null;
    presetPowerScores?: Record<string, number>;
  };

  if (!payload?.drawn?.cardId) {
    return { ok: false, msg: "합성 결과 데이터를 확인하지 못했어요." };
  }

  const uid = authStore.get().profile?.userId;
  const nowIso = new Date().toISOString();
  const drawn = payload.drawn;
  const updatedMaterials = Array.isArray(payload.updatedMaterials) ? payload.updatedMaterials : [];
  const nextPower = typeof payload.deckPowerScore === "number" ? payload.deckPowerScore : null;
  const presetPowers = payload.presetPowerScores ?? {};

  deckArenaStore.update((s) => {
    const nextCards = { ...s.myCards };
    // Apply material decrements first (delete row when remaining quantity === 0)
    for (const um of updatedMaterials) {
      if (um.quantity <= 0) {
        delete nextCards[um.cardId];
      } else {
        const prev = nextCards[um.cardId];
        if (prev) {
          nextCards[um.cardId] = {
            ...prev,
            quantity: um.quantity,
            stars: um.stars,
          };
        }
      }
    }
    // Apply drawn higher-tier card on top (handles case where result is same card? never, higher rarity)
    const existing = nextCards[drawn.cardId];
    nextCards[drawn.cardId] = {
      cardId: drawn.cardId,
      quantity: drawn.quantity,
      stars: drawn.stars,
      hasFoil: drawn.isFoil || Boolean(existing?.hasFoil),
      obtainedAt: existing?.obtainedAt ?? nowIso,
    };

    const nextDeck = s.myDeck && nextPower !== null ? { ...s.myDeck, powerScore: nextPower } : s.myDeck;
    const nextPresets = s.myPresets.map((p) => {
      const updated = presetPowers[String(p.presetSlot)];
      return typeof updated === "number" ? { ...p, powerScore: updated } : p;
    });
    const nextState: DeckArenaState = {
      ...s,
      myCards: nextCards,
      coworkerCardProgress: uid ? { ...s.coworkerCardProgress, [uid]: nextCards } : s.coworkerCardProgress,
      myStats: {
        ...s.myStats,
        shards: Number(payload.shards ?? s.myStats.shards),
      },
      myDeck: nextDeck,
      myPresets: nextPresets,
    };
    if (uid && nextDeck && nextPower !== null) {
      const profile = authStore.get().profile;
      nextState.coworkerDecks = patchOwnCoworkerDeck(nextState, uid, profile?.displayName ?? "구성원", {
        powerScore: nextPower,
      });
    }
    return nextState;
  });

  return {
    ok: true,
    result: {
      drawn,
      sourceRarity: payload.sourceRarity ?? sourceRarity,
      targetRarity: payload.targetRarity ?? "R",
      requiredCount: Number(payload.requiredCount ?? materialCardIds.length),
      resonanceSeriesId: payload.resonanceSeriesId ?? null,
      shards: Number(payload.shards ?? 0),
      deckPowerScore: nextPower,
    },
  };
}

export interface BatchSynthesisSummary {
  batchCount: number;
  sourceRarity: SynthesisSourceRarity;
  targetRarity: CardRarity;
  requiredCount: number;
  results: SynthesisResult[];
  shards: number;
  deckPowerScore: number | null;
}

/** Synthesizes up to `maxBatches` rounds of surplus (2+) cards in one atomic transaction. */
export async function batchSynthesizeSurplusCards(
  sourceRarity: SynthesisSourceRarity,
  seriesId: string | null = null,
  maxBatches = 10,
): Promise<{ ok: true; summary: BatchSynthesisSummary } | { ok: false; msg: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, msg: "서버 연결 설정이 필요해요." };

  const cleanSeries = seriesId && seriesId !== "all" ? seriesId : null;
  const { data, error } = await client.rpc("batch_synthesize_surplus_cards", {
    p_source_rarity: sourceRarity,
    p_series_id: cleanSeries,
    p_max_batches: maxBatches,
  });
  if (error) return { ok: false, msg: error.message || "일괄 합성에 실패했어요." };

  const payload = data as {
    batchCount?: number;
    sourceRarity?: SynthesisSourceRarity;
    targetRarity?: CardRarity;
    requiredCount?: number;
    results?: {
      drawn?: DrawnCardResult;
      sourceRarity?: SynthesisSourceRarity;
      targetRarity?: CardRarity;
      requiredCount?: number;
      resonanceSeriesId?: string | null;
      updatedMaterials?: { cardId: string; quantity: number; stars: number }[];
      shards?: number;
      deckPowerScore?: number | null;
      presetPowerScores?: Record<string, number>;
    }[];
    shards?: number;
    deckPowerScore?: number | null;
    presetPowerScores?: Record<string, number>;
  };

  const rawResults = Array.isArray(payload?.results) ? payload.results : [];
  if (rawResults.length === 0) {
    return { ok: false, msg: "일괄 합성 결과 데이터를 확인하지 못했어요." };
  }

  const uid = authStore.get().profile?.userId;
  const nowIso = new Date().toISOString();
  const nextPower = typeof payload.deckPowerScore === "number" ? payload.deckPowerScore : null;
  const presetPowers = payload.presetPowerScores ?? {};
  const mappedResults: SynthesisResult[] = [];

  deckArenaStore.update((s) => {
    const nextCards = { ...s.myCards };
    for (const one of rawResults) {
      for (const um of Array.isArray(one.updatedMaterials) ? one.updatedMaterials : []) {
        if (um.quantity <= 0) {
          delete nextCards[um.cardId];
        } else {
          const prev = nextCards[um.cardId];
          if (prev) {
            nextCards[um.cardId] = { ...prev, quantity: um.quantity, stars: um.stars };
          }
        }
      }
      if (one.drawn?.cardId) {
        const d = one.drawn;
        const existing = nextCards[d.cardId];
        nextCards[d.cardId] = {
          cardId: d.cardId,
          quantity: d.quantity,
          stars: d.stars,
          hasFoil: d.isFoil || Boolean(existing?.hasFoil),
          obtainedAt: existing?.obtainedAt ?? nowIso,
        };
        mappedResults.push({
          drawn: d,
          sourceRarity: one.sourceRarity ?? sourceRarity,
          targetRarity: one.targetRarity ?? payload.targetRarity ?? "R",
          requiredCount: Number(one.requiredCount ?? payload.requiredCount ?? 3),
          resonanceSeriesId: one.resonanceSeriesId ?? null,
          shards: Number(one.shards ?? payload.shards ?? 0),
          deckPowerScore: typeof one.deckPowerScore === "number" ? one.deckPowerScore : null,
        });
      }
    }

    const nextDeck = s.myDeck && nextPower !== null ? { ...s.myDeck, powerScore: nextPower } : s.myDeck;
    const nextPresets = s.myPresets.map((p) => {
      const updated = presetPowers[String(p.presetSlot)];
      return typeof updated === "number" ? { ...p, powerScore: updated } : p;
    });
    const nextState: DeckArenaState = {
      ...s,
      myCards: nextCards,
      coworkerCardProgress: uid ? { ...s.coworkerCardProgress, [uid]: nextCards } : s.coworkerCardProgress,
      myStats: { ...s.myStats, shards: Number(payload.shards ?? s.myStats.shards) },
      myDeck: nextDeck,
      myPresets: nextPresets,
    };
    if (uid && nextDeck && nextPower !== null) {
      const profile = authStore.get().profile;
      nextState.coworkerDecks = patchOwnCoworkerDeck(nextState, uid, profile?.displayName ?? "구성원", {
        powerScore: nextPower,
      });
    }
    return nextState;
  });

  return {
    ok: true,
    summary: {
      batchCount: Number(payload.batchCount ?? mappedResults.length),
      sourceRarity: payload.sourceRarity ?? sourceRarity,
      targetRarity: payload.targetRarity ?? "R",
      requiredCount: Number(payload.requiredCount ?? 3),
      results: mappedResults,
      shards: Number(payload.shards ?? 0),
      deckPowerScore: nextPower,
    },
  };
}

export async function saveRepresentativeDeck(
  deckName: string,
  slotCardIds: string[],
): Promise<{ ok: true; totalCost: number; powerScore: number } | { ok: false; msg: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, msg: "서버 연결 설정이 필요해요." };

  const { data, error } = await client.rpc("save_user_deck", {
    p_deck_name: deckName,
    p_slot_card_ids: slotCardIds,
  });
  if (error) return { ok: false, msg: error.message || "덱을 저장하지 못했어요." };

  const payload = data as { deckName?: string; totalCost?: number; powerScore?: number };
  const savedName = String(payload?.deckName ?? deckName);
  const totalCost = Number(payload?.totalCost ?? 0);
  const powerScore = Number(payload?.powerScore ?? 0);
  const profile = authStore.get().profile;

  deckArenaStore.update((s) => {
    const myDeck = {
      deckName: savedName,
      slotCardIds: [...slotCardIds],
      equippedAccessoryIds: s.myDeck?.equippedAccessoryIds ?? [],
      totalCost,
      powerScore,
    };
    const nextState: DeckArenaState = {
      ...s,
      myDeck,
      missionProgress: { ...s.missionProgress, hasDeck: true },
    };
    if (profile) {
      nextState.coworkerDecks = patchOwnCoworkerDeck(nextState, profile.userId, profile.displayName, {
        deckName: savedName,
        slotCardIds: [...slotCardIds],
        totalCost,
        powerScore,
      });
    }
    return nextState;
  });

  return { ok: true, totalCost, powerScore };
}

export async function saveDeckPreset(
  presetSlot: DeckPresetSlot,
  deckName: string,
  slotCardIds: string[],
  accessoryIds: string[] = [],
): Promise<{ ok: true; preset: UserDeckPreset } | { ok: false; msg: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, msg: "서버 연결 설정이 필요해요." };

  const { data, error } = await client.rpc("save_user_deck_preset", {
    p_preset_slot: presetSlot,
    p_deck_name: deckName,
    p_slot_card_ids: slotCardIds,
    p_accessory_ids: accessoryIds,
  });
  if (error) return { ok: false, msg: error.message || "프리셋을 저장하지 못했어요." };

  const p = data as Partial<UserDeckPreset>;
  const preset: UserDeckPreset = {
    presetSlot,
    deckName: String(p.deckName ?? deckName),
    slotCardIds: Array.isArray(p.slotCardIds) ? p.slotCardIds.map(String) : [...slotCardIds],
    equippedAccessoryIds: Array.isArray(p.equippedAccessoryIds) ? p.equippedAccessoryIds.map(String) : [...accessoryIds],
    totalCost: Number(p.totalCost ?? 0),
    powerScore: Number(p.powerScore ?? 0),
    updatedAt: new Date().toISOString(),
  };

  deckArenaStore.update((s) => {
    const others = s.myPresets.filter((x) => x.presetSlot !== presetSlot);
    return {
      ...s,
      myPresets: [...others, preset].sort((a, b) => a.presetSlot - b.presetSlot),
    };
  });

  return { ok: true, preset };
}

export async function recordAsyncBattleResult(params: {
  defenderId: string | null;
  defenderName: string;
  isRanked: boolean;
  seed: number;
  attackerWon: boolean;
  summary: string;
  replay?: BattleReplayPayload | null;
}): Promise<{ ok: true; newRating: number; ratingDelta: number; rankedUsedToday: number } | { ok: false; msg: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, msg: "서버 연결 설정이 필요해요." };

  const { data, error } = await client.rpc("record_async_deck_battle", {
    p_defender_id: params.defenderId,
    p_defender_name: params.defenderName,
    p_is_ranked: params.isRanked,
    p_seed: params.seed,
    p_attacker_won: params.attackerWon,
    p_summary: params.summary,
    p_replay: params.replay ?? null,
  });
  if (error) return { ok: false, msg: error.message || "전투 결과를 기록하지 못했어요." };

  const payload = data as {
    battleId?: number;
    createdAt?: string;
    newRating?: number;
    ratingDelta?: number;
    rankedUsedToday?: number;
  };
  const newRating = Number(payload?.newRating ?? 1000);
  const ratingDelta = Number(payload?.ratingDelta ?? 0);
  const rankedUsedToday = Number(payload?.rankedUsedToday ?? 0);
  const profile = authStore.get().profile;

  deckArenaStore.update((s) => {
    const nextStats: UserArenaStats = {
      ...s.myStats,
      rating: params.isRanked ? newRating : s.myStats.rating,
      wins: params.isRanked && params.attackerWon ? s.myStats.wins + 1 : s.myStats.wins,
      losses: params.isRanked && !params.attackerWon ? s.myStats.losses + 1 : s.myStats.losses,
    };

    const nextBattles =
      params.defenderId && profile
        ? [
            {
              id: Number(payload?.battleId ?? Date.now()),
              attackerId: profile.userId,
              attackerName: profile.displayName,
              defenderId: params.defenderId,
              defenderName: params.defenderName,
              isRanked: params.isRanked,
              attackerWon: params.attackerWon,
              ratingDelta,
              summary: params.summary,
              seasonYm: getKstDateString().slice(0, 7),
              battleReplay: params.replay ?? null,
              createdAt: String(payload?.createdAt ?? new Date().toISOString()),
            },
            ...s.recentBattles,
          ].slice(0, 35)
        : s.recentBattles;

    const nextState: DeckArenaState = {
      ...s,
      myStats: nextStats,
      rankedUsedToday,
      recentBattles: nextBattles,
      missionProgress: {
        ...s.missionProgress,
        todayArenaBattles: s.missionProgress.todayArenaBattles + 1,
        todayArenaWins: s.missionProgress.todayArenaWins + (params.attackerWon ? 1 : 0),
        weekArenaBattles: s.missionProgress.weekArenaBattles + 1,
        weekArenaWins: s.missionProgress.weekArenaWins + (params.attackerWon ? 1 : 0),
      },
    };
    if (params.isRanked && profile) {
      nextState.coworkerDecks = patchOwnCoworkerDeck(nextState, profile.userId, profile.displayName, {
        rating: newRating,
        wins: nextStats.wins,
        losses: nextStats.losses,
      });
    }
    return nextState;
  });

  return { ok: true, newRating, ratingDelta, rankedUsedToday };
}

/** Master-only: uploads an illustration to Private Storage `card-art` and binds it to `deck_cards.image_path`. */
export async function uploadCardIllustration(
  card: DeckCard,
  file: File,
): Promise<{ ok: true; msg: string } | { ok: false; msg: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, msg: "서버 연결 설정이 필요해요." };

  if (file.size > 5 * 1024 * 1024) {
    return { ok: false, msg: "이미지는 5MB 이하 파일만 업로드할 수 있어요." };
  }

  const ext = (file.name.split(".").pop() || "webp").toLowerCase().replace(/[^a-z0-9]/g, "") || "webp";
  const path = `${card.seriesId}/${card.id}-${Date.now()}.${ext}`;

  const { error: upErr } = await client.storage.from("card-art").upload(path, file, {
    upsert: true,
    contentType: file.type || "image/webp",
  });
  if (upErr) {
    return { ok: false, msg: upErr.message || "스토리지 업로드에 실패했어요." };
  }

  const { error: rpcErr } = await client.rpc("set_deck_card_image", {
    p_card_id: card.id,
    p_image_path: path,
  });
  if (rpcErr) {
    return { ok: false, msg: rpcErr.message || "카드 이미지 경로 연결에 실패했어요." };
  }

  if (card.imagePath && card.imagePath !== path && !/^https?:\/\//i.test(card.imagePath)) {
    signedUrlCache.delete(card.imagePath);
    await client.storage.from("card-art").remove([card.imagePath]).catch(() => undefined);
  }

  catalogCache = null;
  await loadDeckArenaData(true, true);
  return { ok: true, msg: `${card.name} 일러스트를 등록했어요!` };
}

export async function removeCardIllustration(
  card: DeckCard,
): Promise<{ ok: true; msg: string } | { ok: false; msg: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, msg: "서버 연결 설정이 필요해요." };

  const prev = card.imagePath;
  const { error } = await client.rpc("set_deck_card_image", {
    p_card_id: card.id,
    p_image_path: "",
  });
  if (error) return { ok: false, msg: error.message || "이미지를 초기화하지 못했어요." };

  if (prev && !/^https?:\/\//i.test(prev)) {
    signedUrlCache.delete(prev);
    await client.storage.from("card-art").remove([prev]).catch(() => undefined);
  }

  catalogCache = null;
  await loadDeckArenaData(true, true);
  return { ok: true, msg: `${card.name} 카드를 기본 심볼 아트로 되돌렸어요.` };
}

export async function claimDailyAttendance(): Promise<
  | { ok: true; cycleDay: number; streak: number; rewardSummary: string }
  | { ok: false; msg: string }
> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, msg: "서버 연결 설정이 필요해요." };

  const { data, error } = await client.rpc("claim_daily_attendance");
  if (error) return { ok: false, msg: error.message || "출석 체크를 완료하지 못했어요." };

  const payload = data as {
    cycleDay?: number;
    streak?: number;
    totalDays?: number;
    rewardSummary?: string;
    shards?: number;
    packTickets?: number;
    premiumTickets?: number;
    accessoryBoxes?: number;
  };
  const kstDate = getKstDateString();

  deckArenaStore.update((s) => ({
    ...s,
    attendedToday: true,
    myStats: {
      ...s.myStats,
      shards: Number(payload?.shards ?? s.myStats.shards),
      packTickets: Number(payload?.packTickets ?? s.myStats.packTickets),
      premiumTickets: Number(payload?.premiumTickets ?? s.myStats.premiumTickets),
      accessoryBoxes: Number(payload?.accessoryBoxes ?? s.myStats.accessoryBoxes),
      attendanceStreak: Number(payload?.streak ?? s.myStats.attendanceStreak + 1),
      attendanceTotalDays: Number(payload?.totalDays ?? s.myStats.attendanceTotalDays + 1),
      lastAttendanceDate: kstDate,
    },
    missionProgress: {
      ...s.missionProgress,
      weekAttendanceDays: s.missionProgress.weekAttendanceDays + 1,
    },
  }));

  return {
    ok: true,
    cycleDay: Number(payload?.cycleDay ?? 1),
    streak: Number(payload?.streak ?? 1),
    rewardSummary: String(payload?.rewardSummary ?? "보상 지급 완료"),
  };
}

export async function claimArenaMission(
  missionKey: string,
): Promise<{ ok: true; rewardSummary: string } | { ok: false; msg: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, msg: "서버 연결 설정이 필요해요." };

  const { data, error } = await client.rpc("claim_arena_mission", { p_mission_key: missionKey });
  if (error) return { ok: false, msg: error.message || "미션 보상을 수령하지 못했어요." };

  const payload = data as {
    periodKey?: string;
    rewardSummary?: string;
    shards?: number;
    packTickets?: number;
    premiumTickets?: number;
    accessoryBoxes?: number;
  };
  const claimTag = `${payload?.periodKey ?? ""}:${missionKey}`;

  deckArenaStore.update((s) => ({
    ...s,
    missionClaims: payload?.periodKey && !s.missionClaims.includes(claimTag) ? [...s.missionClaims, claimTag] : s.missionClaims,
    myStats: {
      ...s.myStats,
      shards: Number(payload?.shards ?? s.myStats.shards),
      packTickets: Number(payload?.packTickets ?? s.myStats.packTickets),
      premiumTickets: Number(payload?.premiumTickets ?? s.myStats.premiumTickets),
      accessoryBoxes: Number(payload?.accessoryBoxes ?? s.myStats.accessoryBoxes),
    },
  }));

  return { ok: true, rewardSummary: String(payload?.rewardSummary ?? "보상 지급 완료") };
}

export async function claimAllArenaMissions(): Promise<
  | {
      ok: true;
      count: number;
      shardsAdded: number;
      ticketsAdded: number;
      premiumAdded: number;
      boxesAdded: number;
    }
  | { ok: false; msg: string }
> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, msg: "서버 연결 설정이 필요해요." };

  const { data, error } = await client.rpc("claim_all_arena_missions");
  if (error) return { ok: false, msg: error.message || "미션 일괄 수령에 실패했어요." };

  const p = data as {
    claimedKeys?: string[];
    count?: number;
    shardsAdded?: number;
    ticketsAdded?: number;
    premiumAdded?: number;
    boxesAdded?: number;
    shards?: number;
    packTickets?: number;
    premiumTickets?: number;
    accessoryBoxes?: number;
  };
  const claimedKeys = Array.isArray(p?.claimedKeys) ? p.claimedKeys.map(String) : [];

  deckArenaStore.update((s) => ({
    ...s,
    missionClaims: [...new Set([...s.missionClaims, ...claimedKeys])],
    myStats: {
      ...s.myStats,
      shards: Number(p?.shards ?? s.myStats.shards),
      packTickets: Number(p?.packTickets ?? s.myStats.packTickets),
      premiumTickets: Number(p?.premiumTickets ?? s.myStats.premiumTickets),
      accessoryBoxes: Number(p?.accessoryBoxes ?? s.myStats.accessoryBoxes),
    },
  }));

  return {
    ok: true,
    count: Number(p?.count ?? claimedKeys.length),
    shardsAdded: Number(p?.shardsAdded ?? 0),
    ticketsAdded: Number(p?.ticketsAdded ?? 0),
    premiumAdded: Number(p?.premiumAdded ?? 0),
    boxesAdded: Number(p?.boxesAdded ?? 0),
  };
}

export async function openAccessoryBox(): Promise<
  { ok: true; result: AccessoryDrawResult } | { ok: false; msg: string }
> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, msg: "서버 연결 설정이 필요해요." };

  const { data, error } = await client.rpc("open_accessory_box");
  if (error) return { ok: false, msg: error.message || "악세서리 상자를 열지 못했어요." };

  const p = data as Partial<AccessoryDrawResult>;
  const result: AccessoryDrawResult = {
    accessoryId: String(p.accessoryId ?? ""),
    isNew: Boolean(p.isNew),
    stars: Number(p.stars ?? 1),
    quantity: Number(p.quantity ?? 1),
    shardsGained: Number(p.shardsGained ?? 0),
    boxesRemaining: Number(p.boxesRemaining ?? 0),
    shards: Number(p.shards ?? 0),
  };
  const uid = authStore.get().profile?.userId;

  deckArenaStore.update((s) => {
    const myAccessories = result.accessoryId
      ? {
          ...s.myAccessories,
          [result.accessoryId]: {
            accessoryId: result.accessoryId,
            quantity: result.quantity,
            stars: result.stars,
          },
        }
      : s.myAccessories;
    return {
      ...s,
      myAccessories,
      coworkerAccessoryProgress: uid
        ? { ...s.coworkerAccessoryProgress, [uid]: myAccessories }
        : s.coworkerAccessoryProgress,
      myStats: {
        ...s.myStats,
        accessoryBoxes: result.boxesRemaining,
        shards: result.shards,
      },
    };
  });

  return { ok: true, result };
}

export async function setDeckAccessories(
  accessoryIds: string[],
): Promise<{ ok: true; equippedAccessoryIds: string[]; powerScore?: number } | { ok: false; msg: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, msg: "서버 연결 설정이 필요해요." };

  const { data, error } = await client.rpc("set_deck_accessories", { p_accessory_ids: accessoryIds });
  if (error) return { ok: false, msg: error.message || "악세서리 장착에 실패했어요." };

  const payload = data as { equippedAccessoryIds?: string[]; powerScore?: number };
  const equipped = Array.isArray(payload?.equippedAccessoryIds) ? payload.equippedAccessoryIds.map(String) : [];
  const profile = authStore.get().profile;

  deckArenaStore.update((s) => {
    if (!s.myDeck) return s;
    const powerScore = typeof payload?.powerScore === "number" ? payload.powerScore : s.myDeck.powerScore;
    const myDeck = { ...s.myDeck, equippedAccessoryIds: equipped, powerScore };
    const nextState: DeckArenaState = { ...s, myDeck };
    if (profile) {
      nextState.coworkerDecks = patchOwnCoworkerDeck(nextState, profile.userId, profile.displayName, {
        equippedAccessoryIds: equipped,
        powerScore,
      });
    }
    return nextState;
  });

  return {
    ok: true,
    equippedAccessoryIds: equipped,
    powerScore: typeof payload?.powerScore === "number" ? payload.powerScore : undefined,
  };
}

export async function exchangeShardsForItem(
  item: "pack_ticket" | "accessory_box",
): Promise<{ ok: true; item: "pack_ticket" | "accessory_box"; shards: number } | { ok: false; msg: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, msg: "서버 연결 설정이 필요해요." };

  const { data, error } = await client.rpc("exchange_shards_for_item", { p_item: item });
  if (error) return { ok: false, msg: error.message || "파편 교환에 실패했어요." };

  const payload = data as { shards?: number; packTickets?: number; accessoryBoxes?: number };
  deckArenaStore.update((s) => ({
    ...s,
    myStats: {
      ...s.myStats,
      shards: Number(payload?.shards ?? s.myStats.shards),
      packTickets: Number(payload?.packTickets ?? s.myStats.packTickets),
      accessoryBoxes: Number(payload?.accessoryBoxes ?? s.myStats.accessoryBoxes),
    },
  }));

  return {
    ok: true,
    item,
    shards: Number(payload?.shards ?? 0),
  };
}

export function resolveEquippedAccessories(
  accessoryIds: readonly string[],
  accessoriesMap: ReadonlyMap<string, DeckAccessory>,
  ownerProgress: Record<string, OwnedAccessoryProgress> | undefined,
): EquippedAccessoryEntry[] {
  const out: EquippedAccessoryEntry[] = [];
  for (const aid of accessoryIds) {
    const acc = accessoriesMap.get(aid);
    if (!acc) continue;
    const prog = ownerProgress?.[aid];
    out.push({
      accessory: acc,
      stars: prog?.stars ?? 1,
    });
  }
  return out;
}

export function resolveDeckEntries(
  slotCardIds: readonly string[],
  cardMap: ReadonlyMap<string, DeckCard>,
  ownerProgress: Record<string, OwnedCardProgress> | undefined,
): DeckSlotEntry[] {
  const out: DeckSlotEntry[] = [];
  for (const cid of slotCardIds) {
    const card = cardMap.get(cid);
    if (!card) continue;
    const prog = ownerProgress?.[cid];
    out.push({
      card,
      stars: prog?.stars ?? 1,
      hasFoil: prog?.hasFoil ?? false,
    });
  }
  return out;
}
