"use client";

import { authStore, onAuthProfileChange } from "./auth";
import { STORAGE_KEYS } from "./constants";
import { createLocalStore, createMemoryStore, useStore } from "./local-store";
import type { ScoreGame } from "./scores";
import { getSupabaseClient, supabaseEnabled } from "./supabase";

export type ScorePlayMode = "official" | "together";
export type RankingPeriod = "month" | "last-month" | "all";

const isObj = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object";

/* ---------------- Play Mode & Dock State ---------------- */

const playModeStore = createLocalStore<ScorePlayMode>(
  STORAGE_KEYS.scorePlayMode,
  (raw) => (raw === "together" ? "together" : "official"),
  () => "official",
);

export function usePickedScorePlayMode(): ScorePlayMode {
  return useStore(playModeStore);
}

export function setScorePlayMode(mode: ScorePlayMode) {
  playModeStore.set(mode);
}

const rankingDockStore = createLocalStore<{ open: boolean }>(
  STORAGE_KEYS.rankingDock,
  (raw) => ({ open: Boolean((raw as { open?: unknown })?.open) }),
  () => ({ open: false }),
);

export const useRankingDock = () => useStore(rankingDockStore);

export function setRankingDockOpen(open: boolean) {
  rankingDockStore.set({ open });
}

/* ---------------- Offline-Resilient Official Score Outbox ---------------- */

export interface PendingPersonalRun {
  id: string;
  userId: string;
  game: ScoreGame;
  score: number;
  meta: Record<string, unknown>;
  playedAt: string;
}

function newUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const outboxStore = createLocalStore<PendingPersonalRun[]>(
  STORAGE_KEYS.personalOutbox,
  (raw) =>
    Array.isArray(raw)
      ? (raw.filter(
          (r) =>
            isObj(r) &&
            typeof r.id === "string" &&
            typeof r.userId === "string" &&
            typeof r.game === "string" &&
            typeof r.score === "number",
        ) as PendingPersonalRun[])
      : [],
  () => [],
);

export function useMyPendingScoreCount(): number {
  const queue = useStore(outboxStore);
  const uid = useStore(authStore).profile?.userId;
  if (!uid) return 0;
  return queue.filter((r) => r.userId === uid).length;
}

export interface SubmitScoreFeedback {
  queued: boolean;
  isNewBest: boolean;
  best: number;
  total: number;
  plays: number;
}

/**
 * Records an official personal score run for the authenticated @dfluid.kr user.
 * Queues locally first so offline or rate-limited submissions are never lost.
 */
export function recordOfficialPersonalScore(
  game: ScoreGame,
  score: number,
  extra: { combo?: number; diffMs?: number; targetMs?: number; hard?: boolean; roll?: [number, number] } = {},
): SubmitScoreFeedback | null {
  const profile = authStore.get().profile;
  if (!supabaseEnabled || !profile) return null;

  const meta: Record<string, unknown> = {};
  if (typeof extra.combo === "number") meta.combo = extra.combo;
  if (typeof extra.diffMs === "number") meta.diffMs = extra.diffMs;
  if (typeof extra.targetMs === "number") meta.targetMs = extra.targetMs;
  if (typeof extra.hard === "boolean") meta.hard = extra.hard;
  if (extra.roll) meta.roll = extra.roll;

  // Compute immediate optimistic PB against cached month snapshot so celebration works without lag.
  const monthSnap = snapshotsStore.get().month?.data;
  const me = monthSnap?.players.find((p) => p.userId === profile.userId);
  const prevBest =
    game === "target"
      ? (me?.targetBest ?? null)
      : game === "timing"
        ? (me?.timingBest ?? null)
        : (me?.diceBest ?? null);
  const prevTotal =
    game === "target"
      ? (me?.targetTotal ?? 0)
      : game === "timing"
        ? (me?.timingTotal ?? 0)
        : (me?.diceTotal ?? 0);
  const prevPlays =
    game === "target"
      ? (me?.targetPlays ?? 0)
      : game === "timing"
        ? (me?.timingPlays ?? 0)
        : (me?.dicePlays ?? 0);

  const isNewBest = prevBest === null || score > prevBest;
  const run: PendingPersonalRun = {
    id: newUuid(),
    userId: profile.userId,
    game,
    score,
    meta,
    playedAt: new Date().toISOString(),
  };

  outboxStore.update((q) => [...q, run]);
  void flushPersonalScores();

  return {
    queued: true,
    isNewBest,
    best: prevBest === null ? score : Math.max(prevBest, score),
    total: prevTotal + score,
    plays: prevPlays + 1,
  };
}

