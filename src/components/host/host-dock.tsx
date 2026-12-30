"use client";

import { ChevronDownIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth";
import { getHostSquadWindow, useHostState } from "@/lib/host";
import { setHostDockOpen, useHostDock } from "@/lib/host-dock";
import HostScheduler from "./host-scheduler";

/** Month progress shared by the collapsed dock and the home card. */
export function useHostProgress() {
  const { isAuthenticated } = useAuth();
  const { year, month, days, assign } = useHostState();
  const filled = days.filter((d) => assign[d.key]).length;
  const now = new Date();
  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const next = days.find((d) => d.key >= todayKey);
  const nextSquadLabel = isAuthenticated && next?.squadKey ? getHostSquadWindow(next.squadKey).label : undefined;
  return {
    year,
    month,
    total: days.length,
    filled,
    next,
    nextHost: next ? assign[next.key] : undefined,
    nextSquadLabel,
  };
}

/**
 * Collapsible host schedule pinned above every game, so hosts can be set
 * right after a game without leaving the page.
 */
export default function HostDock() {
  const { open } = useHostDock();
  const { year, month, total, filled, next, nextHost, nextSquadLabel } = useHostProgress();

  return (
    <section
      aria-label="오피스 호스트 당번표"
      className="host-dock ink-box mb-3 scroll-mt-3 rounded-2xl bg-primary-soft px-3 py-0.5 md:mb-4 md:px-4 md:py-1.5"
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls="host-dock-body"
        onClick={() => setHostDockOpen(!open)}
        className="flex min-h-11 w-full items-center justify-between gap-3 text-left"
      >
        <span className="flex min-w-0 items-baseline gap-2.5">
          <span className="shrink-0 text-sm font-black">🏢 당번표</span>
          <span className="truncate text-xs text-foreground">
            <span className="max-md:hidden">{year}년 </span>
            {month}월 · {total}일 중 <strong className="tabular-nums">{filled}일</strong> 배정
            {next && ` · 다음 ${next.label}${nextSquadLabel ? `[${nextSquadLabel}]` : ""} ${nextHost ?? "미정"}`}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1 rounded-lg border-[1.5px] border-ink bg-field px-3 py-1.5 text-xs font-bold">
          {open ? "접기" : "펼치기"}
          <ChevronDownIcon className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden />
        </span>
      </button>
      {open && (
        <div id="host-dock-body" className="mt-3 border-t-[1.5px] border-dashed border-primary-line pt-3.5">
          <HostScheduler embedded />
        </div>
      )}
    </section>
  );
}
