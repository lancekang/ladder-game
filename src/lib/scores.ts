"use client";

import { STORAGE_KEYS } from "./constants";
import type { HostRule } from "./host";
import { createLocalStore, useStore } from "./local-store";
import { rosterStore } from "./roster";
import { enqueueTeamScore } from "./team";

export type ScoreGame = "target" | "timing" | "dice";
export const SCORE_GAMES: readonly ScoreGame[] = ["target", "timing", "dice"];
export type RankMode = "total" | "best" | "latest";
export type RankScope = ScoreGame | "all";

export interface ScoreEntry {
  total: number;
  best: number;
  plays: number;
  latest: number;
  bestCombo: number;
  bestDiffMs: number | null;
  latestRoll: [number, number] | null;
  bestRoll: [number, number] | null;
}

export interface ScoreStore {
  activePlayer: string;
  target: Record<string, ScoreEntry>;
  timing: Record<string, ScoreEntry>;
  dice: Record<string, ScoreEntry>;
}

const emptyStore = (): ScoreStore => ({ activePlayer: "", target: {}, timing: {}, dice: {} });
const isObj = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object";

function parseScores(raw: unknown): ScoreStore {
  if (!isObj(raw)) return emptyStore();
  return {
    activePlayer: typeof raw.activePlayer === "string" ? raw.activePlayer : "",
    target: isObj(raw.target) ? (raw.target as ScoreStore["target"]) : {},
    timing: isObj(raw.timing) ? (raw.timing as ScoreStore["timing"]) : {},
    dice: isObj(raw.dice) ? (raw.dice as ScoreStore["dice"]) : {},
  };
}

export const scoreStore = createLocalStore<ScoreStore>(STORAGE_KEYS.scores, parseScores, emptyStore);

export function useScores(): ScoreStore {
  return useStore(scoreStore);
}

/** The selected player, falling back to the first roster member. */
export function resolveActivePlayer(store: ScoreStore, roster: readonly string[]): string {
  return roster.includes(store.activePlayer) ? store.activePlayer : (roster[0] ?? "");
}

export function getActivePlayer(): string {
  return resolveActivePlayer(scoreStore.get(), rosterStore.get());
}

export function selectPlayer(name: string) {
  scoreStore.update((s) => ({ ...s, activePlayer: name }));
}

export function recordScore(
  game: ScoreGame,
  name: string,
  points: number,
  extra: { combo?: number; diffMs?: number; targetMs?: number; roll?: [number, number] } = {},
): { entry: ScoreEntry; isNewBest: boolean } {
  const store = scoreStore.get();
  const prev: ScoreEntry = store[game][name] ?? {
    total: 0,
    best: 0,
    plays: 0,
    bestCombo: 0,
    bestDiffMs: null,
    latest: 0,
    latestRoll: null,
    bestRoll: null,
  };
  const isNewBest = points > prev.best;
  const entry: ScoreEntry = {
    ...prev,
    total: prev.total + points,
    plays: prev.plays + 1,
    latest: points,
  };
  if (isNewBest) {
    entry.best = points;
    if (extra.roll) entry.bestRoll = extra.roll;
  }
  if (extra.roll) entry.latestRoll = extra.roll;
  if (typeof extra.combo === "number" && extra.combo > entry.bestCombo) entry.bestCombo = extra.combo;
  if (typeof extra.diffMs === "number" && (entry.bestDiffMs === null || extra.diffMs < entry.bestDiffMs)) {
    entry.bestDiffMs = extra.diffMs;
  }
  scoreStore.set({ ...store, activePlayer: name, [game]: { ...store[game], [name]: entry } });
  // Local first; the team upload (if a team is joined) is queued and retried.
  enqueueTeamScore(game, name, points, extra);
  return { entry, isNewBest };
}

/** Clears one game's records; other games (and the selected player) are kept. */
export function resetGameScores(game: ScoreGame) {
  scoreStore.update((s) => ({ ...s, [game]: {} }));
}

export interface RankRow {
  name: string;
  primary: number;
  sub: string;
  tie?: number;
}

const fmt = (n: number) => n.toLocaleString();

export function buildRankRows(store: ScoreStore, scope: RankScope, mode: RankMode): RankRow[] {
  const rows: RankRow[] = [];
  if (scope === "all") {
    const names = new Set([...Object.keys(store.target), ...Object.keys(store.timing)]);
    names.forEach((name) => {
      const t = store.target[name] ?? { total: 0, plays: 0 };
      const m = store.timing[name] ?? { total: 0, plays: 0 };
      const plays = t.plays + m.plays;
      if (plays > 0) {
        rows.push({
          name,
          primary: t.total + m.total,
          sub: `표적 ${fmt(t.total)} + 타이밍 ${fmt(m.total)} (${plays}판)`,
        });
      }
    });
  } else if (scope === "dice") {
    Object.entries(store.dice).forEach(([name, rec]) => {
      if (!rec?.plays) return;
      const primary = mode === "latest" ? rec.latest : mode === "best" ? rec.best : rec.total;
      const rollTxt = rec.latestRoll ? `최근 ${rec.latestRoll[0]}+${rec.latestRoll[1]}` : "";
      const bestTxt = rec.bestRoll ? `최고 ${rec.best} (${rec.bestRoll[0]}+${rec.bestRoll[1]})` : `최고 ${rec.best}`;
      const sub =
        mode === "latest"
          ? `${rollTxt} · ${bestTxt} · ${rec.plays}판`
          : mode === "best"
            ? `${bestTxt} · 누적 ${rec.total} · ${rec.plays}판`
            : `최고 ${rec.best} · ${rec.plays}판`;
      rows.push({ name, primary, sub, tie: rec.best });
    });
  } else {
    Object.entries(store[scope]).forEach(([name, rec]) => {
      if (!rec?.plays) return;
      const primary = mode === "best" ? rec.best : rec.total;
      let sub =
        scope === "target"
          ? `최고 ${fmt(rec.best)} · 최대 ${rec.bestCombo}콤보`
          : `최고 ${fmt(rec.best)} · 최소오차 ${rec.bestDiffMs === null ? "-" : (rec.bestDiffMs / 1000).toFixed(2) + "s"}`;
      if (mode === "best") sub = `누적 ${fmt(rec.total)} · ${rec.plays}판`;
      else sub += ` · ${rec.plays}판`;
      rows.push({ name, primary, sub });
    });
  }
  rows.sort((a, b) => b.primary - a.primary || (b.tie ?? 0) - (a.tie ?? 0) || a.name.localeCompare(b.name, "ko"));
  return rows;
}

/** Players who have a record, sorted for host assignment (low = lowest score first). */
export function sortedScorePlayers(store: ScoreStore, game: ScoreGame, mode: RankMode, rule: HostRule): string[] {
  const entries = Object.entries(store[game] ?? {})
    .filter(([, r]) => r && r.plays > 0)
    .map(([name, r]) => ({ name, val: mode === "latest" ? r.latest : mode === "best" ? r.best : r.total, tie: r.best || 0 }));
  entries.sort((a, b) => (rule === "low" ? a.val - b.val || a.tie - b.tie : b.val - a.val || b.tie - a.tie));
  return entries.map((e) => e.name);
}
