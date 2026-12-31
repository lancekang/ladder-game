"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Lock,
  LogIn,
  Medal,
  RefreshCw,
  Trophy,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ScrollStrip } from "@/components/ui/scroll-strip";
import { openAuthDialog, useAuth } from "@/lib/auth";
import {
  type PlayerRankingRow,
  type RankingPeriod,
  buildOfficialGameRows,
  flushPersonalScores,
  getPeriodLabel,
  loadRankingSnapshot,
  useMyPendingScoreCount,
  useRankingSnapshot,
} from "@/lib/personal-ranking";
import { shortSquadLabel, useSquads } from "@/lib/roster";
import type { ScoreGame } from "@/lib/scores";
import { cn } from "@/lib/utils";

type MainTab = "overall" | "games" | "squads" | "me";

const MAIN_TABS: { id: MainTab; label: string; emoji: string }[] = [
  { id: "overall", label: "종합 랭킹", emoji: "🏆" },
  { id: "games", label: "종목별 상세", emoji: "🎯" },
  { id: "squads", label: "스쿼드 대항전", emoji: "⚔️" },
  { id: "me", label: "내 전적", emoji: "📊" },
];

const GAME_META: Record<ScoreGame, { emoji: string; title: string; href: string; maxGp: number }> = {
  target: { emoji: "🎯", title: "표적 터치", href: "/games/target/", maxGp: 100 },
  timing: { emoji: "⏱️", title: "정밀 타이밍", href: "/games/timing/", maxGp: 100 },
  dice: { emoji: "🎲", title: "주사위 2번", href: "/games/dice/", maxGp: 50 },
};

const MEDALS = ["🥇", "🥈", "🥉"];

