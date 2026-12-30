"use client";

import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { getHostSquadWindow, useHostState } from "@/lib/host";

/** Home-page card: this month's host progress and the next upcoming host. */
export default function HostSummary() {
  const { isAuthenticated } = useAuth();
  const { year, month, days, assign } = useHostState();
  const filled = days.filter((d) => assign[d.key]).length;
  const now = new Date();
  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const next = days.find((d) => d.key >= todayKey);
  const nextSquadLabel = isAuthenticated && next?.squadKey ? ` [${getHostSquadWindow(next.squadKey).label}]` : "";
  const pct = days.length ? Math.round((filled / days.length) * 100) : 0;

  return (
    <Link
      href="/host"
      prefetch={false}
      className="ink-box flex h-full flex-col gap-3 rounded-2xl bg-primary-soft p-5 transition-transform"
    >
      <span className="text-xs font-extrabold tracking-[1px] text-subtle">
        {year}년 {month}월 호스트 현황
      </span>
      <span className="text-2xl font-black tabular-nums">
        {filled} / {days.length}일 배정
      </span>
      <span
        className="h-2.5 overflow-hidden rounded-full border-[1.5px] border-ink bg-field"
        role="progressbar"
        aria-label="배정 진행률"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <span className="block h-full bg-primary" style={{ width: `${pct}%` }} />
      </span>
      <span className="text-[13px] leading-relaxed text-foreground">
        {next
          ? `다음 호스트: ${next.label}${nextSquadLabel} · ${assign[next.key] ?? "미정"}`
          : days.length
            ? "이번 달 호스트 기간이 끝났어요."
            : "이번 달은 호스트 근무일이 없어요."}
      </span>
      <span className="mt-auto text-sm font-bold text-primary-ink">
        {filled < days.length ? "빈 날짜 배정하러 가기 →" : "당번표 보기 →"}
      </span>
    </Link>
  );
}
