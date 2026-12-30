"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Medal, RefreshCw, Trophy, Users } from "lucide-react";
import { toast } from "sonner";
import { AddPlayerForm, RemoveButton } from "@/components/roster-box";
import { SquadSwitcher } from "@/components/squad-switcher";
import { Button } from "@/components/ui/button";
import { authStore, openAuthDialog, useAuth } from "@/lib/auth";
import { MAX_PLAYERS, MIN_PLAYERS, mascotAt } from "@/lib/constants";
import {
  type ScorePlayMode,
  flushPersonalScores,
  loadRankingSnapshot,
  setScorePlayMode,
  useMyPendingScoreCount,
  usePickedScorePlayMode,
  useRankingSnapshot,
} from "@/lib/personal-ranking";
import { getActiveSquadLabel, removeRosterMember, rosterStore, useRoster, useSquadState } from "@/lib/roster";
import { type ScoreGame, getActivePlayer, resolveActivePlayer, scoreStore, selectPlayer, useScores } from "@/lib/scores";
import { extractDfluidId } from "@/lib/supabase";
import { cn } from "@/lib/utils";

/** The currently selected local challenger (reactive). */
export function useActivePlayer(): string {
  return resolveActivePlayer(useScores(), useRoster());
}

/** Reactive challenger & mode state for score games under Option B. */
export function useScoreChallenge(game?: ScoreGame) {
  const auth = useAuth();
  const pickedMode = usePickedScorePlayMode();
  const localPlayer = useActivePlayer();
  const snap = useRankingSnapshot("month");

  const effectiveMode: ScorePlayMode =
    auth.isAuthenticated && pickedMode === "official" ? "official" : "together";
  const isOfficial = effectiveMode === "official";
  const challenger = isOfficial ? (auth.profile?.displayName ?? localPlayer) : localPlayer;

  const me =
    isOfficial && auth.profile
      ? snap.data.players.find((p) => p.userId === auth.profile?.userId)
      : undefined;

  const myBest =
    !game || !me
      ? null
      : game === "target"
        ? me.targetBest
        : game === "timing"
          ? me.timingBest
          : me.diceBest;

  return {
    effectiveMode,
    isOfficial,
    challenger,
    isAuthenticated: auth.isAuthenticated,
    profile: auth.profile,
    myStats: me,
    myBest,
  };
}

/** Event-time helper returning the current challenger's display name. */
export function getActiveChallenger(): { name: string; isOfficial: boolean } {
  const auth = authStore.get();
  let mode: ScorePlayMode = "official";
  try {
    const raw = window.localStorage.getItem("lucky-playground-score-mode-v1");
    if (raw && JSON.parse(raw) === "together") mode = "together";
  } catch {
    /* ignore */
  }
  if (auth.status === "authenticated" && auth.profile && mode === "official") {
    return { name: auth.profile.displayName, isOfficial: true };
  }
  return {
    name: resolveActivePlayer(scoreStore.get(), rosterStore.get()),
    isOfficial: false,
  };
}

/** Moves the turn to the next person in the local roster ("함께 하기" mode). */
export function selectNextPlayer(): string {
  const roster = rosterStore.get();
  const next = roster[(roster.indexOf(getActivePlayer()) + 1) % roster.length];
  selectPlayer(next);
  return next;
}

/**
 * Mode switcher + challenger card (Option B):
 * - "🏅 공식 개인": locks challenger to the signed-in @dfluid.kr user and shows their official PB & rank card (right column collapses so PC arena expands to 2 columns).
 * - "👥 함께 하기": local multi-player picker on one shared device (right 300px local session board opens).
 */
