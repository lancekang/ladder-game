"use client";

/**
 * Game screens depend on localStorage, Supabase Auth, and crypto randomness, so
 * they render on the client only. Pages stay statically exported; the shell
 * (title, header) is prerendered and the game mounts after hydration.
 */
import dynamic from "next/dynamic";
import { GameSkeleton } from "@/components/game-layout";

const loading = () => <GameSkeleton />;

export const LadderGame = dynamic(() => import("./ladder-game"), { ssr: false, loading });
export const RaceGame = dynamic(() => import("./race-game"), { ssr: false, loading });
export const BombGame = dynamic(() => import("./bomb-game"), { ssr: false, loading });
export const TargetGame = dynamic(() => import("./target-game"), { ssr: false, loading });
export const TimingGame = dynamic(() => import("./timing-game"), { ssr: false, loading });
export const DiceGame = dynamic(() => import("./dice-game"), { ssr: false, loading });
export const HostScheduler = dynamic(() => import("../host/host-scheduler"), { ssr: false, loading });
export const SquadManager = dynamic(() => import("../squad-manager"), { ssr: false, loading });
export const RankingDashboard = dynamic(() => import("../ranking/ranking-dashboard"), { ssr: false, loading });
export const HostSummary = dynamic(() => import("../host/host-summary"), {
  ssr: false,
  loading: () => <div className="ink-box h-full min-h-44 animate-pulse rounded-2xl bg-primary-soft" />,
});
export const HostDock = dynamic(() => import("../host/host-dock"), {
  ssr: false,
  loading: () => <div className="ink-box mb-3 h-[50px] animate-pulse md:mb-4 md:h-[58px] rounded-2xl bg-primary-soft" />,
});
export const RankingDock = dynamic(() => import("../ranking/ranking-dock"), {
  ssr: false,
  loading: () => <div className="ink-box mb-3 h-[50px] animate-pulse md:mb-4 md:h-[58px] rounded-2xl bg-card" />,
});
export const HomeRankingWidget = dynamic(() => import("../ranking/home-ranking-widget"), {
  ssr: false,
  loading: () => <div className="ink-box mb-6 h-36 animate-pulse rounded-2xl bg-card" />,
});
export const PassGame = dynamic(() => import("./pass-game"), { ssr: false, loading });
export const RecommendedGame = dynamic(() => import("./recommended-game"), {
  ssr: false,
  loading: () => <span className="h-[48px] w-28 shrink-0 sm:w-44 rounded-lg bg-primary/20" />,
});