export interface FlushPersonalResult {
  sent: number;
  dropped: number;
  busy?: boolean;
}

let flushing = false;

export async function flushPersonalScores(): Promise<FlushPersonalResult> {
  if (flushing || !supabaseEnabled) return { sent: 0, dropped: 0, busy: flushing };
  const profile = authStore.get().profile;
  if (!profile) return { sent: 0, dropped: 0 };

  flushing = true;
  try {
    if (typeof navigator !== "undefined" && navigator.locks) {
      const res = await navigator.locks.request(
        "dfluid-personal-score-flush",
        { ifAvailable: true },
        (lock) => (lock ? flushForUser(profile.userId) : null),
      );
      return res ?? { sent: 0, dropped: 0, busy: true };
    }
    return await flushForUser(profile.userId);
  } finally {
    flushing = false;
  }
}

async function flushForUser(userId: string): Promise<FlushPersonalResult> {
  const supabase = getSupabaseClient();
  if (!supabase) return { sent: 0, dropped: 0 };

  let sent = 0;
  let dropped = 0;

  for (;;) {
    const next = outboxStore.get().find((r) => r.userId === userId);
    if (!next) break;

    const { error } = await supabase.rpc("submit_personal_score", {
      p_game: next.game,
      p_score: next.score,
      p_meta: next.meta,
      p_client_id: next.id,
      p_played_at: next.playedAt,
    });

    if (!error) {
      sent++;
      outboxStore.update((q) => q.filter((r) => r.id !== next.id));
      continue;
    }

    // 22023 = invalid game/score payload: drop permanently so queue is not wedged.
    if (error.code === "22023") {
      dropped++;
      outboxStore.update((q) => q.filter((r) => r.id !== next.id));
      continue;
    }

    // Rate limit (P0001), auth refresh, missing migration, or network error: stop and retry later.
    break;
  }

  if (sent > 0) {
    invalidateRankingSnapshots();
    void loadRankingSnapshot("month", true);
  }

  return { sent, dropped };
}

/* ---------------- Ranking Snapshot Store ---------------- */

export interface PlayerRankingRow {
  userId: string;
  playerName: string;
  memberId: string | null;
  squadId: string | null;
  squadName: string | null;
  overallRank: number;
  totalGp: number;
  skillGp: number;
  gamesPlayed: number;
  totalPlays: number;
  targetGp: number;
  targetRank: number | null;
  targetBest: number | null;
  targetTotal: number;
  targetPlays: number;
  targetBestCombo: number;
  targetLatest: number | null;
  timingGp: number;
  timingRank: number | null;
  timingBest: number | null;
  timingTotal: number;
  timingPlays: number;
  timingBestDiffMs: number | null;
  timingBestHard: boolean;
  timingLatest: number | null;
  diceGp: number;
  diceRank: number | null;
  diceBest: number | null;
  diceTotal: number;
  dicePlays: number;
  diceDoubleCount: number;
  diceBestRoll: [number, number] | null;
  diceLatestRoll: [number, number] | null;
  diceLatest: number | null;
}

export interface SquadStandingRow {
  squadId: string;
  squadName: string;
  squadRank: number;
  squadScore: number;
  aceAvgGp: number;
  unityBonus: number;
  memberCount: number;
  activeMembers: number;
  totalPlays: number;
  topK: number;
  targetAvgGp: number;
  timingAvgGp: number;
  diceAvgGp: number;
  mvpName: string | null;
  mvpGp: number | null;
}

export interface RecentScoreRun {
  id: number;
  game: ScoreGame;
  score: number;
  meta: {
    combo?: number;
    diffMs?: number;
    targetMs?: number;
    hard?: boolean;
    roll?: [number, number];
    double?: boolean;
  };
  playedAt: string;
}

export interface RankingSnapshot {
  topK: number;
  players: PlayerRankingRow[];
  squads: SquadStandingRow[];
  myRecent: RecentScoreRun[];
}

export interface SnapshotState {
  status: "idle" | "loading" | "ok" | "error";
  data: RankingSnapshot;
  error?: string;
  fetchedAt: number;
}

const emptySnapshot = (): RankingSnapshot => ({
  topK: 3,
  players: [],
  squads: [],
  myRecent: [],
});

const EMPTY_STATE: SnapshotState = {
  status: "idle",
  data: emptySnapshot(),
  fetchedAt: 0,
};

const STALE_MS = 30_000;
let snapshotGen = 0;

const snapshotsStore = createMemoryStore<Record<RankingPeriod, SnapshotState>>(() => ({
  month: EMPTY_STATE,
  "last-month": EMPTY_STATE,
  all: EMPTY_STATE,
}));

