"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { HostAssignBar } from "@/components/host-assign";
import { cn } from "@/lib/utils";
import { assignHostsList, currentHostDays, hostSettingsStore } from "@/lib/host";
import { rosterStore, useRoster } from "@/lib/roster";
import {
  type RankMode,
  type RankScope,
  type ScoreGame,
  buildRankRows,
  resetGameScores,
  resolveActivePlayer,
  scoreStore,
  sortedScorePlayers,
  useScores,
} from "@/lib/scores";

export interface RankTab {
  scope: RankScope;
  mode: RankMode;
  label: string;
}

const GAME_LABEL: Record<ScoreGame, string> = { target: "표적 터치", timing: "정밀 타이밍", dice: "주사위 2번" };
const MEDALS = ["🥇", "🥈", "🥉"];

interface RankingBoardProps {
  game: ScoreGame;
  title: string;
  tabs: RankTab[];
  assignLabel: string;
  assignHint: string;
  /** Reports the reset confirmation to the game's status line. */
  onReset: (msg: string) => void;
}

/** Browser-local leaderboard with view tabs, two-step reset, and host assignment. */
export function RankingBoard({ game, title, tabs, assignLabel, assignHint, onReset }: RankingBoardProps) {
  const scores = useScores();
  const roster = useRoster();
  const [view, setView] = useState(tabs[0]);
  const [armed, setArmed] = useState(false);
  const armTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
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
    onReset(`${GAME_LABEL[game]} 기록을 초기화했어요. 다른 게임 기록은 그대로예요.`);
  };

  const assign = () => {
    const rule = hostSettingsStore.get().rule;
    // "종합" view has no single-game ordering, so fall back to this game's records.
    const scopeGame = view.scope === "all" ? game : view.scope;
    const ranked = sortedScorePlayers(scoreStore.get(), scopeGame, view.mode, rule);
    const days = currentHostDays();
    const minNeeded = Math.min(days.length, rosterStore.get().length);
    if (!days.length) return { ok: false, msg: "배정할 근무일이 없습니다." };
    if (ranked.length < minNeeded) {
      return {
        ok: false,
        msg: `현재 ${ranked.length}명만 기록이 있어요. ${days.length}일 배정을 위해 최소 ${minNeeded}명이 플레이해 주세요!`,
      };
    }
    return assignHostsList(ranked, `${GAME_LABEL[game]} ${rule === "low" ? "낮은 점수 순" : "높은 점수 순"}`);
  };

  return (
    <div className="mt-[22px] border-t-[1.5px] border-dashed border-well-line pt-[18px]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
        <h3 className="text-base font-bold">{title}</h3>
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((t) => {
            const pressed = t.scope === view.scope && t.mode === view.mode;
            return (
              <button
                key={t.label}
                type="button"
                aria-pressed={pressed}
                onClick={() => setView(t)}
                className={cn(
                  "min-h-9 rounded-lg border-[1.5px] px-3 py-1.5 text-[13px] font-bold",
                  pressed ? "border-ink bg-primary text-primary-foreground" : "border-primary-line bg-primary-soft text-foreground",
                )}
              >
                {t.label}
              </button>
            );
          })}
          <Button variant="danger" className="h-9 px-3 text-xs" onClick={handleReset} aria-live="polite">
            {armed ? `${GAME_LABEL[game]} 기록 삭제 확인` : `${GAME_LABEL[game]} 기록 초기화`}
          </Button>
        </div>
      </div>

      <ol className="grid gap-2" aria-live="polite">
        {rows.length === 0 ? (
          <li className="rounded-xl bg-well p-[18px] text-center text-[13px] text-subtle">
            아직 기록이 없어요. 첫 번째 도전을 시작해 보세요!
          </li>
        ) : (
          rows.map((row, idx) => (
            <li
              key={row.name}
              className={cn(
                "flex items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 text-[13px]",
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

      <HostAssignBar hint={assignHint} label={assignLabel} onAssign={assign} />
    </div>
  );
}
