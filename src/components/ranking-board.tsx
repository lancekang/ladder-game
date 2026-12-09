"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { HostAssignBar } from "@/components/host-assign";
import { TeamBar } from "@/components/team-bar";
import { type TeamPeriod, loadTeamBoard, useTeam, useTeamBoard } from "@/lib/team";
import { cn } from "@/lib/utils";
import { assignHostsList, currentHostDays, hostSettingsStore } from "@/lib/host";
import { rosterStore, useRoster } from "@/lib/roster";
import {
  type RankMode,
  type RankScope,
  type ScoreGame,
  type ScoreStore,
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

type Source = "local" | "team-all" | "team-month";
const SOURCES: { id: Source; label: string }[] = [
  { id: "local", label: "이 브라우저" },
  { id: "team-all", label: "팀 전체" },
  { id: "team-month", label: "팀 이번 달" },
];

/**
 * Leaderboard with view tabs and host assignment. Shows this browser's records,
 * or — once a team is joined — the shared team records (all time / this month).
 */
export function RankingBoard({ game, title, tabs, assignLabel, assignHint, onReset }: RankingBoardProps) {
  const scores = useScores();
  const roster = useRoster();
  const team = useTeam();
  const [view, setView] = useState(tabs[0]);
  const [pickedSource, setSource] = useState<Source>("team-all");
  const [armed, setArmed] = useState(false);
  const armTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const source: Source = team ? pickedSource : "local";
  const period: TeamPeriod = source === "team-month" ? "month" : "all";
  const board = useTeamBoard(team?.code ?? null, period);
  const isTeam = source !== "local";

  // Fetch (or refetch after uploads mark the cache stale) while a team view is shown.
  useEffect(() => {
    if (team && isTeam) void loadTeamBoard(team.code, period);
  }, [team, isTeam, period, board.fetchedAt]);

  const data: ScoreStore = isTeam ? { activePlayer: "", ...board.data } : scores;
  const rows = buildRankRows(data, view.scope, view.mode).slice(0, 20);
  const active = resolveActivePlayer(scores, roster);
  const sourceLabel = SOURCES.find((s) => s.id === source)!.label;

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
    const ranked = sortedScorePlayers(isTeam ? data : scoreStore.get(), scopeGame, view.mode, rule);
    const days = currentHostDays();
    const minNeeded = Math.min(days.length, rosterStore.get().length);
    if (!days.length) return { ok: false, msg: "배정할 근무일이 없습니다." };
    if (ranked.length < minNeeded) {
      return {
        ok: false,
        msg: `${sourceLabel} 기록에는 ${ranked.length}명만 있어요. ${days.length}일 배정을 위해 최소 ${minNeeded}명이 플레이해 주세요!`,
      };
    }
    return assignHostsList(ranked, `${GAME_LABEL[game]} ${sourceLabel} ${rule === "low" ? "낮은 점수 순" : "높은 점수 순"}`);
  };

  const emptyText = isTeam
    ? board.status === "loading" && board.fetchedAt === 0
      ? "팀 랭킹을 불러오는 중…"
      : board.status === "error"
        ? board.error
        : source === "team-month"
          ? "이번 달 팀 기록이 아직 없어요."
          : "아직 팀 기록이 없어요. 첫 기록을 올려 보세요!"
    : "아직 기록이 없어요. 첫 번째 도전을 시작해 보세요!";

  return (
    <div className="mt-[22px] border-t-[1.5px] border-dashed border-well-line pt-[18px]">
      <TeamBar />

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
        <h3 className="text-base font-bold">{title}</h3>
        {team && (
          <div role="group" aria-label="랭킹 범위" className="flex rounded-lg border-[1.5px] border-ink bg-field p-0.5">
            {SOURCES.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={source === s.id}
                onClick={() => setSource(s.id)}
                className={cn(
                  "min-h-8 rounded-md px-2.5 text-xs font-bold",
                  source === s.id ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-primary-soft",
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
        )}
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
                "min-h-9 rounded-lg border-[1.5px] px-3 py-1.5 text-[13px] font-bold",
                pressed ? "border-ink bg-primary text-primary-foreground" : "border-primary-line bg-primary-soft text-foreground",
              )}
            >
              {t.label}
            </button>
          );
        })}
        {isTeam ? (
          <Button
            variant="outline"
            className="ml-auto h-9 px-3 text-xs"
            disabled={board.status === "loading"}
            onClick={() => team && void loadTeamBoard(team.code, period, true)}
          >
            {board.status === "loading" ? "불러오는 중…" : "↻ 새로고침"}
          </Button>
        ) : (
          <Button variant="danger" className="ml-auto h-9 px-3 text-xs" onClick={handleReset} aria-live="polite">
            {armed ? `${GAME_LABEL[game]} 기록 삭제 확인` : `${GAME_LABEL[game]} 기록 초기화`}
          </Button>
        )}
      </div>

      <ol className="grid gap-2" aria-live="polite" aria-busy={isTeam && board.status === "loading"}>
        {rows.length === 0 ? (
          <li
            className={cn(
              "rounded-xl p-[18px] text-center text-[13px]",
              isTeam && board.status === "error" ? "bg-danger-soft text-danger" : "bg-well text-subtle",
            )}
          >
            {emptyText}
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