function periodBounds(period: RankingPeriod): { p_from: string | null; p_to: string | null } {
  if (period === "all") return { p_from: null, p_to: null };
  const now = new Date();
  if (period === "last-month") {
    return {
      p_from: new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString(),
      p_to: new Date(now.getFullYear(), now.getMonth(), 1).toISOString(),
    };
  }
  return {
    p_from: new Date(now.getFullYear(), now.getMonth(), 1).toISOString(),
    p_to: new Date(now.getFullYear(), now.getMonth() + 1, 1).toISOString(),
  };
}

export function getPeriodLabel(period: RankingPeriod): string {
  const now = new Date();
  if (period === "month") {
    return `${now.getFullYear()}년 ${now.getMonth() + 1}월 (이번 달)`;
  }
  if (period === "last-month") {
    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    return `${prev.getFullYear()}년 ${prev.getMonth() + 1}월 (지난달)`;
  }
  return "전체 누적 (명예의 전당)";
}

function asRoll(v: unknown): [number, number] | null {
  if (Array.isArray(v) && v.length === 2 && typeof v[0] === "number" && typeof v[1] === "number") {
    return [v[0], v[1]];
  }
  return null;
}

function parseSnapshot(raw: unknown): RankingSnapshot {
  if (!isObj(raw)) return emptySnapshot();
  const topK = typeof raw.top_k === "number" ? raw.top_k : 3;

  const players: PlayerRankingRow[] = Array.isArray(raw.players)
    ? raw.players.filter(isObj).map((p) => ({
        userId: String(p.user_id ?? ""),
        playerName: String(p.player_name ?? "구성원"),
        memberId: typeof p.member_id === "string" ? p.member_id : null,
        squadId: typeof p.squad_id === "string" ? p.squad_id : null,
        squadName: typeof p.squad_name === "string" ? p.squad_name : null,
        overallRank: Number(p.overall_rank ?? 1),
        totalGp: Number(p.total_gp ?? 0),
        skillGp: Number(p.skill_gp ?? 0),
        gamesPlayed: Number(p.games_played ?? 0),
        totalPlays: Number(p.total_plays ?? 0),
        targetGp: Number(p.target_gp ?? 0),
        targetRank: typeof p.target_rank === "number" ? p.target_rank : null,
        targetBest: typeof p.target_best === "number" ? p.target_best : null,
        targetTotal: Number(p.target_total ?? 0),
        targetPlays: Number(p.target_plays ?? 0),
        targetBestCombo: Number(p.target_best_combo ?? 0),
        targetLatest: typeof p.target_latest === "number" ? p.target_latest : null,
        timingGp: Number(p.timing_gp ?? 0),
        timingRank: typeof p.timing_rank === "number" ? p.timing_rank : null,
        timingBest: typeof p.timing_best === "number" ? p.timing_best : null,
        timingTotal: Number(p.timing_total ?? 0),
        timingPlays: Number(p.timing_plays ?? 0),
        timingBestDiffMs: typeof p.timing_best_diff_ms === "number" ? p.timing_best_diff_ms : null,
        timingBestHard: Boolean(p.timing_best_hard),
        timingLatest: typeof p.timing_latest === "number" ? p.timing_latest : null,
        diceGp: Number(p.dice_gp ?? 0),
        diceRank: typeof p.dice_rank === "number" ? p.dice_rank : null,
        diceBest: typeof p.dice_best === "number" ? p.dice_best : null,
        diceTotal: Number(p.dice_total ?? 0),
        dicePlays: Number(p.dice_plays ?? 0),
        diceDoubleCount: Number(p.dice_double_count ?? 0),
        diceBestRoll: asRoll(p.dice_best_roll),
        diceLatestRoll: asRoll(p.dice_latest_roll),
        diceLatest: typeof p.dice_latest === "number" ? p.dice_latest : null,
      }))
    : [];

  const squads: SquadStandingRow[] = Array.isArray(raw.squads)
    ? raw.squads.filter(isObj).map((s) => ({
        squadId: String(s.squad_id ?? ""),
        squadName: String(s.squad_name ?? ""),
        squadRank: Number(s.squad_rank ?? 1),
        squadScore: Number(s.squad_score ?? 0),
        aceAvgGp: Number(s.ace_avg_gp ?? 0),
        unityBonus: Number(s.unity_bonus ?? 0),
        memberCount: Number(s.member_count ?? 0),
        activeMembers: Number(s.active_members ?? 0),
        totalPlays: Number(s.total_plays ?? 0),
        topK: Number(s.top_k ?? topK),
        targetAvgGp: Number(s.target_avg_gp ?? 0),
        timingAvgGp: Number(s.timing_avg_gp ?? 0),
        diceAvgGp: Number(s.dice_avg_gp ?? 0),
        mvpName: typeof s.mvp_name === "string" ? s.mvp_name : null,
        mvpGp: typeof s.mvp_gp === "number" ? s.mvp_gp : null,
      }))
    : [];

  const myRecent: RecentScoreRun[] = Array.isArray(raw.my_recent)
    ? raw.my_recent
        .filter((r): r is Record<string, unknown> => isObj(r) && typeof r.game === "string")
        .map((r) => {
          const metaObj = isObj(r.meta) ? r.meta : {};
          return {
            id: Number(r.id ?? 0),
            game: r.game as ScoreGame,
            score: Number(r.score ?? 0),
            meta: {
              combo: typeof metaObj.combo === "number" ? metaObj.combo : undefined,
              diffMs: typeof metaObj.diffMs === "number" ? metaObj.diffMs : undefined,
              targetMs: typeof metaObj.targetMs === "number" ? metaObj.targetMs : undefined,
              hard: typeof metaObj.hard === "boolean" ? metaObj.hard : undefined,
              roll: asRoll(metaObj.roll) ?? undefined,
              double: typeof metaObj.double === "boolean" ? metaObj.double : undefined,
            },
            playedAt: String(r.played_at ?? ""),
          };
        })
    : [];

  return { topK, players, squads, myRecent };
}

