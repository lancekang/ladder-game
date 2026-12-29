"use client";

import { memo, useId } from "react";
import type { Mark } from "@/lib/play";
import { cn } from "@/lib/utils";

type Props = {
  players: string[];
  marks: (Mark & { detail?: string })[];
  active?: string;
  latest?: string;
  unit: "점" | "ms";
};

const medals = ["🥇", "🥈", "🥉"];
const number = new Intl.NumberFormat("ko-KR");

/** Both kinds of bars show performance relative to the leader. */
export const LiveBoard = memo(function LiveBoard({ players, marks, active, latest, unit }: Props) {
  const heading = useId();
  const timed = unit === "ms";
  const byName = new Map(marks.map(m => [m.name, m]));
  const scored = players.flatMap(name => byName.get(name) ?? [])
    .sort((a, b) => timed ? a.value - b.value : b.value - a.value);
  const waiting = players.filter(name => !byName.has(name));
  const best = scored[0]?.value ?? 0;
  const done = scored.length === players.length;
  return (
    <section aria-labelledby={heading} className="ink-box min-w-0 rounded-2xl bg-card p-3 text-left tabular-nums [overflow-wrap:anywhere] sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 id={heading} className="font-black">🏆 {done ? "최종 기록" : "실시간 순위"}</h2>
        <span role="status" className="rounded-sm bg-secondary px-3 py-1 text-xs font-bold text-secondary-foreground">
          {scored.length} / {players.length} 완료
        </span>
      </div>
      <div className="my-3 h-1.5 overflow-hidden rounded-full bg-well" role="progressbar" aria-label="참가자 진행률"
        aria-valuemin={0} aria-valuemax={players.length} aria-valuenow={scored.length}>
        <div className="h-full rounded-full bg-primary motion-safe:transition-[width]" style={{width: scored.length / players.length * 100 + "%"}}/>
      </div>
      {timed && <p className="mb-2 text-xs text-subtle">반응 시간이 짧을수록 높은 순위예요.</p>}
      <ol className="space-y-1.5">
        {scored.map(({name, value, detail}, i) => {
          const rank = scored.findIndex(m => m.value === value) + 1;
          const tied = rank !== i + 1 || scored[i+1]?.value === value;
          const ratio = timed ? (best + 1) / (value + 1) : best ? value / best : 0;
          return (
            <li key={name} className={cn("flex items-center gap-2 rounded-lg border px-2 py-2",
              rank === 1 ? "border-warn-line bg-warn-soft" : "border-border bg-card",
              latest === name && "score-arrival")}>
              <span className="w-11 shrink-0 whitespace-nowrap text-center text-sm font-bold">
                {rank <= 3 && <span className="block text-lg leading-tight" aria-hidden>{medals[rank-1]}</span>}
                <span className="block text-[11px]">{tied && "공동 "}{rank}위</span>
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1">
                  <b className="min-w-0 flex-1 text-sm">{name}</b>
                  {latest === name && <span className="shrink-0 rounded-sm bg-accent px-2 py-0.5 text-[11px] font-bold text-accent-foreground">방금</span>}
                  <strong>{number.format(value)}{unit}</strong>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-foreground/10">
                  <div className="h-full rounded-full bg-primary motion-safe:transition-[width]" style={{width: ratio * 100 + "%"}}/>
                </div>
                {detail && <div className="mt-1 text-xs text-subtle">{detail}</div>}
              </div>
            </li>
          );
        })}
        {waiting.map(name => (
          <li key={name} aria-current={active === name ? "step" : undefined}
            className={cn("flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm",
              active === name ? "bg-primary font-black text-primary-foreground" : "bg-well text-subtle")}>
            <span>{active === name && "▶ "}{name}</span>
            <span className="shrink-0 text-xs">{active === name ? "도전 차례" : "대기 중"}</span>
          </li>
        ))}
      </ol>
    </section>
  );
});