export function PlayerPicker({
  game,
  disabled = false,
  onSelect,
  onRosterChange,
}: {
  game: ScoreGame;
  disabled?: boolean;
  onSelect?: (name: string) => void;
  onRosterChange?: () => void;
}) {
  const auth = useAuth();
  const { effectiveMode, isOfficial, myStats } = useScoreChallenge(game);
  const snap = useRankingSnapshot("month");
  const pendingCount = useMyPendingScoreCount();

  const state = useSquadState();
  const roster = useRoster();
  const scores = useScores();
  const active = resolveActivePlayer(scores, roster);
  const squadLabel = getActiveSquadLabel(state);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (auth.isAuthenticated && isOfficial) {
      void loadRankingSnapshot("month");
    }
  }, [auth.isAuthenticated, isOfficial]);

  const canRemove = roster.length > MIN_PLAYERS && !disabled;

  const switchMode = (target: ScorePlayMode) => {
    if (disabled) return;
    if (target === "official" && !auth.isAuthenticated) {
      setScorePlayMode("official");
      openAuthDialog("공식 개인 랭킹 도전은 @dfluid.kr 사내 메일 로그인 후 자동으로 기록돼요.");
      return;
    }
    if (target === effectiveMode) return;
    setScorePlayMode(target);
    const nextName =
      target === "official" ? (auth.profile?.displayName ?? active) : active;
    onSelect?.(nextName);
  };

  const choose = (name: string) => {
    selectPlayer(name);
    onSelect?.(name);
  };

  const remove = (name: string) => {
    const r = removeRosterMember(name);
    if (r.ok) {
      toast.success(r.msg);
      onRosterChange?.();
    } else toast.error(r.msg);
  };

  const gameBest =
    game === "target"
      ? myStats?.targetBest
      : game === "timing"
        ? myStats?.timingBest
        : myStats?.diceBest;
  const gameRank =
    game === "target"
      ? myStats?.targetRank
      : game === "timing"
        ? myStats?.timingRank
        : myStats?.diceRank;
  const gameGp =
    game === "target"
      ? (myStats?.targetGp ?? 0)
      : game === "timing"
        ? (myStats?.timingGp ?? 0)
        : (myStats?.diceGp ?? 0);
  const gamePlays =
    game === "target"
      ? (myStats?.targetPlays ?? 0)
      : game === "timing"
        ? (myStats?.timingPlays ?? 0)
        : (myStats?.dicePlays ?? 0);

  return (
    <div className="mb-4 space-y-2.5">
      {auth.supabaseEnabled && (
        <div
          role="group"
          aria-label="플레이 모드 선택"
          className="grid grid-cols-2 gap-1 rounded-lg border-[1.5px] border-ink bg-well p-1"
        >
          <button
            type="button"
            disabled={disabled}
            aria-pressed={isOfficial}
            onClick={() => switchMode("official")}
            className={cn(
              "inline-flex min-h-10 items-center justify-center gap-1 rounded-md px-2 text-xs font-extrabold transition-colors disabled:opacity-45",
              isOfficial
                ? "bg-primary text-primary-foreground shadow-[0_2px_0_var(--color-ink-shadow)]"
                : "text-foreground hover:bg-muted",
            )}
          >
            <Medal className="size-3.5 shrink-0" aria-hidden />
            <span>공식 개인</span>
          </button>
          <button
            type="button"
            disabled={disabled}
            aria-pressed={!isOfficial}
            onClick={() => switchMode("together")}
            className={cn(
              "inline-flex min-h-10 items-center justify-center gap-1 rounded-md px-2 text-xs font-extrabold transition-colors disabled:opacity-45",
              !isOfficial
                ? "bg-primary text-primary-foreground shadow-[0_2px_0_var(--color-ink-shadow)]"
                : "text-foreground hover:bg-muted",
            )}
          >
            <Users className="size-3.5 shrink-0" aria-hidden />
            <span>함께 하기</span>
          </button>
        </div>
      )}

      {isOfficial && auth.profile ? (
        <div className="rounded-2xl border-[1.5px] border-primary-line bg-well p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[11px] font-extrabold tracking-wide text-primary-ink">
                🏅 공식 랭킹 도전자
              </span>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                <strong className="text-base font-black text-foreground">
                  {auth.profile.displayName}
                </strong>
                <span className="rounded-sm border border-border bg-field px-1.5 py-0.5 font-mono text-[10px] font-bold text-subtle">
                  @{extractDfluidId(auth.profile.email)}
                </span>
              </div>
              <p className="mt-0.5 text-xs font-semibold text-subtle">
                {auth.profile.squadName ?? "스쿼드 미연결 (이메일 매핑 대기)"}
              </p>
            </div>
            <Link
              href="/rankings/"
              prefetch={false}
              className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg border border-control bg-field px-2.5 text-xs font-bold text-foreground hover:bg-muted"
            >
              <Trophy className="size-3.5 text-primary" aria-hidden />
              <span>랭킹</span>
            </Link>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 tabular-nums">
            <div className="rounded-lg border border-border bg-field px-2.5 py-2">
              <span className="block text-[11px] font-bold text-subtle">이달 내 최고점</span>
              <strong className="mt-0.5 block text-sm font-black text-foreground">
                {gameBest !== null && gameBest !== undefined
                  ? `${gameBest.toLocaleString()}점`
                  : snap.status === "loading" && snap.fetchedAt === 0
                    ? "불러오는 중…"
                    : "첫 기록 대기"}
              </strong>
              <span className="block text-[11px] font-semibold text-primary-ink">
                {gameRank ? `종목 ${gameRank}위 · +${gameGp} GP` : `${gamePlays}판 참여`}
              </span>
            </div>
            <div className="rounded-lg border border-border bg-field px-2.5 py-2">
              <span className="block text-[11px] font-bold text-subtle">이달 종합 GP</span>
              <strong className="mt-0.5 block text-sm font-black text-foreground">
                {myStats ? `${myStats.totalGp} GP` : "0 GP"}
              </strong>
              <span className="block text-[11px] font-semibold text-subtle">
                {myStats ? `전사 종합 ${myStats.overallRank}위` : "3종목 도전 시 합산"}
              </span>
            </div>
          </div>

          {pendingCount > 0 && (
            <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-warn-line bg-warn-soft px-2.5 py-1.5 text-xs">
              <span className="font-bold text-warn-ink">전송 대기 {pendingCount}건</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 bg-field px-2 text-xs font-bold"
                onClick={async () => {
                  const r = await flushPersonalScores();
                  if (r.sent > 0) toast.success(`대기 중이던 공식 기록 ${r.sent}건을 업로드했어요.`);
                  else toast.info("네트워크 연결 후 자동으로 다시 전송돼요.");
                }}
              >
                <RefreshCw className="size-3" aria-hidden />
                지금 보내기
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border-[1.5px] border-well-line bg-well p-3">
          <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-dashed border-primary-line bg-field/70 px-2.5 py-1.5 text-[11px]">
            <span className="font-bold text-subtle">
              👥 한 기기 함께 하기 (공식 랭킹 미반영)
            </span>
          </div>
          <SquadSwitcher
            disabled={disabled}
            compact
            className="mb-2.5"
            onSwitch={(names, msg) => {
              toast.success(msg);
              if (names.length > 0 && !names.includes(active)) selectPlayer(names[0]);
              onRosterChange?.();
            }}
            onError={(msg) => toast.error(msg)}
          />
          <div className="flex items-center justify-between gap-2 text-xs text-subtle">
            <span className="truncate">현재 도전자 · {squadLabel}</span>
            <strong className="shrink-0 text-sm text-foreground">{active}</strong>
          </div>
          <div role="group" aria-label="플레이어 선택" className="mt-2.5 grid grid-cols-2 gap-2 md:grid-cols-1">
            {roster.map((name, idx) => {
              const rec = scores[game][name];
              const played = Boolean(rec && rec.plays > 0);
              const isActive = name === active;
              return (
                <span
                  key={name}
                  className={cn(
                    "flex min-h-10 min-w-0 items-center gap-1.5 rounded-lg border-[1.5px] py-0.5 pr-1.5 pl-0.5 transition-transform hover:-translate-y-0.5",
                    isActive
                      ? "border-ink bg-primary shadow-[0_2px_0_var(--color-ink-shadow)]"
                      : played
                        ? "border-success-line bg-success-soft"
                        : "border-control bg-field",
                  )}
                >
                  <button
                    type="button"
                    disabled={disabled}
                    aria-pressed={isActive}
                    onClick={() => choose(name)}
                    className={cn(
                      "min-h-9 min-w-0 flex-1 rounded-lg pl-2.5 text-left text-[13px] break-words font-bold disabled:opacity-45",
                      isActive ? "text-primary-foreground" : "text-foreground",
                    )}
                  >
                    {mascotAt(idx)} {name}
                    {played ? (game === "dice" ? ` · ${rec.latest}점` : " ✓") : ""}
                  </button>
                  <RemoveButton name={name} disabled={!canRemove} onClick={() => remove(name)} />
                </span>
              );
            })}
            {roster.length < MAX_PLAYERS && (
              <button
                type="button"
                disabled={disabled}
                aria-expanded={adding}
                onClick={() => setAdding((v) => !v)}
                className="min-h-10 rounded-lg border-[1.5px] border-dashed border-primary-ink bg-field/60 px-3 py-1.5 text-[13px] font-bold text-primary-ink disabled:opacity-45"
              >
                {adding ? "닫기" : "+ 추가"}
              </button>
            )}
          </div>
          {adding && (
            <AddPlayerForm
              disabled={disabled}
              className="mt-2.5 border-t border-dashed border-input pt-2.5"
              onResult={(r, name) => {
                if (!r.ok) {
                  toast.error(r.msg);
                  return;
                }
                toast.success(r.msg);
                choose(name);
                setAdding(false);
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}