export async function loadRankingSnapshot(period: RankingPeriod, force = false): Promise<void> {
  const supabase = getSupabaseClient();
  const auth = authStore.get();
  if (!supabase || auth.status !== "authenticated" || !auth.profile) return;

  const prev = snapshotsStore.get()[period] ?? EMPTY_STATE;
  if (!force && prev.status === "loading") return;
  if (!force && prev.status === "ok" && Date.now() - prev.fetchedAt < STALE_MS) return;

  snapshotsStore.update((all) => ({
    ...all,
    [period]: { ...prev, status: "loading", error: undefined },
  }));

  const gen = snapshotGen;
  const { data, error } = await supabase.rpc("get_ranking_snapshot", periodBounds(period));

  if (error) {
    const msg =
      error.code === "PGRST202" || error.code === "42883"
        ? "Supabase에 최신 랭킹 SQL 마이그레이션을 먼저 적용해 주세요."
        : error.message || "공식 랭킹을 불러오지 못했어요.";
    snapshotsStore.update((all) => ({
      ...all,
      [period]: { ...prev, status: "error", error: msg },
    }));
    return;
  }

  const parsed = parseSnapshot(data);
  const fetchedAt = gen === snapshotGen ? Date.now() : 0;
  snapshotsStore.update((all) => ({
    ...all,
    [period]: { status: "ok", data: parsed, fetchedAt },
  }));
}

export function invalidateRankingSnapshots() {
  snapshotGen++;
  snapshotsStore.update((all) => ({
    month: { ...all.month, fetchedAt: 0 },
    "last-month": { ...all["last-month"], fetchedAt: 0 },
    all: { ...all.all, fetchedAt: 0 },
  }));
}

export function useRankingSnapshot(period: RankingPeriod): SnapshotState {
  const all = useStore(snapshotsStore);
  return all[period] ?? EMPTY_STATE;
}

/* ---------------- Per-Game Sorted Rows Helper ---------------- */

export interface GameRankingItem {
  userId: string;
  rank: number;
  playerName: string;
  squadId: string | null;
  squadName: string | null;
  primary: number;
  sub: string;
  gp: number;
  isHard?: boolean;
}

const fmt = (n: number) => n.toLocaleString("ko-KR");

