"use client";

import { authStore, onAuthProfileChange } from "./auth";
import {
  type AccessoryEffectKey,
  type CardClass,
  type CardRarity,
  type DeckAccessory,
  type DeckCard,
  type DeckSeries,
  type DeckSlotEntry,
  type EquippedAccessoryEntry,
  type OwnedAccessoryProgress,
  type OwnedCardProgress,
  RARITY_ORDER,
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
  createdAt: string;
}

export interface DeckArenaState {
  status: "idle" | "loading" | "ready" | "error";
  errorMessage: string | null;
  series: DeckSeries[];
  cards: DeckCard[];
  accessories: DeckAccessory[];
  artUrls: Record<string, string>; // imagePath -> signedUrl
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
  claimedToday: PackSource[];
  attendedToday: boolean;
  missionClaims: string[]; // "D:YYYY-MM-DD:mission_key" or "W:YYYY-MM-DD:mission_key"
  missionProgress: MissionProgress;
  todayScoreRuns: number;
  todayDistinctScoreGames: number;
  rankedUsedToday: number;
  coworkerDecks: SavedUserDeck[];
  coworkerCardProgress: Record<string, Record<string, OwnedCardProgress>>; // userId -> cardId -> progress
  coworkerAccessoryProgress: Record<string, Record<string, OwnedAccessoryProgress>>; // userId -> accessoryId -> progress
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
  // ISO Monday start in KST to match Postgres date_trunc('week', v_today::timestamp)
  const kstMidnightUtc = new Date(`${kstDate}T00:00:00Z`);
  const dayOfWeek = kstMidnightUtc.getUTCDay(); // 0=Sun..6=Sat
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

/** Fetches all rows from a Supabase table beyond PostgREST's default 1,000-row cap. */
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

let inflightLoad: Promise<void> | null = null;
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

export async function loadDeckArenaData(force = false): Promise<void> {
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

      const [
        seriesRes,
        cardsRes,
        accessoriesRes,
        allStatsRes,
        allUserCardsRes,
        allUserAccRes,
        claimsRes,
        weekClaimsRes,
        attendanceWeekRes,
        missionClaimsRes,
        weekRunsRes,
        myWeekBattlesRes,
        decksRes,
        profilesRes,
        membersRes,
        squadsRes,
        battlesRes,
      ] = await Promise.all([
        client.from("deck_series").select("*").order("sort_order", { ascending: true }),
        fetchAllRows((from, to) =>
          client.from("deck_cards").select("*").order("sort_order", { ascending: true }).order("id", { ascending: true }).range(from, to),
        ),
        client.from("deck_accessories").select("*").order("sort_order", { ascending: true }),
        client.from("user_card_stats").select("*"),
        fetchAllRows((from, to) =>
          client
            .from("user_cards")
            .select("user_id, card_id, quantity, stars, has_foil")
            .order("user_id", { ascending: true })
            .order("card_id", { ascending: true })
            .range(from, to),
        ),
        fetchAllRows((from, to) =>
          client
            .from("user_accessories")
            .select("user_id, accessory_id, quantity, stars")
            .order("user_id", { ascending: true })
            .order("accessory_id", { ascending: true })
            .range(from, to),
        ),
        client.from("user_pack_claims").select("source").eq("user_id", uid).eq("kst_date", kstDate),
        client.from("user_pack_claims").select("id", { count: "exact", head: true }).eq("user_id", uid).gte("kst_date", weekStartDate),
        client.from("user_attendance_logs").select("kst_date, cycle_day").eq("user_id", uid).gte("kst_date", weekStartDate),
        client.from("user_mission_claims").select("period_key, mission_key").eq("user_id", uid).in("period_key", [dailyPeriodKey, weeklyPeriodKey]),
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
        client.from("user_decks").select("*").order("updated_at", { ascending: false }),
        client.from("profiles").select("user_id, display_name, member_id"),
        client.from("squad_members").select("id, squad_id, name"),
        client.from("squads").select("id, name"),
        client.from("deck_battles").select("*").order("created_at", { ascending: false }).limit(25),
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
        rarity: ((r.rarity as DeckAccessory["rarity"]) ?? "N"),
        emblem: String(r.emblem ?? "💍"),
        effectKey: (r.effect_key as AccessoryEffectKey) ?? "team_hp_pct",
        effectValue: Number(r.effect_value ?? 0.05),
        effectDesc: String(r.effect_desc ?? ""),
        accentHue: Number(r.accent_hue ?? 250),
        sortOrder: Number(r.sort_order ?? 0),
      }));

      const imagePaths = cards.map((c) => c.imagePath).filter((p): p is string => Boolean(p));
      const artUrls = await resolveArtSignedUrls(imagePaths);

