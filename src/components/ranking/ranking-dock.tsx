"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDownIcon, LogIn, RefreshCw, Trophy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { openAuthDialog, useAuth } from "@/lib/auth";
import {
  type RankingPeriod,
  buildOfficialGameRows,
  flushPersonalScores,
  loadRankingSnapshot,
  setRankingDockOpen,
  useMyPendingScoreCount,
  useRankingDock,
  useRankingSnapshot,
} from "@/lib/personal-ranking";
import type { ScoreGame } from "@/lib/scores";
import { cn } from "@/lib/utils";

const GAME_TITLE: Record<ScoreGame, string> = {
  target: "표적 터치",
  timing: "정밀 타이밍",
  dice: "주사위 2번",
};

const MEDALS = ["🥇", "🥈", "🥉"];

/**
 * Collapsible official ranking panel placed directly below `HostDock` on score game pages.
 * Keeps the PC game board wide while giving instant access to official standings & squad battles.
 */
export default function RankingDock({ game }: { game: ScoreGame }) {
  const auth = useAuth();
  const { open } = useRankingDock();
  const [period, setPeriod] = useState<"month" | "all">("month");
  const [metric, setMetric] = useState<"best" | "total">("best");

  const monthSnap = useRankingSnapshot("month");
  const activeSnap = useRankingSnapshot(period as RankingPeriod);
  const pendingCount = useMyPendingScoreCount();

  useEffect(() => {
    if (!auth.isAuthenticated) return;
    void loadRankingSnapshot("month");
  }, [auth.isAuthenticated]);

  useEffect(() => {
    if (!auth.isAuthenticated || !open) return;
    void loadRankingSnapshot(period);
  }, [auth.isAuthenticated, open, period]);

  if (!auth.supabaseEnabled) return null;

  if (!auth.isAuthenticated) {
    return (
      <section
        aria-label="공식 랭킹 안내"
        className="ranking-dock ink-box mb-3 flex min-h-12 flex-wrap items-center justify-between gap-2 rounded-2xl bg-card px-3 py-1.5 md:mb-4 md:px-4"
      >
        <span className="flex min-w-0 items-baseline gap-2">
          <span className="shrink-0 text-sm font-black">🏆 공식 랭킹</span>
          <span className="truncate text-xs text-subtle">
            @dfluid.kr 로그인 시 {GAME_TITLE[game]} 공식 순위와 스쿼드 대항전에 자동 기록돼요.
          </span>
        </span>
        <button
          type="button"
          onClick={() => openAuthDialog(`${GAME_TITLE[game]} 공식 랭킹에 도전하려면 사내 메일로 로그인해 주세요.`)}
          className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg border-[1.5px] border-ink bg-primary px-3 py-1 text-xs font-extrabold text-primary-foreground shadow-[0_2px_0_var(--color-ink-shadow)]"
        >
          <LogIn className="size-3.5" aria-hidden />
          사내 로그인
        </button>
      </section>
    );
  }

  const monthRows = buildOfficialGameRows(monthSnap.data.players, game, "best");
  const monthLeader = monthRows[0];
  const myMonthRow = monthRows.find((r) => r.userId === auth.profile?.userId);

  const activeRows = buildOfficialGameRows(activeSnap.data.players, game, metric);
  const topRows = activeRows.slice(0, 10);
  const myActiveRow = activeRows.find((r) => r.userId === auth.profile?.userId);
  const myOutsideTop = myActiveRow && myActiveRow.rank > 10;
  const squads = activeSnap.data.squads;
  const myRecentForGame = activeSnap.data.myRecent.filter((r) => r.game === game).slice(0, 4);

  return (
    <section
      aria-label={`${GAME_TITLE[game]} 공식 랭킹`}
      className="ranking-dock ink-box mb-3 scroll-mt-3 rounded-2xl bg-card px-3 py-0.5 md:mb-4 md:px-4 md:py-1.5"
    >
      <div className="flex min-h-11 items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={open}
          aria-controls="ranking-dock-body"
          onClick={() => setRankingDockOpen(!open)}
          className="flex min-h-11 min-w-0 flex-1 items-center justify-between gap-3 text-left"
        >
          <span className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <span className="shrink-0 text-sm font-black">🏆 공식 랭킹</span>
            <span className="truncate text-xs text-foreground tabular-nums">
              {monthLeader ? (
                <>
                  이달 1위 <strong>🥇 {monthLeader.playerName}</strong> {monthLeader.primary.toLocaleString()}점
                  {myMonthRow && (
                    <span className="text-primary-ink">
                      {" "}
                      · 내 순위 <strong>{myMonthRow.rank}위</strong> ({myMonthRow.primary.toLocaleString()}점)
                    </span>
                  )}
                </>
              ) : monthSnap.status === "loading" && monthSnap.fetchedAt === 0 ? (
                "공식 랭킹을 불러오는 중…"
              ) : (
                `이달 첫 ${GAME_TITLE[game]} 공식 기록의 주인공이 되어 보세요!`
              )}
              {pendingCount > 0 && (
                <span className="ml-2 rounded-sm border border-warn-line bg-warn-soft px-1.5 py-0.5 text-[11px] font-extrabold text-warn-ink">
                  전송 대기 {pendingCount}건
                </span>
              )}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1 rounded-lg border-[1.5px] border-ink bg-field px-3 py-1.5 text-xs font-bold">
            {open ? "접기" : "펼치기"}
            <ChevronDownIcon className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden />
          </span>
        </button>

        <Link
          href="/rankings/"
          prefetch={false}
          aria-label="전체 공식 랭킹 페이지로 이동"
          title="전체 공식 랭킹 시스템 보기"
          className="hidden min-h-9 shrink-0 items-center gap-1 rounded-lg border border-control bg-field px-2.5 py-1.5 text-xs font-bold text-foreground hover:bg-muted sm:inline-flex"
        >
          <Trophy className="size-3.5 text-primary" aria-hidden />
          <span>전체 랭킹</span>
        </Link>
      </div>

      {open && (
        <div id="ranking-dock-body" className="mt-3 space-y-3.5 border-t-[1.5px] border-dashed border-primary-line pt-3.5 pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <div role="group" aria-label="랭킹 기간" className="flex rounded-lg border-[1.5px] border-ink bg-field p-0.5">
                {(
                  [
                    { id: "month", label: "이번 달" },
                    { id: "all", label: "전체 누적" },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={period === p.id}
                    onClick={() => setPeriod(p.id)}
                    className={cn(
                      "min-h-8 rounded-md px-2.5 text-xs font-bold",
                      period === p.id ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-primary-soft",
                    )}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div role="group" aria-label="정렬 기준" className="flex rounded-lg border border-control bg-field p-0.5">
                {(
                  [
                    { id: "best", label: "최고 기록 (실력)" },
                    { id: "total", label: "누적 점수 (활동)" },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={metric === m.id}
                    onClick={() => setMetric(m.id)}
                    className={cn(
                      "min-h-8 rounded-md px-2.5 text-xs font-bold",
                      metric === m.id ? "bg-secondary font-black text-secondary-foreground" : "text-subtle hover:text-foreground",
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {pendingCount > 0 && (
                <Button
                  type="button"
                  variant="soft"
                  size="sm"
                  className="min-h-9 px-2.5 text-xs font-bold"
                  onClick={async () => {
                    const r = await flushPersonalScores();
                    if (r.sent > 0) toast.success(`대기 중이던 기록 ${r.sent}건을 반영했어요.`);
                  }}
                >
                  대기 {pendingCount}건 전송
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-9 bg-field px-2.5 text-xs font-bold"
                disabled={activeSnap.status === "loading"}
                onClick={() => void loadRankingSnapshot(period, true)}
              >
                <RefreshCw className={cn("size-3.5", activeSnap.status === "loading" && "animate-spin")} aria-hidden />
                새로고침
              </Button>
              <Button asChild variant="outline" size="sm" className="min-h-9 bg-field px-2.5 text-xs font-bold sm:hidden">
                <Link href="/rankings/" prefetch={false}>
                  전체 랭킹 →
                </Link>
              </Button>
            </div>
          </div>

          {activeSnap.status === "error" ? (
            <p role="alert" className="rounded-lg border border-danger-line bg-danger-soft px-3.5 py-3 text-xs font-bold text-danger">
              {activeSnap.error}
            </p>
          ) : (
            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
              <div className="space-y-2">
                <h3 className="text-xs font-extrabold tracking-wide text-subtle">
                  {GAME_TITLE[game]} 개인 TOP 10
                </h3>
                {topRows.length === 0 ? (
                  <p className="rounded-lg bg-well px-4 py-6 text-center text-xs text-subtle">
                    아직 등록된 공식 기록이 없어요. 첫 번째 도전을 시작해 보세요!
                  </p>
                ) : (
                  <ol className="grid gap-1.5 tabular-nums">
                    {topRows.map((row) => {
                      const isMe = row.userId === auth.profile?.userId;
                      return (
                        <li
                          key={row.userId}
                          className={cn(
                            "flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs",
                            row.rank === 1 ? "border-warn-line bg-warn-soft" : "border-border bg-field",
                            isMe && "border-2 border-primary",
                          )}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="w-7 shrink-0 text-center text-sm font-black">
                              {row.rank <= 3 ? MEDALS[row.rank - 1] : `${row.rank}위`}
                            </span>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <strong className="font-extrabold text-foreground">{row.playerName}</strong>
                                {row.squadName && (
                                  <span className="rounded-sm border border-border bg-well px-1.5 py-0.5 text-[10px] font-bold text-subtle">
                                    {row.squadName.replace(/\s*스쿼드$/, "")}
                                  </span>
                                )}
                                {row.isHard && (
                                  <span className="rounded-sm border border-primary-line bg-secondary px-1.5 py-0.5 text-[10px] font-extrabold text-secondary-foreground">
                                    🕶️ 하드
                                  </span>
                                )}
                                {isMe && (
                                  <span className="rounded-sm bg-primary px-1.5 py-0.5 text-[10px] font-black text-primary-foreground">
                                    나
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 text-[11px] text-subtle">{row.sub}</p>
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <strong className="block text-sm font-black text-foreground">
                              {row.primary.toLocaleString()}점
                            </strong>
                            {metric === "best" && (
                              <span className="text-[11px] font-extrabold text-primary-ink">+{row.gp} GP</span>
                            )}
                          </div>
                        </li>
                      );
                    })}
                    {myOutsideTop && myActiveRow && (
                      <li className="mt-1 flex items-center justify-between gap-2 rounded-lg border-2 border-primary bg-muted px-3 py-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="w-7 text-center font-black">{myActiveRow.rank}위</span>
                          <strong className="font-extrabold">{myActiveRow.playerName} (내 순위)</strong>
                        </div>
                        <strong className="font-black">{myActiveRow.primary.toLocaleString()}점</strong>
                      </li>
                    )}
                  </ol>
                )}
              </div>

              <div className="space-y-3">
                <div className="rounded-2xl border border-border bg-well p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h3 className="text-xs font-extrabold text-foreground">⚔️ 스쿼드 대항전 현황</h3>
                    <Link
                      href="/rankings/"
                      prefetch={false}
                      className="text-[11px] font-bold text-primary-ink underline underline-offset-4 hover:text-foreground"
                    >
                      상세 보기 →
                    </Link>
                  </div>
                  {squads.length === 0 ? (
                    <p className="text-xs text-subtle">집계된 스쿼드 정보가 없어요.</p>
                  ) : (
                    <ol className="space-y-1.5 tabular-nums">
                      {squads.map((sq) => {
                        const pct = sq.memberCount > 0 ? Math.round((sq.activeMembers / sq.memberCount) * 100) : 0;
                        return (
                          <li key={sq.squadId} className="rounded-lg border border-border bg-field px-2.5 py-2 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-extrabold text-foreground">
                                {sq.squadRank <= 3 ? MEDALS[sq.squadRank - 1] : `${sq.squadRank}위`} {sq.squadName}
                              </span>
                              <strong className="font-black text-foreground">{sq.squadScore.toFixed(1)}점</strong>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center justify-between gap-1 text-[11px] text-subtle">
                              <span>
                                에이스 평균 {sq.aceAvgGp.toFixed(1)} + 단합 {sq.unityBonus.toFixed(1)}
                              </span>
                              <span>
                                참여 {sq.activeMembers}/{sq.memberCount}명 ({pct}%)
                              </span>
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </div>

                {myRecentForGame.length > 0 && (
                  <div className="rounded-2xl border border-border bg-well p-3">
                    <h3 className="mb-1.5 text-xs font-extrabold text-foreground">
                      내 최근 {GAME_TITLE[game]} 공식 기록
                    </h3>
                    <ul className="space-y-1 text-xs tabular-nums">
                      {myRecentForGame.map((r) => (
                        <li key={r.id} className="flex items-center justify-between gap-2 rounded-md bg-field px-2.5 py-1.5">
                          <span className="font-extrabold text-foreground">{r.score.toLocaleString()}점</span>
                          <span className="text-[11px] text-subtle">
                            {new Date(r.playedAt).toLocaleString("ko-KR", {
                              month: "numeric",
                              day: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