export function buildOfficialGameRows(
  players: readonly PlayerRankingRow[],
  game: ScoreGame,
  mode: "best" | "total",
  squadFilterId: string = "all",
): GameRankingItem[] {
  const filtered = players.filter((p) => {
    const plays =
      game === "target" ? p.targetPlays : game === "timing" ? p.timingPlays : p.dicePlays;
    if (plays <= 0) return false;
    if (squadFilterId !== "all" && p.squadId !== squadFilterId) return false;
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (game === "target") {
      const pa = mode === "best" ? (a.targetBest ?? 0) : a.targetTotal;
      const pb = mode === "best" ? (b.targetBest ?? 0) : b.targetTotal;
      return pb - pa || b.targetBestCombo - a.targetBestCombo || a.playerName.localeCompare(b.playerName, "ko");
    }
    if (game === "timing") {
      const pa = mode === "best" ? (a.timingBest ?? 0) : a.timingTotal;
      const pb = mode === "best" ? (b.timingBest ?? 0) : b.timingTotal;
      const da = a.timingBestDiffMs ?? 999999;
      const db = b.timingBestDiffMs ?? 999999;
      return pb - pa || da - db || a.playerName.localeCompare(b.playerName, "ko");
    }
    const pa = mode === "best" ? (a.diceBest ?? 0) : a.diceTotal;
    const pb = mode === "best" ? (b.diceBest ?? 0) : b.diceTotal;
    return pb - pa || b.diceDoubleCount - a.diceDoubleCount || a.playerName.localeCompare(b.playerName, "ko");
  });

  let currentRank = 1;
  return sorted.map((p, idx) => {
    if (game === "target") {
      const primary = mode === "best" ? (p.targetBest ?? 0) : p.targetTotal;
      if (idx > 0) {
        const prev = sorted[idx - 1];
        const prevPrimary = mode === "best" ? (prev.targetBest ?? 0) : prev.targetTotal;
        if (primary !== prevPrimary || p.targetBestCombo !== prev.targetBestCombo) {
          currentRank = idx + 1;
        }
      }
      const sub =
        mode === "best"
          ? `최대 ${p.targetBestCombo}콤보 · 누적 ${fmt(p.targetTotal)}점 · ${p.targetPlays}판`
          : `최고 ${fmt(p.targetBest ?? 0)}점 · 최대 ${p.targetBestCombo}콤보 · ${p.targetPlays}판`;
      return {
        userId: p.userId,
        rank: currentRank,
        playerName: p.playerName,
        squadId: p.squadId,
        squadName: p.squadName,
        primary,
        sub,
        gp: p.targetGp,
      };
    }

    if (game === "timing") {
      const primary = mode === "best" ? (p.timingBest ?? 0) : p.timingTotal;
      const diffTxt = p.timingBestDiffMs === null ? "-" : `${(p.timingBestDiffMs / 1000).toFixed(2)}s(${p.timingBestDiffMs}ms)`;
      if (idx > 0) {
        const prev = sorted[idx - 1];
        const prevPrimary = mode === "best" ? (prev.timingBest ?? 0) : prev.timingTotal;
        if (primary !== prevPrimary || p.timingBestDiffMs !== prev.timingBestDiffMs) {
          currentRank = idx + 1;
        }
      }
      const sub =
        mode === "best"
          ? `최소오차 ${diffTxt} · 누적 ${fmt(p.timingTotal)}점 · ${p.timingPlays}판`
          : `최고 ${fmt(p.timingBest ?? 0)}점 · 최소오차 ${diffTxt} · ${p.timingPlays}판`;
      return {
        userId: p.userId,
        rank: currentRank,
        playerName: p.playerName,
        squadId: p.squadId,
        squadName: p.squadName,
        primary,
        sub,
        gp: p.timingGp,
        isHard: p.timingBestHard,
      };
    }

    const primary = mode === "best" ? (p.diceBest ?? 0) : p.diceTotal;
    if (idx > 0) {
      const prev = sorted[idx - 1];
      const prevPrimary = mode === "best" ? (prev.diceBest ?? 0) : prev.diceTotal;
      if (primary !== prevPrimary || p.diceDoubleCount !== prev.diceDoubleCount) {
        currentRank = idx + 1;
      }
    }
    const rollTxt = p.diceBestRoll ? `${p.diceBest} (${p.diceBestRoll[0]}+${p.diceBestRoll[1]})` : `${p.diceBest ?? 0}`;
    const sub =
      mode === "best"
        ? `최고 ${rollTxt} · 더블 ${p.diceDoubleCount}회 · 누적 ${fmt(p.diceTotal)}점 (${p.dicePlays}판)`
        : `최고 ${rollTxt} · 더블 ${p.diceDoubleCount}회 · ${p.dicePlays}판`;
    return {
      userId: p.userId,
      rank: currentRank,
      playerName: p.playerName,
      squadId: p.squadId,
      squadName: p.squadName,
      primary,
      sub,
      gp: p.diceGp,
    };
  });
}

let rankingBound = false;
export function bindPersonalRankingSync() {
  if (rankingBound || typeof window === "undefined") return;
  rankingBound = true;

  onAuthProfileChange((profile) => {
    if (!profile) {
      snapshotGen++;
      snapshotsStore.set({
        month: EMPTY_STATE,
        "last-month": EMPTY_STATE,
        all: EMPTY_STATE,
      });
      return;
    }
    void flushPersonalScores();
    void loadRankingSnapshot("month");
  });

  if (authStore.get().status === "authenticated" && authStore.get().profile) {
    void flushPersonalScores();
    void loadRankingSnapshot("month");
  }
}