      // Map user profiles -> squad names
      const squadById = new Map<string, string>();
      for (const sq of squadsRes.data ?? []) {
        squadById.set(String(sq.id), String(sq.name));
      }
      const memberById = new Map<string, { squadId: string; name: string }>();
      for (const m of membersRes.data ?? []) {
        memberById.set(String(m.id), { squadId: String(m.squad_id), name: String(m.name) });
      }
      const profileById = new Map<string, { displayName: string; squadId: string | null; squadName: string | null }>();
      for (const p of profilesRes.data ?? []) {
        const m = p.member_id ? memberById.get(String(p.member_id)) : undefined;
        const sqId = m?.squadId ?? null;
        profileById.set(String(p.user_id), {
          displayName: m?.name ?? String(p.display_name ?? "구성원"),
          squadId: sqId,
          squadName: sqId ? (squadById.get(sqId) ?? null) : null,
        });
      }

      // Stats
      const statsByUser = new Map<string, UserArenaStats>();
      for (const st of allStatsRes.data ?? []) {
        statsByUser.set(String(st.user_id), {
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
        });
      }
      const myStats = statsByUser.get(uid) ?? DEFAULT_STATS;

      // User card ownership (mine + coworkers for battle snapshot stars/foils)
      const coworkerCardProgress: Record<string, Record<string, OwnedCardProgress>> = {};
      for (const uc of allUserCardsRes.data ?? []) {
        const owner = String(uc.user_id);
        const cid = String(uc.card_id);
        coworkerCardProgress[owner] ??= {};
        coworkerCardProgress[owner][cid] = {
          cardId: cid,
          quantity: Number(uc.quantity ?? 1),
          stars: Number(uc.stars ?? 1),
          hasFoil: Boolean(uc.has_foil),
        };
      }
      const myCards = coworkerCardProgress[uid] ?? {};

      // User accessory ownership (mine + coworkers for battle buffs)
      const coworkerAccessoryProgress: Record<string, Record<string, OwnedAccessoryProgress>> = {};
      for (const ua of allUserAccRes.data ?? []) {
        const owner = String(ua.user_id);
        const aid = String(ua.accessory_id);
        coworkerAccessoryProgress[owner] ??= {};
        coworkerAccessoryProgress[owner][aid] = {
          accessoryId: aid,
          quantity: Number(ua.quantity ?? 1),
          stars: Number(ua.stars ?? 1),
        };
      }
      const myAccessories = coworkerAccessoryProgress[uid] ?? {};

      // Claims & score missions today + weekly progress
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

      // Decks
      let myDeck: DeckArenaState["myDeck"] = null;
      const coworkerDecks: SavedUserDeck[] = [];
      for (const d of decksRes.data ?? []) {
        const owner = String(d.user_id);
        const slots = Array.isArray(d.slot_card_ids) ? d.slot_card_ids.map(String) : [];
        if (slots.length !== 5) continue;
        const accIds = Array.isArray(d.equipped_accessory_ids) ? d.equipped_accessory_ids.map(String).slice(0, 2) : [];
        const pInfo = profileById.get(owner);
        const st = statsByUser.get(owner) ?? DEFAULT_STATS;
        const item: SavedUserDeck = {
          userId: owner,
          displayName: pInfo?.displayName ?? "구성원",
          squadId: pInfo?.squadId ?? null,
          squadName: pInfo?.squadName ?? null,
          deckName: String(d.deck_name ?? "대표 올스타 덱"),
          slotCardIds: slots,
          equippedAccessoryIds: accIds,
          totalCost: Number(d.total_cost ?? 0),
          powerScore: Number(d.power_score ?? 0),
          rating: st.rating,
          wins: st.wins,
          losses: st.losses,
          defenseWins: st.defenseWins,
          updatedAt: String(d.updated_at ?? ""),
        };
        coworkerDecks.push(item);
        if (owner === uid) {
          myDeck = {
            deckName: item.deckName,
            slotCardIds: item.slotCardIds,
            equippedAccessoryIds: item.equippedAccessoryIds,
            totalCost: item.totalCost,
            powerScore: item.powerScore,
          };
        }
      }

      coworkerDecks.sort((a, b) => b.rating - a.rating || b.powerScore - a.powerScore);

      // Recent battles feed
      const recentBattles: BattleLogEntry[] = [];
      for (const b of battlesRes.data ?? []) {
        const attId = String(b.attacker_id);
        const defId = b.defender_id ? String(b.defender_id) : null;
        recentBattles.push({
          id: Number(b.id),
          attackerId: attId,
          attackerName: profileById.get(attId)?.displayName ?? "구성원",
          defenderId: defId,
          defenderName: String(b.defender_name ?? "상대"),
          isRanked: Boolean(b.is_ranked),
          attackerWon: Boolean(b.attacker_won),
          ratingDelta: Number(b.rating_delta ?? 0),
          summary: String(b.summary ?? ""),
          createdAt: String(b.created_at ?? ""),
        });
      }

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
        series,
        cards,
        accessories,
        artUrls,
        myStats,
        myCards,
        myAccessories,
        myDeck,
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
    signedUrlCache.clear();
    deckArenaStore.set(INITIAL_STATE);
  } else if (deckArenaStore.get().status !== "idle") {
    void loadDeckArenaData(true);
  }
});