export default function RankingDashboard() {
  const auth = useAuth();
  const squads = useSquads();
  const [period, setPeriod] = useState<RankingPeriod>("month");
  const [tab, setTab] = useState<MainTab>("overall");
  const [squadFilter, setSquadFilter] = useState<string>("all");
  const [selectedGame, setSelectedGame] = useState<ScoreGame>("target");
  const [gameMetric, setGameMetric] = useState<"best" | "total">("best");
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const selectTabAt = (idx: number) => {
    const item = MAIN_TABS[idx];
    if (!item) return;
    setTab(item.id);
    const el = tabRefs.current[idx];
    if (el) {
      el.focus();
      el.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  };

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    const last = MAIN_TABS.length - 1;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      selectTabAt(idx === last ? 0 : idx + 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      selectTabAt(idx === 0 ? last : idx - 1);
    } else if (e.key === "Home") {
      e.preventDefault();
      selectTabAt(0);
    } else if (e.key === "End") {
      e.preventDefault();
      selectTabAt(last);
    }
  };

  const snap = useRankingSnapshot(period);
  const pendingCount = useMyPendingScoreCount();

  useEffect(() => {
    if (auth.isAuthenticated) {
      void loadRankingSnapshot(period);
    }
  }, [auth.isAuthenticated, period]);

  if (auth.status === "loading") {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="ink-box h-28 animate-pulse rounded-2xl bg-card" />
        <div className="ink-box h-96 animate-pulse rounded-2xl bg-card" />
      </div>
    );
  }

  if (!auth.isAuthenticated) {
    return (
      <section className="ink-box mx-auto max-w-lg space-y-4 rounded-2xl bg-card p-6 text-center">
        <div className="mx-auto grid size-12 place-items-center rounded-full border border-primary-line bg-secondary text-primary">
          <Lock className="size-5" aria-hidden />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-lg font-black md:text-xl">사내 공식 랭킹 시스템</h1>
          <p className="text-xs leading-relaxed text-subtle md:text-sm">
            공식 랭킹 및 스쿼드 대항전 현황은 <strong>@dfluid.kr</strong> 사내 메일 로그인 후 열람할 수 있어요.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2.5 pt-1">
          <Button
            type="button"
            variant="default"
            className="min-h-11 px-5 font-bold"
            onClick={() => openAuthDialog("사내 메일로 로그인하고 공식 랭킹 보드를 확인해 보세요.")}
          >
            <LogIn className="size-4" aria-hidden />
            사내 메일 로그인
          </Button>
          <Button asChild variant="outline" className="min-h-11 bg-field px-4 font-bold">
            <Link href="/" prefetch={false}>
              홈으로 돌아가기
            </Link>
          </Button>
        </div>
      </section>
    );
  }

  const allPlayers = snap.data.players;
  const effectiveSquadFilter =
    squadFilter === "all" || squads.some((s) => s.id === squadFilter) ? squadFilter : "all";
  const filteredOverall =
    effectiveSquadFilter === "all"
      ? allPlayers
      : allPlayers.filter((p) => p.squadId === effectiveSquadFilter);

  const me = allPlayers.find((p) => p.userId === auth.profile?.userId);
  const aboveMe =
    me && me.overallRank > 1
      ? allPlayers.filter((p) => p.overallRank < me.overallRank).at(-1)
      : undefined;

  const squadStandings = snap.data.squads;
  const bestTargetSquadGp = Math.max(0, ...squadStandings.map((s) => s.targetAvgGp));
  const bestTimingSquadGp = Math.max(0, ...squadStandings.map((s) => s.timingAvgGp));
  const bestDiceSquadGp = Math.max(0, ...squadStandings.map((s) => s.diceAvgGp));

  const gameRows = buildOfficialGameRows(allPlayers, selectedGame, gameMetric, effectiveSquadFilter);

  return (
    <div className="space-y-4">
      {/* Header & Period Filter */}
      <div className="ink-box rounded-2xl bg-card p-4 md:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/"
                prefetch={false}
                className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-control bg-field px-2.5 text-xs font-bold text-foreground hover:bg-muted md:hidden"
              >
                <ArrowLeft className="size-3.5" aria-hidden />
                홈
              </Link>
              <h1 className="flex items-center gap-2 text-lg font-black md:text-2xl">
                <Trophy className="size-5 text-primary" aria-hidden />
                공식 랭킹 시스템
              </h1>
            </div>
            <p className="text-xs text-subtle md:text-[13px]">
              {getPeriodLabel(period)} · 참여 구성원{" "}
              <strong className="tabular-nums text-foreground">{allPlayers.length}명</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div role="group" aria-label="시즌 기간 선택" className="flex rounded-lg border-[1.5px] border-ink bg-field p-0.5">
              {(
                [
                  { id: "month", label: "이번 달" },
                  { id: "last-month", label: "지난달" },
                  { id: "all", label: "명예의 전당" },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={period === p.id}
                  onClick={() => setPeriod(p.id)}
                  className={cn(
                    "min-h-10 rounded-md px-2.5 text-xs font-extrabold",
                    period === p.id ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-primary-soft",
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {pendingCount > 0 && (
              <Button
                type="button"
                variant="soft"
                className="min-h-10 px-3 text-xs font-bold"
                onClick={async () => {
                  const r = await flushPersonalScores();
                  if (r.sent > 0) toast.success(`전송 대기 기록 ${r.sent}건을 반영했어요.`);
                }}
              >
                대기 {pendingCount}건 전송
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              className="min-h-10 bg-field px-3 text-xs font-bold"
              disabled={snap.status === "loading"}
              onClick={() => void loadRankingSnapshot(period, true)}
            >
              <RefreshCw className={cn("size-3.5", snap.status === "loading" && "animate-spin")} aria-hidden />
              새로고침
            </Button>
          </div>
        </div>

        {/* Arcade My Rank Strip */}
        <div
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-(--arena-line) px-4 py-3 text-(--arena-ink) tabular-nums"
          style={{
            background:
              "radial-gradient(ellipse at 18% 20%, color-mix(in srgb, var(--arena-glow) 36%, transparent), transparent 65%), linear-gradient(155deg, var(--arena-top), var(--arena))",
            boxShadow: "inset 0 0 0 3px var(--arena-well), 0 6px 18px #0004",
          }}
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-full border border-(--arena-line) bg-(--arena-well) text-lg">
              {me ? (me.overallRank <= 3 ? MEDALS[me.overallRank - 1] : "🏅") : "🎮"}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <strong className="text-sm font-black sm:text-base">{auth.profile?.displayName}</strong>
                {auth.profile?.squadName && (
                  <span className="rounded-sm bg-(--arena-well) px-1.5 py-0.5 text-[11px] font-bold text-(--arena-muted)">
                    {auth.profile.squadName}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-(--arena-muted)">
                {me
                  ? me.overallRank === 1
                    ? "현재 전사 종합 단독 선두를 달리고 있어요! 👑"
                    : aboveMe
                      ? `${aboveMe.overallRank}위(${aboveMe.playerName})까지 ${Math.max(1, aboveMe.totalGp - me.totalGp)} GP 남았어요!`
                      : `총 ${me.totalPlays}판 공식 도전 완료`
                  : "아직 선택한 기간에 공식 기록이 없어요. 스코어 게임에 도전해 보세요!"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-lg bg-(--arena-well) px-3 py-1.5 text-right">
              <span className="block text-[10px] font-bold text-(--arena-muted)">종합 순위 · GP</span>
              <strong className="text-base font-black text-(--arena-gold)">
                {me ? `${me.overallRank}위 · ${me.totalGp} GP` : "- · 0 GP"}
              </strong>
            </div>
            <div className="hidden flex-wrap gap-1.5 text-xs font-extrabold sm:flex">
              <span className="rounded-md bg-(--arena-well) px-2 py-1.5">🎯 {me?.targetGp ?? 0}</span>
              <span className="rounded-md bg-(--arena-well) px-2 py-1.5">⏱️ {me?.timingGp ?? 0}</span>
              <span className="rounded-md bg-(--arena-well) px-2 py-1.5">🎲 {me?.diceGp ?? 0}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Horizontal Scrollable Tabs */}
      <ScrollStrip
        role="tablist"
        ariaLabel="랭킹 카테고리"
        scrollerClassName="gap-1.5 pb-0.5"
      >
        {MAIN_TABS.map((t, idx) => {
          const selected = tab === t.id;
          return (
            <button
              key={t.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              type="button"
              role="tab"
              id={`rank-tab-${t.id}`}
              aria-controls={`rank-panel-${t.id}`}
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              onClick={(e) => {
                setTab(t.id);
                e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
              }}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              className={cn(
                "relative inline-flex min-h-11 flex-none items-center gap-1.5 rounded-lg border-2 px-4 py-2 text-xs font-black whitespace-nowrap sm:flex-1 sm:justify-center sm:text-sm",
                selected
                  ? "border-ink bg-primary text-primary-foreground shadow-[0_3px_0_var(--color-ink-shadow)] after:absolute after:inset-x-3 after:bottom-1 after:border-b-2 after:border-current"
                  : "border-control bg-card text-foreground hover:bg-primary-soft",
              )}
            >
              <span aria-hidden>{t.emoji}</span>
              <span>{t.label}</span>
            </button>
          );
        })}
      </ScrollStrip>

      {snap.status === "error" && (
        <p role="alert" className="rounded-2xl border border-danger-line bg-danger-soft p-4 text-sm font-bold text-danger">
          {snap.error}
        </p>
      )}

      {/* Squad Scope Filter for Overall / Games tabs */}
      {(tab === "overall" || tab === "games") && squads.length > 1 && (
        <ScrollStrip
          role="group"
          ariaLabel="스쿼드 범위 필터"
          scrollerClassName="gap-1.5 pb-0.5"
        >
          <button
            type="button"
            aria-pressed={effectiveSquadFilter === "all"}
            onClick={() => setSquadFilter("all")}
            className={cn(
              "min-h-10 shrink-0 rounded-lg border-[1.5px] px-3 text-xs font-extrabold whitespace-nowrap",
              effectiveSquadFilter === "all"
                ? "border-ink bg-secondary text-secondary-foreground"
                : "border-control bg-card text-subtle hover:text-foreground",
            )}
          >
            전사 전체
          </button>
          {squads.map((sq) => {
            const active = effectiveSquadFilter === sq.id;
            return (
              <button
                key={sq.id}
                type="button"
                aria-pressed={active}
                onClick={() => setSquadFilter(sq.id)}
                className={cn(
                  "min-h-10 shrink-0 rounded-lg border-[1.5px] px-3 text-xs font-extrabold whitespace-nowrap",
                  active
                    ? "border-ink bg-secondary text-secondary-foreground"
                    : "border-control bg-card text-subtle hover:text-foreground",
                )}
              >
                {shortSquadLabel(sq.name)}
              </button>
            );
          })}
        </ScrollStrip>
      )}

      {/* TAB 1: OVERALL GP RANKING */}
      {tab === "overall" && (
        <div role="tabpanel" id="rank-panel-overall" aria-labelledby="rank-tab-overall" className="space-y-4">
          {filteredOverall.length >= 1 && (
            <OverallPodium topPlayers={filteredOverall.slice(0, 3)} />
          )}

          <section className="ink-box rounded-2xl bg-card p-4 md:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-black">🏅 개인 종합 GP 순위표</h2>
              <span className="text-xs font-bold text-subtle">표적(100) + 타이밍(100) + 주사위(50) = 최대 250 GP</span>
            </div>

            {filteredOverall.length === 0 ? (
              <p className="rounded-lg bg-well px-4 py-10 text-center text-sm text-subtle">
                선택한 기간·범위에 아직 기록된 공식 점수가 없어요.
              </p>
            ) : (
              <ol className="space-y-2 tabular-nums">
                {filteredOverall.map((p) => {
                  const isMe = p.userId === auth.profile?.userId;
                  return (
                    <li
                      key={p.userId}
                      className={cn(
                        "flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3.5 py-3",
                        p.overallRank === 1 ? "border-warn-line bg-warn-soft" : "border-border bg-field",
                        isMe && "border-2 border-primary",
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="w-9 shrink-0 text-center text-base font-black">
                          {p.overallRank <= 3 ? MEDALS[p.overallRank - 1] : `${p.overallRank}위`}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <strong className="text-sm font-black text-foreground sm:text-base">{p.playerName}</strong>
                            {p.squadName && (
                              <span className="rounded-sm border border-border bg-well px-1.5 py-0.5 text-[11px] font-bold text-subtle">
                                {p.squadName}
                              </span>
                            )}
                            {p.targetRank === 1 && (
                              <span className="rounded-sm border border-primary-line bg-secondary px-1.5 py-0.5 text-[10px] font-black text-secondary-foreground">
                                🎯👑
                              </span>
                            )}
                            {p.timingRank === 1 && (
                              <span className="rounded-sm border border-primary-line bg-secondary px-1.5 py-0.5 text-[10px] font-black text-secondary-foreground">
                                ⏱️👑
                              </span>
                            )}
                            {p.diceRank === 1 && (
                              <span className="rounded-sm border border-primary-line bg-secondary px-1.5 py-0.5 text-[10px] font-black text-secondary-foreground">
                                🎲👑
                              </span>
                            )}
                            {isMe && (
                              <span className="rounded-sm bg-primary px-1.5 py-0.5 text-[10px] font-black text-primary-foreground">
                                나
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-subtle">
                            🎯 표적 {p.targetGp} GP{p.targetBest !== null ? ` (${p.targetBest.toLocaleString()}점)` : ""} ·{" "}
                            ⏱️ 타이밍 {p.timingGp} GP{p.timingBest !== null ? ` (${p.timingBest.toLocaleString()}점)` : ""} ·{" "}
                            🎲 주사위 {p.diceGp} GP{p.diceBest !== null ? ` (${p.diceBest}점)` : ""} · 총 {p.totalPlays}판
                          </p>
                        </div>
                      </div>

                      <div className="ml-auto shrink-0 text-right">
                        <strong className="block text-lg font-black text-foreground">{p.totalGp} GP</strong>
                        <span className="text-[11px] font-bold text-subtle">{p.gamesPlayed}/3 종목 참여</span>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}

            <details className="play-details mt-4">
              <summary>📐 종합 GP 점수 계산 규칙 안내</summary>
              <p>
                종목마다 점수 단위가 달라 공정한 비교를 위해 종목별 <strong>개인 최고 기록 순위</strong>에 따라 그랑프리(GP) 포인트를 부여합니다.
              </p>
              <p>
                • <strong>실력 종목 (🎯 표적 터치 · ⏱️ 정밀 타이밍)</strong>: 1위 100 GP · 2위 88 GP · 3위 78 GP · 4위 70 GP · 5위 63 GP … (1판 이상 참여 시 최소 25 GP 보장)
                <br />• <strong>행운 종목 (🎲 주사위 2번)</strong>: 실력 종목의 50% 비중 적용 — 1위 50 GP · 2위 44 GP · 3위 39 GP … (참여 시 최소 13 GP)
                <br />• <strong>동점 기준</strong>: 표적은 최대 콤보, 타이밍은 최소 오차(ms), 주사위는 더블 달성 횟수가 앞선 순이며, 종합 GP 동점 시 참여 종목 수 → 실력 종목 GP 합계 → 플레이 판수 순으로 결정됩니다.
              </p>
            </details>
          </section>
        </div>
      )}

      {/* TAB 2: PER-GAME DETAILED RANKING */}
      {tab === "games" && (
        <div role="tabpanel" id="rank-panel-games" aria-labelledby="rank-tab-games" className="ink-box space-y-4 rounded-2xl bg-card p-4 md:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div role="group" aria-label="종목 선택" className="flex flex-wrap gap-1.5">
              {(["target", "timing", "dice"] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  aria-pressed={selectedGame === g}
                  onClick={() => setSelectedGame(g)}
                  className={cn(
                    "min-h-10 rounded-lg border-[1.5px] px-3.5 text-xs font-extrabold sm:text-sm",
                    selectedGame === g
                      ? "border-ink bg-primary text-primary-foreground shadow-[0_2px_0_var(--color-ink-shadow)]"
                      : "border-control bg-field text-foreground hover:bg-muted",
                  )}
                >
                  {GAME_META[g].emoji} {GAME_META[g].title}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div role="group" aria-label="정렬 기준" className="flex rounded-lg border border-control bg-field p-0.5">
                {(
                  [
                    { id: "best", label: "최고 기록" },
                    { id: "total", label: "누적 합계" },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={gameMetric === m.id}
                    onClick={() => setGameMetric(m.id)}
                    className={cn(
                      "min-h-10 rounded-md px-3 text-xs font-bold",
                      gameMetric === m.id ? "bg-secondary font-black text-secondary-foreground" : "text-subtle hover:text-foreground",
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <Button asChild variant="soft" className="min-h-10 px-3.5 text-xs font-bold">
                <Link href={GAME_META[selectedGame].href} prefetch={false}>
                  {GAME_META[selectedGame].emoji} 도전하러 가기 →
                </Link>
              </Button>
            </div>
          </div>

          {gameRows.length === 0 ? (
            <p className="rounded-lg bg-well px-4 py-10 text-center text-sm text-subtle">
              아직 {GAME_META[selectedGame].title} 공식 기록이 없어요.
            </p>
          ) : (
            <ol className="space-y-2 tabular-nums">
              {gameRows.map((row) => {
                const isMe = row.userId === auth.profile?.userId;
                return (
                  <li
                    key={row.userId}
                    className={cn(
                      "flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5",
                      row.rank === 1 ? "border-warn-line bg-warn-soft" : "border-border bg-field",
                      isMe && "border-2 border-primary",
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="w-8 shrink-0 text-center text-base font-black">
                        {row.rank <= 3 ? MEDALS[row.rank - 1] : `${row.rank}위`}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <strong className="text-sm font-black text-foreground">{row.playerName}</strong>
                          {row.squadName && (
                            <span className="rounded-sm border border-border bg-well px-1.5 py-0.5 text-[11px] font-bold text-subtle">
                              {row.squadName}
                            </span>
                          )}
                          {row.isHard && (
                            <span className="rounded-sm border border-primary-line bg-secondary px-1.5 py-0.5 text-[10px] font-extrabold text-secondary-foreground">
                              🕶️ 처음부터 가리기
                            </span>
                          )}
                          {isMe && (
                            <span className="rounded-sm bg-primary px-1.5 py-0.5 text-[10px] font-black text-primary-foreground">
                              나
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-subtle">{row.sub}</p>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <strong className="block text-base font-black text-foreground">
                        {row.primary.toLocaleString()}점
                      </strong>
                      {gameMetric === "best" && (
                        <span className="text-xs font-extrabold text-primary-ink">+{row.gp} GP</span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      )}

      {/* TAB 3: SQUAD BATTLE */}
      {tab === "squads" && (
        <div role="tabpanel" id="rank-panel-squads" aria-labelledby="rank-tab-squads" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            {squadStandings.map((sq) => {
              const pct = sq.memberCount > 0 ? Math.round((sq.activeMembers / sq.memberCount) * 100) : 0;
              const isMySquad = auth.profile?.squadId === sq.squadId;
              return (
                <article
                  key={sq.squadId}
                  className={cn(
                    "ink-box flex flex-col justify-between rounded-2xl bg-card p-4 tabular-nums",
                    sq.squadRank === 1 && sq.squadScore > 0 && "border-warn-line bg-warn-soft/55",
                    isMySquad && "ring-2 ring-primary",
                  )}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-xs font-black text-subtle">
                          {sq.squadRank <= 3 ? MEDALS[sq.squadRank - 1] : `${sq.squadRank}위`} 스쿼드
                        </span>
                        <h2 className="mt-0.5 flex flex-wrap items-center gap-1.5 text-lg font-black text-foreground">
                          {sq.squadName}
                          {isMySquad && (
                            <span className="rounded-sm bg-primary px-1.5 py-0.5 text-[10px] font-black text-primary-foreground">
                              내 스쿼드
                            </span>
                          )}
                        </h2>
                      </div>
                      <div className="text-right">
                        <strong className="block text-2xl font-black text-foreground">
                          {sq.squadScore.toFixed(1)}
                        </strong>
                        <span className="text-[11px] font-bold text-subtle">/ 270.0점</span>
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-lg border border-border bg-field px-2.5 py-2">
                        <span className="block text-[11px] text-subtle">상위 {sq.topK}명 평균</span>
                        <strong className="text-sm font-black text-foreground">{sq.aceAvgGp.toFixed(1)} GP</strong>
                      </div>
                      <div className="rounded-lg border border-border bg-field px-2.5 py-2">
                        <span className="block text-[11px] text-subtle">전원 단합 보너스</span>
                        <strong className="text-sm font-black text-primary-ink">+{sq.unityBonus.toFixed(1)}점</strong>
                      </div>
                    </div>

                    <div className="mt-3 space-y-1">
                      <div className="flex justify-between text-xs font-bold">
                        <span>참여율 ({sq.activeMembers}/{sq.memberCount}명)</span>
                        <span>{pct}%</span>
                      </div>
                      <div
                        role="progressbar"
                        aria-label={`${sq.squadName} 참여율`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={pct}
                        className="h-2 overflow-hidden rounded-full border border-control bg-well"
                      >
                        <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 space-y-2 border-t border-border pt-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-subtle">스쿼드 에이스 (MVP)</span>
                      <strong className="font-extrabold text-foreground">
                        {sq.mvpName ? `👑 ${sq.mvpName} (${sq.mvpGp} GP)` : "도전 대기"}
                      </strong>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {bestTargetSquadGp > 0 && sq.targetAvgGp === bestTargetSquadGp && (
                        <span className="rounded-sm border border-primary-line bg-secondary px-1.5 py-0.5 text-[10px] font-black text-secondary-foreground">
                          🎯 표적 최강
                        </span>
                      )}
                      {bestTimingSquadGp > 0 && sq.timingAvgGp === bestTimingSquadGp && (
                        <span className="rounded-sm border border-primary-line bg-secondary px-1.5 py-0.5 text-[10px] font-black text-secondary-foreground">
                          ⏱️ 타이밍 최강
                        </span>
                      )}
                      {bestDiceSquadGp > 0 && sq.diceAvgGp === bestDiceSquadGp && (
                        <span className="rounded-sm border border-primary-line bg-secondary px-1.5 py-0.5 text-[10px] font-black text-secondary-foreground">
                          🎲 행운 스쿼드
                        </span>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <section className="ink-box rounded-2xl bg-card p-4">
            <details className="play-details" open>
              <summary>⚔️ 스쿼드 대항전 공정 집계 기준</summary>
              <p>
                스쿼드마다 인원수가 달라도 유불리가 없도록 <strong>상위 {snap.data.topK}명 에이스 평균 GP (최대 250점)</strong>에{" "}
                <strong>스쿼드 참여율 단합 보너스 (참여율 × 20점, 최대 +20점)</strong>를 더해 총점(만점 270점)을 산출합니다.
              </p>
              <p>
                점수가 낮더라도 1종목만 공식 참여하면 스쿼드 평균을 깎지 않고 오히려 <strong>단합 보너스 점수</strong>를 올려주므로, 모든 스쿼드원이 부담 없이 한 판씩 참여할수록 유리합니다!
              </p>
            </details>
          </section>
        </div>
      )}

      {/* TAB 4: MY STATS */}
      {tab === "me" && (
        <div role="tabpanel" id="rank-panel-me" aria-labelledby="rank-tab-me" className="space-y-4">
          <div className="grid gap-3 md:grid-cols-3">
            {(["target", "timing", "dice"] as const).map((g) => {
              const info = GAME_META[g];
              const best =
                g === "target" ? me?.targetBest : g === "timing" ? me?.timingBest : me?.diceBest;
              const rank =
                g === "target" ? me?.targetRank : g === "timing" ? me?.timingRank : me?.diceRank;
              const gp =
                g === "target" ? (me?.targetGp ?? 0) : g === "timing" ? (me?.timingGp ?? 0) : (me?.diceGp ?? 0);
              const plays =
                g === "target" ? (me?.targetPlays ?? 0) : g === "timing" ? (me?.timingPlays ?? 0) : (me?.dicePlays ?? 0);
              const detail =
                g === "target"
                  ? `최대 ${me?.targetBestCombo ?? 0}콤보 · 누적 ${(me?.targetTotal ?? 0).toLocaleString()}점`
                  : g === "timing"
                    ? `최소오차 ${me?.timingBestDiffMs !== null && me?.timingBestDiffMs !== undefined ? `${me.timingBestDiffMs}ms` : "-"}`
                    : `더블 ${me?.diceDoubleCount ?? 0}회 달성`;

              return (
                <article key={g} className="ink-box flex flex-col justify-between rounded-2xl bg-card p-4 tabular-nums">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-base font-black">
                        {info.emoji} {info.title}
                      </h2>
                      <span className="rounded-sm border border-primary-line bg-secondary px-2 py-0.5 text-xs font-black text-secondary-foreground">
                        +{gp} / {info.maxGp} GP
                      </span>
                    </div>
                    <div className="mt-3 flex items-baseline justify-between">
                      <strong className="text-2xl font-black text-foreground">
                        {best !== null && best !== undefined ? `${best.toLocaleString()}점` : "미도전"}
                      </strong>
                      <span className="text-xs font-extrabold text-primary-ink">
                        {rank ? `전사 ${rank}위` : `${plays}판`}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-subtle">
                      {detail} · {plays}판 플레이
                    </p>
                  </div>
                  <Button asChild variant="soft" className="mt-4 min-h-10 w-full text-xs font-bold">
                    <Link href={info.href} prefetch={false}>
                      기록 경신하러 가기 →
                    </Link>
                  </Button>
                </article>
              );
            })}
          </div>

          <section className="ink-box rounded-2xl bg-card p-4 md:p-5">
            <h2 className="mb-3 flex items-center gap-1.5 text-base font-black">
              <UserCheck className="size-4 text-primary" aria-hidden />
              내 최근 공식 플레이 기록 (최근 15판)
            </h2>
            {snap.data.myRecent.length === 0 ? (
              <p className="rounded-lg bg-well px-4 py-8 text-center text-sm text-subtle">
                아직 서버에 저장된 공식 기록이 없어요. 스코어 게임에서 <strong>공식 개인</strong> 모드로 도전해 보세요!
              </p>
            ) : (
              <ul className="space-y-1.5 tabular-nums">
                {snap.data.myRecent.map((r) => {
                  const info = GAME_META[r.game];
                  const extra =
                    r.game === "target" && r.meta.combo !== undefined
                      ? `최대 ${r.meta.combo}콤보`
                      : r.game === "timing" && r.meta.diffMs !== undefined
                        ? `오차 ${r.meta.diffMs}ms${r.meta.hard ? " · 🕶️ 하드" : ""}`
                        : r.game === "dice" && r.meta.roll
                          ? `주사위 ${r.meta.roll[0]} + ${r.meta.roll[1]}${r.meta.double ? " (✨ 더블)" : ""}`
                          : "";
                  return (
                    <li
                      key={r.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-field px-3 py-2 text-xs sm:text-sm"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-foreground">
                          {info.emoji} {info.title}
                        </span>
                        {extra && <span className="text-xs text-subtle">· {extra}</span>}
                      </div>
                      <div className="flex items-center gap-3">
                        <strong className="font-black text-foreground">{r.score.toLocaleString()}점</strong>
                        <span className="text-xs text-subtle">
                          {new Date(r.playedAt).toLocaleString("ko-KR", {
                            month: "numeric",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function OverallPodium({ topPlayers }: { topPlayers: PlayerRankingRow[] }) {
  return (
    <section
      aria-label="종합 TOP 3 시상대"
      className="ink-box rounded-2xl border-2 border-(--arena-line) p-4 text-center text-(--arena-ink) md:p-5"
      style={{
        background:
          "radial-gradient(ellipse at 50% 15%, color-mix(in srgb, var(--arena-gold) 28%, transparent), transparent 62%), linear-gradient(155deg, var(--arena-top), var(--arena))",
        boxShadow: "inset 0 0 0 3px var(--arena-well), 0 8px 24px #0005",
      }}
    >
      <div className="mb-3 flex items-center justify-center gap-1.5 text-xs font-extrabold tracking-widest text-(--arena-gold)">
        <Medal className="size-4" aria-hidden />
        <span>GRAND PRIX TOP 3</span>
      </div>
      <ol className="mx-auto flex max-w-lg items-end justify-center gap-2.5 tabular-nums">
        {topPlayers.map((p, idx) => {
          const order = idx === 0 ? "order-2" : idx === 1 ? "order-1" : "order-3";
          const barStyle =
            idx === 0
              ? {
                  height: "6.25rem",
                  background:
                    "linear-gradient(180deg, color-mix(in srgb, var(--arena-gold) 80%, #fff), var(--arena-gold) 35%, color-mix(in srgb, var(--arena-gold-ink) 70%, var(--arena-gold)))",
                  color: "var(--arena-gold-ink)",
                  borderColor: "color-mix(in srgb, var(--arena-gold) 85%, #fff)",
                }
              : idx === 1
                ? {
                    height: "4.85rem",
                    background:
                      "linear-gradient(180deg, var(--arena-muted), color-mix(in srgb, var(--arena-top) 70%, var(--arena-muted)))",
                    color: "var(--arena-well)",
                    borderColor: "color-mix(in srgb, var(--arena-muted) 80%, #fff)",
                  }
                : {
                    height: "3.9rem",
                    background:
                      "linear-gradient(180deg, color-mix(in srgb, var(--arena-gold) 45%, var(--hot)), color-mix(in srgb, var(--arena-well) 65%, var(--hot)))",
                    color: "var(--arena-ink)",
                    borderColor: "var(--arena-line)",
                  };

          return (
            <li key={p.userId} className={cn("flex min-w-0 flex-1 flex-col items-center gap-1", order)}>
              <span className="text-2xl" aria-hidden>
                {MEDALS[idx]}
              </span>
              <strong className="w-full truncate text-sm font-black text-(--arena-ink)">{p.playerName}</strong>
              {p.squadName && (
                <span className="max-w-full truncate text-[11px] font-bold text-(--arena-muted)">
                  {p.squadName.replace(/\s*스쿼드$/, "")}
                </span>
              )}
              <div
                className="mt-0.5 flex w-full flex-col items-center justify-center rounded-t-lg border text-xs font-black shadow-[0_6px_14px_#0004]"
                style={barStyle}
              >
                <span>{p.overallRank}위</span>
                <span>{p.totalGp} GP</span>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
