import type { DeckArenaState } from "@/lib/deck-arena";
import { getKstDateString } from "@/lib/deck-arena";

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
}

export function buildMissionList(arena: DeckArenaState): {
  dailyKey: string;
  weeklyKey: string;
  daily: MissionDef[];
  weekly: MissionDef[];
  claimableCount: number;
  claimableMissionCount: number;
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
      title: "아레나 대결 1회 (동료 덱 · 그랜드마스터 스파링)",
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
      title: "이번 주 아레나 대결 5회 (동료 · 정예 스파링)",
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

  const claimableMissionCount = countReady(daily, dailyKey) + countReady(weekly, weeklyKey);
  const claimableCount = (arena.attendedToday ? 0 : 1) + claimableMissionCount;

  return { dailyKey, weeklyKey, daily, weekly, claimableCount, claimableMissionCount };
}