/* ---------------- Mutations via Server-Authoritative RPCs ---------------- */

export async function claimAndOpenPack(
  source: PackSource,
): Promise<{ ok: true; drawn: DrawnCardResult[]; shards: number } | { ok: false; msg: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, msg: "서버 연결 설정이 필요해요." };

  const { data, error } = await client.rpc("claim_and_open_pack", { p_source: source });
  if (error) return { ok: false, msg: error.message || "팩을 개봉하지 못했어요." };

  const payload = data as {
    drawn?: DrawnCardResult[];
    shards?: number;
  };
  const drawn = Array.isArray(payload?.drawn) ? payload.drawn : [];
  await loadDeckArenaData(true);
  return { ok: true, drawn, shards: Number(payload?.shards ?? 0) };
}

export async function craftCardWithShards(
  cardId: string,
): Promise<{ ok: true; stars: number; shardsRemaining: number } | { ok: false; msg: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, msg: "서버 연결 설정이 필요해요." };

  const { data, error } = await client.rpc("craft_deck_card", { p_card_id: cardId });
  if (error) return { ok: false, msg: error.message || "카드 제작에 실패했어요." };

  const payload = data as { stars?: number; shardsRemaining?: number };
  await loadDeckArenaData(true);
  return {
    ok: true,
    stars: Number(payload?.stars ?? 1),
    shardsRemaining: Number(payload?.shardsRemaining ?? 0),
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

  const payload = data as { totalCost?: number; powerScore?: number };
  await loadDeckArenaData(true);
  return {
    ok: true,
    totalCost: Number(payload?.totalCost ?? 0),
    powerScore: Number(payload?.powerScore ?? 0),
  };
}

export async function recordAsyncBattleResult(params: {
  defenderId: string | null;
  defenderName: string;
  isRanked: boolean;
  seed: number;
  attackerWon: boolean;
  summary: string;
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
  });
  if (error) return { ok: false, msg: error.message || "전투 결과를 기록하지 못했어요." };

  const payload = data as { newRating?: number; ratingDelta?: number; rankedUsedToday?: number };
  await loadDeckArenaData(true);
  return {
    ok: true,
    newRating: Number(payload?.newRating ?? 1000),
    ratingDelta: Number(payload?.ratingDelta ?? 0),
    rankedUsedToday: Number(payload?.rankedUsedToday ?? 0),
  };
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

  await loadDeckArenaData(true);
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

  await loadDeckArenaData(true);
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

  const payload = data as { cycleDay?: number; streak?: number; rewardSummary?: string };
  await loadDeckArenaData(true);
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

  const payload = data as { rewardSummary?: string };
  await loadDeckArenaData(true);
  return {
    ok: true,
    rewardSummary: String(payload?.rewardSummary ?? "보상 지급 완료"),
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
  await loadDeckArenaData(true);
  return {
    ok: true,
    result: {
      accessoryId: String(p.accessoryId ?? ""),
      isNew: Boolean(p.isNew),
      stars: Number(p.stars ?? 1),
      quantity: Number(p.quantity ?? 1),
      shardsGained: Number(p.shardsGained ?? 0),
      boxesRemaining: Number(p.boxesRemaining ?? 0),
      shards: Number(p.shards ?? 0),
    },
  };
}

export async function setDeckAccessories(
  accessoryIds: string[],
): Promise<{ ok: true; equippedAccessoryIds: string[] } | { ok: false; msg: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, msg: "서버 연결 설정이 필요해요." };

  const { data, error } = await client.rpc("set_deck_accessories", { p_accessory_ids: accessoryIds });
  if (error) return { ok: false, msg: error.message || "악세서리 장착에 실패했어요." };

  const payload = data as { equippedAccessoryIds?: string[] };
  await loadDeckArenaData(true);
  return {
    ok: true,
    equippedAccessoryIds: Array.isArray(payload?.equippedAccessoryIds) ? payload.equippedAccessoryIds : [],
  };
}

export async function exchangeShardsForItem(
  item: "pack_ticket" | "accessory_box",
): Promise<{ ok: true; item: "pack_ticket" | "accessory_box"; shards: number } | { ok: false; msg: string }> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, msg: "서버 연결 설정이 필요해요." };

  const { data, error } = await client.rpc("exchange_shards_for_item", { p_item: item });
  if (error) return { ok: false, msg: error.message || "파편 교환에 실패했어요." };

  const payload = data as { shards?: number };
  await loadDeckArenaData(true);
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

/** Resolves a SavedUserDeck into 5 concrete DeckSlotEntry objects using live card catalog & user upgrade progress. */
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
