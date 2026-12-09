"use client";

import { STORAGE_KEYS } from "./constants";
import { createLocalStore, createMemoryStore, useStore } from "./local-store";
import { RpcError, rpc, teamRankingEnabled } from "./supabase-rpc";
import type { ScoreEntry, ScoreGame, ScoreStore } from "./scores";

/* ---------------------------------------------------------------- team membership */

export interface Team {
  code: string;
  name: string;
}

const isObj = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object";

const teamStore = createLocalStore<Team | null>(
  STORAGE_KEYS.team,
  (raw) => (isObj(raw) && typeof raw.code === "string" && typeof raw.name === "string" ? { code: raw.code, name: raw.name } : null),
  () => null,
);

/** The joined team, or null (always null when Supabase is not configured). */
export function useTeam(): Team | null {
  const team = useStore(teamStore);
  return teamRankingEnabled ? team : null;
}

export async function createTeam(name: string): Promise<Team> {
  const rows = await rpc<Team[]>("create_team", { p_name: name });
  if (!rows[0]) throw new RpcError("팀을 만들지 못했어요.", "server");
  teamStore.set(rows[0]);
  return rows[0];
}

export async function joinTeam(code: string): Promise<Team> {
  const rows = await rpc<Team[]>("join_team", { p_code: code });
  if (!rows[0]) throw new RpcError("팀 코드를 찾을 수 없어요.", "rejected", "P0002");
  teamStore.set(rows[0]);
  return rows[0];
}

export function leaveTeam() {
  teamStore.set(null);
}

/* ---------------------------------------------------------------- outbox (local-first upload) */

interface PendingRun {
  id: string;
  code: string;
  player: string;
  game: ScoreGame;
  score: number;
  meta: Record<string, unknown>;
}

const outboxStore = createLocalStore<PendingRun[]>(
  STORAGE_KEYS.teamOutbox,
  (raw) => (Array.isArray(raw) ? (raw.filter((r) => isObj(r) && typeof r.code === "string") as PendingRun[]) : []),
  () => [],
);

export const usePendingCount = () => useStore(outboxStore).length;

/** Called by recordScore: the local record is already saved; queue the upload. */
export function enqueueTeamScore(game: ScoreGame, player: string, score: number, meta: Record<string, unknown>) {
  const team = teamStore.get();
  if (!teamRankingEnabled || !team) return;
  const run: PendingRun = { id: crypto.randomUUID(), code: team.code, player, game, score, meta };
  outboxStore.update((q) => [...q, run]);
  void flushTeamScores();
}

let flushing = false;

/**
 * Sends queued runs in order. Network / server errors stop the loop and keep
 * the queue for a later retry; runs the server rejects are dropped.
 */
export async function flushTeamScores(): Promise<{ sent: number; dropped: number }> {
  let sent = 0;
  let dropped = 0;
  if (flushing || !teamRankingEnabled) return { sent, dropped };
  flushing = true;
  try {
    for (;;) {
      const next = outboxStore.get()[0];
      if (!next) break;
      try {
        await rpc<number>("submit_score", {
          p_code: next.code,
          p_player: next.player,
          p_game: next.game,
          p_score: next.score,
          p_meta: next.meta,
        });
        sent++;
      } catch (e) {
        if (e instanceof RpcError && e.kind === "rejected") dropped++;
        else break;
      }
      outboxStore.update((q) => q.filter((r) => r.id !== next.id));
    }
  } finally {
    flushing = false;
  }
  if (sent) invalidateBoards();
  return { sent, dropped };
}

/* ---------------------------------------------------------------- leaderboard */

export type TeamPeriod = "all" | "month";
export type TeamScores = Pick<ScoreStore, "target" | "timing" | "dice">;

interface BoardState {
  status: "idle" | "loading" | "ok" | "error";
  data: TeamScores;
  error?: string;
  fetchedAt: number;
}

interface LeaderboardRow {
  game: ScoreGame;
  player_name: string;
  plays: number;
  total: number;
  best: number;
  latest: number;
  best_combo: number;
  best_diff_ms: number | null;
  latest_roll: [number, number] | null;
  best_roll: [number, number] | null;
}

const emptyScores = (): TeamScores => ({ target: {}, timing: {}, dice: {} });
const EMPTY: BoardState = { status: "idle", data: emptyScores(), fetchedAt: 0 };
const STALE_MS = 30_000;

const boardsStore = createMemoryStore<Record<string, BoardState>>(() => ({}));
const boardKey = (code: string, period: TeamPeriod) => `${code}|${period}`;

function periodRange(period: TeamPeriod): { p_from: string | null; p_to: string | null } {
  if (period === "all") return { p_from: null, p_to: null };
  const now = new Date();
  return {
    p_from: new Date(now.getFullYear(), now.getMonth(), 1).toISOString(),
    p_to: new Date(now.getFullYear(), now.getMonth() + 1, 1).toISOString(),
  };
}

function toScores(rows: LeaderboardRow[]): TeamScores {
  const out = emptyScores();
  for (const r of rows) {
    if (!(r.game in out)) continue;
    const entry: ScoreEntry = {
      total: Number(r.total),
      best: r.best,
      plays: r.plays,
      latest: r.latest,
      bestCombo: r.best_combo ?? 0,
      bestDiffMs: r.best_diff_ms,
      latestRoll: r.latest_roll,
      bestRoll: r.best_roll,
    };
    out[r.game][r.player_name] = entry;
  }
  return out;
}

export async function loadTeamBoard(code: string, period: TeamPeriod, force = false) {
  const key = boardKey(code, period);
  const prev = boardsStore.get()[key] ?? EMPTY;
  if (prev.status === "loading") return;
  if (!force && prev.status === "ok" && Date.now() - prev.fetchedAt < STALE_MS) return;
  boardsStore.update((b) => ({ ...b, [key]: { ...prev, status: "loading", error: undefined } }));
  try {
    const rows = await rpc<LeaderboardRow[]>("get_leaderboard", { p_code: code, ...periodRange(period) });
    boardsStore.update((b) => ({ ...b, [key]: { status: "ok", data: toScores(rows), fetchedAt: Date.now() } }));
  } catch (e) {
    const error = e instanceof Error ? e.message : "랭킹을 불러오지 못했어요.";
    boardsStore.update((b) => ({ ...b, [key]: { ...prev, status: "error", error } }));
  }
}

/** Marks every cached board stale; mounted boards refetch on their next render pass. */
function invalidateBoards() {
  boardsStore.update((b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, { ...v, fetchedAt: 0 }])));
}

export function useTeamBoard(code: string | null, period: TeamPeriod): BoardState {
  const boards = useStore(boardsStore);
  return code ? (boards[boardKey(code, period)] ?? EMPTY) : EMPTY;
}
