"use client";

import { useEffect, useRef } from "react";
import { ChevronDownIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useHostState } from "@/lib/host";
import { setHostDockOpen, useHostDock } from "@/lib/host-dock";
import { prefersReducedMotion } from "@/lib/random";
import HostScheduler from "./host-scheduler";

/** Month progress shared by the collapsed dock and the home card. */
export function useHostProgress() {
  const { year, month, days, assign } = useHostState();
  const filled = days.filter((d) => assign[d.key]).length;
  const now = new Date();
  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const next = days.find((d) => d.key >= todayKey);
  return { year, month, total: days.length, filled, next, nextHost: next ? assign[next.key] : undefined };
}

/**
 * Collapsible host schedule pinned above every game, so a finished game can be
 * turned into host assignments without leaving the page.
 */
export default function HostDock() {
  const { open, pulse } = useHostDock();
  const { year, month, total, filled, next, nextHost } = useHostProgress();
  const ref = useRef<HTMLElement>(null);
  // Pulses from before this mount (e.g. on the previous game page) are ignored.
  const seenPulse = useRef(pulse);

  // After the ladder fills in host dates: bring the freshly filled schedule into view.
  useEffect(() => {
    if (pulse === seenPulse.current) return;
    seenPulse.current = pulse;
    const el = ref.current;
    if (!el) return;
    const reduce = prefersReducedMotion();
    el.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
    if (!reduce) {
      el.animate(
        [{ outline: "4px solid rgb(136 112 196 / 0.7)", outlineOffset: "3px" }, { outline: "4px solid transparent", outlineOffset: "3px" }],
        { duration: 1600, easing: "ease-out" },
      );
    }
  }, [pulse]);

  return (
    <section
      ref={ref}
      aria-label="오피스 호스트 당번표"
      className="ink-box mb-5 scroll-mt-3 rounded-[22px] bg-primary-soft px-4 py-3 md:px-[22px]"
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls="host-dock-body"
        onClick={() => setHostDockOpen(!open)}
        className="flex min-h-11 w-full items-center justify-between gap-3 text-left"
      >
        <span className="min-w-0">
          <span className="block text-base font-black">🏢 오피스 호스트 당번표</span>
          <span className="mt-0.5 block text-xs text-foreground">
            {year}년 {month}월 · {total}일 중 <strong className="tabular-nums">{filled}일</strong> 배정
            {next && ` · 다음 ${next.label} ${nextHost ?? "미정"}`}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1 rounded-full border-[1.5px] border-ink bg-field px-3 py-1.5 text-xs font-bold">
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
