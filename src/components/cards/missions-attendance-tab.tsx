"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CalendarCheck2, CheckCircle2, Gift, PackageOpen, Repeat2, Sparkles, Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { celebrate, flashScreen } from "@/lib/celebrate";
import {
  type DeckAccessory,
  formatAccessoryBonus,
} from "@/lib/card-battle";
import {
  claimArenaMission,
  claimDailyAttendance,
  exchangeShardsForItem,
  getKstDateString,
  openAccessoryBox,
  useDeckArena,
} from "@/lib/deck-arena";
import { cue } from "@/lib/play";
import { cn } from "@/lib/utils";

const ATTENDANCE_DAYS: { day: number; icon: string; label: string; highlight?: boolean }[] = [
  { day: 1, icon: "🧩", label: "파편 +40" },
  { day: 2, icon: "🎫", label: "일반 팩 티켓 +1" },
  { day: 3, icon: "🧩", label: "파편 +60" },
  { day: 4, icon: "💍", label: "악세서리 상자 +1", highlight: true },
  { day: 5, icon: "🧩", label: "파편 +90" },
  { day: 6, icon: "🎫", label: "일반 팩 티켓 +1" },
  { day: 7, icon: "✨", label: "SR+ 티켓 +1 · 파편 +120", highlight: true },
];

export function getMissionPeriodKeys() {
  const kstDate = getKstDateString();
  const kstMidnightUtc = new Date(`${kstDate}T00:00:00Z`);
  const dayOfWeek = kstMidnightUtc.getUTCDay();
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(kstMidnightUtc.getTime() + diffToMonday * 86_400_000);
  const weekStartDate = monday.toISOString().slice(0, 10);
  return {
    dailyKey: `D:${kstDate}`,
    weeklyKey: `W:${weekStartDate}`,
  };
}

