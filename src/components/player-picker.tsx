"use client";

import { cn } from "@/lib/utils";
import { mascotAt } from "@/lib/constants";
import { useRoster } from "@/lib/roster";
import { type ScoreGame, resolveActivePlayer, selectPlayer, useScores } from "@/lib/scores";

/** One-tap player selection for the score games (no typing needed). */
export function PlayerPicker({
  game,
  disabled = false,
  onSelect,
}: {
  game: ScoreGame;
  disabled?: boolean;
  onSelect?: (name: string) => void;
}) {
  const roster = useRoster();
  const scores = useScores();
  const active = resolveActivePlayer(scores, roster);

  return (
    <div className="mb-4 rounded-[14px] border-[1.5px] border-sand-line bg-sand p-3.5">
      <div className="flex items-center justify-between gap-2 text-xs text-[#5e526d]">
        <span>현재 도전자</span>
        <strong className="text-[13px] text-text">{active}</strong>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-1.5" aria-label="플레이어 선택">
        {roster.map((name, idx) => {
          const rec = scores[game][name];
          const played = Boolean(rec && rec.plays > 0);
          const isActive = name === active;
          return (
            <button
              key={name}
              type="button"
              disabled={disabled}
              aria-pressed={isActive}
              onClick={() => {
                selectPlayer(name);
                onSelect?.(name);
              }}
              className={cn(
                "rounded-full border-[1.5px] px-2.5 py-1.5 text-xs font-bold transition-transform hover:-translate-y-0.5 disabled:opacity-45",
                isActive
                  ? "border-ink bg-violet text-white shadow-[0_2px_0_var(--color-ink)]"
                  : played
                    ? "border-lime-line bg-lime-soft text-[#484052]"
                    : "border-lavender-line bg-white text-[#484052]",
              )}
            >
              {mascotAt(idx)} {name}
              {played ? (game === "dice" ? ` · ${rec.latest}점` : " ✓") : ""}
            </button>
          );
        })}
      </div>
    </div>
  );
}
