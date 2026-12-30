"use client";

import { useEffect, useRef, useState } from "react";
import { useScoreChallenge } from "@/components/player-picker";
import { Button } from "@/components/ui/button";
import { useRoster } from "@/lib/roster";
import {
  type RankMode,
  type RankScope,
  type ScoreGame,
  buildRankRows,
  resetGameScores,
  resolveActivePlayer,
  useScores,
} from "@/lib/scores";
import { cn } from "@/lib/utils";

export interface RankTab {
  scope: RankScope;
  mode: RankMode;
  label: string;
}

const GAME_LABEL: Record<ScoreGame, string> = {
  target: "표적 터치",
  timing: "정밀 타이밍",
  dice: "주사위 2번",
};
const MEDALS = ["🥇", "🥈", "🥉"];

interface RankingBoardProps {
  game: ScoreGame;
  title: string;
  tabs: RankTab[];
  /** Reports the reset confirmation to the game's status line. */
  onReset: (msg: string) => void;
}

/**
 * Option B Right-Column Local Session Board:
 * - Hidden (`null`) during "🏅 공식 개인" mode so `.play-grid` automatically stays 2-column and gives the PC game stage maximum width.
 * - Shown during "👥 함께 하기" local multi-player mode with live session rankings and local score reset.
 */
export function RankingBoard({ game, title, tabs, onReset }: RankingBoardProps) {
  const { isOfficial } = useScoreChallenge(game);
  const scores = useScores();
  const roster = useRoster();
  const [view, setView] = useState(tabs[0]);
  const [armed, setArmed] = useState(false);
  const armTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(armTimer.current), []);

  if (isOfficial) return null;

  const rows = buildRankRows(scores, view.scope, view.mode).slice(0, 20);
  const active = resolveActivePlayer(scores, roster);

  const handleReset = () => {
    clearTimeout(armTimer.current);
    if (!armed) {
      setArmed(true);
      armTimer.current = setTimeout(() => setArmed(false), 4000);
      return;
    }
    setArmed(false);
    resetGameScores(game);
    onReset(`${GAME_LABEL[game]} 로컬 기록을 초기화했어요. 공식 서버 랭킹은 유지됩니다.`);
  };

  return (
    <div className="ranking-area ink-box flex min-w-0 flex-col rounded-2xl p-3 sm:p-4">
      <div className="mb-3 flex min-h-9 flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-bold">{title}</h3>
        <span className="rounded-sm border border-primary-line bg-secondary px-2 py-0.5 text-[11px] font-extrabold text-secondary-foreground">
          이 기기 로컬
        </span>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        {tabs.map((t) => {
          const pressed = t.scope === view.scope && t.mode === view.mode;
          return (
            <button
              key={t.label}
              type="button"
              aria-pressed={pressed}
              onClick={() => setView(t)}
              className={cn(
                "min-h-10 flex-1 rounded-lg border border-control px-2 py-1.5 text-xs font-bold whitespace-nowrap",
                pressed ? "border-ink bg-primary text-primary-foreground" : "border-control bg-primary-soft text-foreground",
              )}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      <ol className="grid gap-2">
        {rows.length === 0 ? (
          <li className="rounded-lg bg-well p-[18px] text-center text-[13px] text-subtle">
            아직 함께 하기 기록이 없어요. 차례대로 도전해 보세요!
          </li>
        ) : (
          rows.map((row, idx) => (
            <li
              key={row.name}
              className={cn(
                "flex items-center justify-between gap-2.5 rounded-lg border px-3.5 py-2.5 text-[13px]",
                idx === 0 ? "border-warn-line bg-warn-soft font-extrabold" : "border-border bg-well",
                row.name === active && "border-2 border-primary",
              )}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="min-w-[26px] text-center font-black">{idx < 3 ? MEDALS[idx] : idx + 1}</span>
                <span className="break-words">{row.name}</span>
              </div>
              <div className="shrink-0 text-right tabular-nums">
                <strong className="block text-[15px]">{row.primary.toLocaleString()}점</strong>
                <small className="block text-[11px] font-semibold text-muted-foreground">{row.sub}</small>
              </div>
            </li>
          ))
        )}
      </ol>

      <div className="mt-auto flex pt-3">
        <Button variant="danger" className="ml-auto min-h-10 px-3 text-xs" onClick={handleReset}>
          {armed ? `${GAME_LABEL[game]} 로컬 기록 삭제 확인` : `${GAME_LABEL[game]} 기록 초기화`}
        </Button>
      </div>
    </div>
  );
}