export interface MissionDef {
  key: string;
  period: "daily" | "weekly";
  emoji: string;
  title: string;
  reward: string;
  target: number;
  current: number;
  href?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function buildMissionList(arena: ReturnType<typeof useDeckArena>): {
  dailyKey: string;
  weeklyKey: string;
  daily: MissionDef[];
  weekly: MissionDef[];
  claimableCount: number;
} {
  const { dailyKey, weeklyKey } = getMissionPeriodKeys();
  const p = arena.missionProgress;

  const daily: MissionDef[] = [
    {
      key: "daily_deck_ready",
      period: "daily",
      emoji: "🛡️",
      title: "대표 5인 덱 저장 유지",
      reward: "🧩 파편 +30",
      target: 1,
      current: p.hasDeck ? 1 : 0,
    },
    {
      key: "daily_arena_1",
      period: "daily",
      emoji: "⚔️",
      title: "아레나 대결 1회 진행 (스파링 포함)",
      reward: "🧩 파편 +45",
      target: 1,
      current: Math.min(1, p.todayArenaBattles),
    },
    {
      key: "daily_arena_win_1",
      period: "daily",
      emoji: "🏆",
      title: "아레나 승리 1회 달성",
      reward: "🧩 파편 +65",
      target: 1,
      current: Math.min(1, p.todayArenaWins),
    },
    {
      key: "daily_score_3",
      period: "daily",
      emoji: "🎯",
      title: "오늘 스코어 게임 3판 도전",
      reward: "🎫 일반 팩 티켓 +1",
      target: 3,
      current: Math.min(3, p.todayScoreRuns),
      href: "/games/target/",
      actionLabel: "표적 게임 하러 가기",
    },
  ];

  const weekly: MissionDef[] = [
    {
      key: "weekly_checkin_5",
      period: "weekly",
      emoji: "📅",
      title: "이번 주 출석 체크 5일 달성",
      reward: "🎫 티켓 +2 · 🧩 파편 +150",
      target: 5,
      current: Math.min(5, p.weekAttendanceDays),
    },
    {
      key: "weekly_score_10",
      period: "weekly",
      emoji: "🕹️",
      title: "이번 주 스코어 게임 10판 도전",
      reward: "💍 악세서리 상자 +1 · 🧩 파편 +120",
      target: 10,
      current: Math.min(10, p.weekScoreRuns),
      href: "/games/dice/",
      actionLabel: "주사위 게임 하러 가기",
    },
    {
      key: "weekly_arena_5",
      period: "weekly",
      emoji: "🔥",
      title: "이번 주 아레나 대결 5회 진행",
      reward: "🧩 파편 +180",
      target: 5,
      current: Math.min(5, p.weekArenaBattles),
    },
    {
      key: "weekly_arena_win_3",
      period: "weekly",
      emoji: "👑",
      title: "이번 주 아레나 3승 달성",
      reward: "✨ SR+ 프리미엄 티켓 +1",
      target: 3,
      current: Math.min(3, p.weekArenaWins),
    },
    {
      key: "weekly_packs_10",
      period: "weekly",
      emoji: "📦",
      title: "이번 주 카드 팩 10회 개봉",
      reward: "💍 악세서리 상자 +1 · 🧩 파편 +200",
      target: 10,
      current: Math.min(10, p.weekPacksOpened),
    },
  ];

  const claimedSet = new Set(arena.missionClaims);
  const countReady = (list: MissionDef[], pk: string) =>
    list.filter((m) => m.current >= m.target && !claimedSet.has(`${pk}:${m.key}`)).length;

  const claimableCount =
    (arena.attendedToday ? 0 : 1) +
    countReady(daily, dailyKey) +
    countReady(weekly, weeklyKey);

  return { dailyKey, weeklyKey, daily, weekly, claimableCount };
}

export function MissionsAttendanceTab({
  onGoArena,
  onGoPacks,
  onGoDeckBuilder,
}: {
  onGoArena: () => void;
  onGoPacks: () => void;
  onGoDeckBuilder: () => void;
}) {
  const arena = useDeckArena();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [drawnAcc, setDrawnAcc] = useState<{
    acc: DeckAccessory;
    isNew: boolean;
    stars: number;
    shardsGained: number;
  } | null>(null);

  const accMap = useMemo(() => new Map(arena.accessories.map((a) => [a.id, a])), [arena.accessories]);
  const { dailyKey, weeklyKey, daily, weekly } = useMemo(() => buildMissionList(arena), [arena]);
  const claimedSet = useMemo(() => new Set(arena.missionClaims), [arena.missionClaims]);

  const currentCycleDay = arena.attendedToday
    ? ((Math.max(1, arena.myStats.attendanceTotalDays) - 1) % 7) + 1
    : (arena.myStats.attendanceTotalDays % 7) + 1;

  const handleAttendance = async () => {
    if (busyKey || arena.attendedToday) return;
    setBusyKey("attendance");
    const res = await claimDailyAttendance();
    setBusyKey(null);
    if (!res.ok) {
      toast.error(res.msg);
      return;
    }
    cue("win");
    flashScreen("gold");
    celebrate(null, "confetti");
    toast.success(`출석 ${res.cycleDay}일차 도장 완료! (${res.rewardSummary})`);
  };

  const handleClaimMission = async (key: string, title: string) => {
    if (busyKey) return;
    setBusyKey(key);
    const res = await claimArenaMission(key);
    setBusyKey(null);
    if (!res.ok) {
      toast.error(res.msg);
      return;
    }
    cue("win");
    celebrate(null, "confetti");
    toast.success(`[${title}] 보상 수령: ${res.rewardSummary}`);
  };

  const handleOpenBox = async () => {
    if (busyKey || arena.myStats.accessoryBoxes < 1) return;
    setBusyKey("open_box");
    const res = await openAccessoryBox();
    setBusyKey(null);
    if (!res.ok) {
      toast.error(res.msg);
      return;
    }
    const acc = accMap.get(res.result.accessoryId);
    if (acc) {
      setDrawnAcc({
        acc,
        isNew: res.result.isNew,
        stars: res.result.stars,
        shardsGained: res.result.shardsGained,
      });
      if (acc.rarity === "SSR" || acc.rarity === "SR") {
        cue("win");
        flashScreen("gold");
        celebrate(null, "fireworks");
      } else {
        cue("tap");
        celebrate(null, "confetti");
      }
      toast.success(
        res.result.isNew
          ? `새 악세서리 획득! [${acc.name}]`
          : `[${acc.name}] ★${res.result.stars} 승급 (+${res.result.shardsGained} 파편)`,
      );
    }
  };

  const handleExchange = async (item: "pack_ticket" | "accessory_box") => {
    if (busyKey) return;
    setBusyKey(`ex_${item}`);
    const res = await exchangeShardsForItem(item);
    setBusyKey(null);
    if (!res.ok) {
      toast.error(res.msg);
      return;
    }
    cue("tap");
    toast.success(
      item === "pack_ticket"
        ? "일반 팩 티켓 1장으로 교환했어요! (팩 개봉소에서 사용)"
        : "악세서리 상자 1개로 교환했어요!",
    );
  };

  const renderMissionCard = (m: MissionDef, periodKey: string) => {
    const claimed = claimedSet.has(`${periodKey}:${m.key}`);
    const done = m.current >= m.target;
    const pct = Math.min(100, Math.round((m.current / m.target) * 100));

    return (
      <div
        key={m.key}
        className={cn(
          "ink-box flex flex-col justify-between gap-3 rounded-2xl p-4",
          claimed ? "bg-well opacity-80" : "bg-card",
        )}
      >
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xl" aria-hidden>{m.emoji}</span>
              <h3 className="text-sm font-black leading-snug">{m.title}</h3>
            </div>
            {claimed ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-sm border border-success-line bg-success-soft px-2 py-0.5 text-[10px] font-extrabold text-success">
                <CheckCircle2 className="size-3" aria-hidden />
                완료
              </span>
            ) : done ? (
              <span className="shrink-0 rounded-sm bg-hot px-2 py-0.5 text-[10px] font-black text-hot-foreground">
                수령 가능
              </span>
            ) : (
              <span className="shrink-0 rounded-sm bg-secondary px-2 py-0.5 text-[10px] font-bold text-secondary-foreground tabular-nums">
                {m.current} / {m.target}
              </span>
            )}
          </div>

          <div className="h-2 overflow-hidden rounded-full border border-control bg-well">
            <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
          </div>

          <p className="text-xs font-bold text-primary">{m.reward}</p>
        </div>

        {claimed ? (
          <Button type="button" variant="outline" size="sm" className="min-h-10 w-full font-bold" disabled>
            보상 수령 완료
          </Button>
        ) : done ? (
          <Button
            type="button"
            variant="cta"
            size="sm"
            className="min-h-10 w-full font-black"
            disabled={busyKey === m.key}
            onClick={() => handleClaimMission(m.key, m.title)}
          >
            <Gift className="size-3.5" aria-hidden />
            {busyKey === m.key ? "지급 중…" : "보상 수령하기"}
          </Button>
        ) : m.href ? (
          <Button asChild variant="outline" size="sm" className="min-h-10 w-full bg-field font-bold">
            <Link href={m.href} prefetch={false}>
              {m.actionLabel ?? "도전하러 가기"} →
            </Link>
          </Button>
        ) : m.key.includes("arena") ? (
          <Button type="button" variant="outline" size="sm" className="min-h-10 w-full bg-field font-bold" onClick={onGoArena}>
            아레나로 이동 →
          </Button>
        ) : m.key === "weekly_packs_10" ? (
          <Button type="button" variant="outline" size="sm" className="min-h-10 w-full bg-field font-bold" onClick={onGoPacks}>
            팩 개봉소로 이동 →
          </Button>
        ) : m.key === "daily_deck_ready" ? (
          <Button type="button" variant="outline" size="sm" className="min-h-10 w-full bg-field font-bold" onClick={onGoDeckBuilder}>
            덱 편성하러 가기 →
          </Button>
        ) : null}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* 1. 7-Day Attendance Stamp Board */}
      <section aria-label="7일 출석 체크" className="ink-box space-y-4 rounded-2xl bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="flex items-center gap-1.5 text-base font-black md:text-lg">
                <CalendarCheck2 className="size-5 text-primary" aria-hidden />
                7일 출석 보드
              </h2>
              <span className="rounded-sm bg-secondary px-2 py-0.5 text-[11px] font-black text-secondary-foreground tabular-nums">
                연속 {arena.myStats.attendanceStreak}일 · 누적 {arena.myStats.attendanceTotalDays}일
              </span>
            </div>
            <p className="text-xs text-subtle">
              매일 도장을 찍어 파편·팩 티켓·악세서리 상자·7일차 SR+ 프리미엄 티켓을 받아 가세요!
            </p>
          </div>
          <Button
            type="button"
            variant={arena.attendedToday ? "outline" : "cta"}
            className="min-h-11 px-5 font-black"
            disabled={arena.attendedToday || busyKey === "attendance"}
            onClick={handleAttendance}
          >
            {arena.attendedToday ? (
              <>
                <CheckCircle2 className="size-4 text-success" aria-hidden />
                오늘 출석 완료
              </>
            ) : busyKey === "attendance" ? (
              "도장 찍는 중…"
            ) : (
              <>
                <Sparkles className="size-4" aria-hidden />
                오늘 출석 도장 찍기
              </>
            )}
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {ATTENDANCE_DAYS.map((slot) => {
            const stamped = arena.attendedToday
              ? slot.day <= currentCycleDay
              : slot.day < currentCycleDay;
            const isTodayTarget = !arena.attendedToday && slot.day === currentCycleDay;

            return (
              <div
                key={slot.day}
                className={cn(
                  "flex flex-col items-center justify-between gap-1.5 rounded-xl border-[1.5px] p-3 text-center transition-colors",
                  stamped
                    ? "border-success-line bg-success-soft text-success"
                    : isTodayTarget
                      ? "border-primary bg-primary-soft ring-2 ring-primary/30"
                      : slot.highlight
                        ? "border-warn-line bg-warn-soft/50"
                        : "border-border bg-well",
                )}
              >
                <span className="text-[11px] font-black">{slot.day}일차</span>
                <span className="text-2xl" aria-hidden>{stamped ? "✅" : slot.icon}</span>
                <span className="text-[11px] leading-tight font-extrabold text-foreground">{slot.label}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. Accessory Box Opener & Shard Exchange */}
      <section aria-label="장신구 상자 및 파편 교환소" className="grid gap-3 md:grid-cols-2">
        <div className="ink-box flex flex-col justify-between gap-3 rounded-2xl bg-card p-4">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-sm font-black md:text-base">
                <PackageOpen className="size-4 text-primary" aria-hidden />
                악세서리 상자 개봉
              </h3>
              <span className="rounded-sm bg-secondary px-2 py-0.5 text-xs font-black tabular-nums">
                보유 {arena.myStats.accessoryBoxes}개
              </span>
            </div>
            <p className="text-xs text-subtle">
              덱에 최대 2개 장착해 팀 전체 버프를 주는 장신구 24종! (SSR 5% · SR 20% · R 35% · N 40%)
            </p>
          </div>

          {drawnAcc && (
            <div className="flex items-center gap-3 rounded-xl border border-primary-line bg-primary-soft p-3 text-xs">
              <span className="text-3xl" aria-hidden>{drawnAcc.acc.emblem}</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-sm bg-primary px-1.5 py-0.5 text-[10px] font-black text-primary-foreground">
                    {drawnAcc.acc.rarity}
                  </span>
                  <strong className="font-black text-foreground">{drawnAcc.acc.name}</strong>
                  <span className="inline-flex items-center gap-0.5 text-warn-ink">
                    <Star className="size-3 fill-current" aria-hidden />★{drawnAcc.stars}
                  </span>
                </div>
                <p className="mt-0.5 font-bold text-primary">
                  {formatAccessoryBonus(drawnAcc.acc, drawnAcc.stars)}
                  {drawnAcc.shardsGained > 0 ? ` · 중복 +${drawnAcc.shardsGained} 파편` : " · 신규!"}
                </p>
              </div>
            </div>
          )}

          <Button
            type="button"
            variant={arena.myStats.accessoryBoxes > 0 ? "default" : "outline"}
            className="min-h-10 w-full font-bold"
            disabled={arena.myStats.accessoryBoxes < 1 || busyKey === "open_box"}
            onClick={handleOpenBox}
          >
            <PackageOpen className="size-4" aria-hidden />
            {busyKey === "open_box" ? "개봉 중…" : "악세서리 상자 1개 열기"}
          </Button>
        </div>

        <div className="ink-box flex flex-col justify-between gap-3 rounded-2xl bg-card p-4">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-sm font-black md:text-base">
                <Repeat2 className="size-4 text-primary" aria-hidden />
                파편 교환소
              </h3>
              <span className="rounded-sm bg-secondary px-2 py-0.5 text-xs font-black tabular-nums">
                🧩 {arena.myStats.shards.toLocaleString()}
              </span>
            </div>
            <p className="text-xs text-subtle">
              남는 아케이드 파편으로 카드 팩 티켓이나 악세서리 상자로 즉시 교환할 수 있어요.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Button
              type="button"
              variant="outline"
              className="min-h-10 bg-field text-xs font-extrabold"
              disabled={arena.myStats.shards < 120 || busyKey === "ex_pack_ticket"}
              onClick={() => handleExchange("pack_ticket")}
            >
              🎫 팩 티켓 +1 (120 파편)
            </Button>
            <Button
              type="button"
              variant="outline"
              className="min-h-10 bg-field text-xs font-extrabold"
              disabled={arena.myStats.shards < 220 || busyKey === "ex_accessory_box"}
              onClick={() => handleExchange("accessory_box")}
            >
              💍 장신구 상자 +1 (220 파편)
            </Button>
          </div>
        </div>
      </section>

      {/* 3. Daily Missions */}
      <section aria-label="데일리 미션" className="space-y-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-base font-black md:text-lg">☀️ 데일리 미션 (매일 자정 KST 초기화)</h2>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {daily.map((m) => renderMissionCard(m, dailyKey))}
        </div>
      </section>

      {/* 4. Weekly Missions */}
      <section aria-label="주간 미션" className="space-y-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-base font-black md:text-lg">📆 주간 미션 (매주 월요일 KST 초기화)</h2>
        </div>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {weekly.map((m) => renderMissionCard(m, weeklyKey))}
        </div>
      </section>
    </div>
  );
}
