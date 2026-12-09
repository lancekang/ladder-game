"use client";

import { useState } from "react";
import { toast } from "sonner";
import { AddPlayerForm } from "@/components/roster-box";
import { cn } from "@/lib/utils";
import { MAX_PLAYERS, mascotAt } from "@/lib/constants";
import { useRoster } from "@/lib/roster";
import { type ScoreGame, resolveActivePlayer, selectPlayer, useScores } from "@/lib/scores";

/** The currently selected challenger (reactive). */
export function useActivePlayer(): string {
  return resolveActivePlayer(useScores(), useRoster());
}

/** One-tap player selection for the score games, with inline "add player". */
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
  const [adding, setAdding] = useState(false);

  const choose = (name: string) => {
    selectPlayer(name);
    onSelect?.(name);
  };

  return (
    <div className="mb-4 rounded-[14px] border-[1.5px] border-well-line bg-well p-3.5">
      <div className="flex items-center justify-between gap-2 text-xs text-subtle">
        <span>현재 도전자</span>
        <strong className="text-sm text-foreground">{active}</strong>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-2" aria-label="플레이어 선택">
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
              onClick={() => choose(name)}
              className={cn(
                "min-h-9 rounded-full border-[1.5px] px-3 py-1.5 text-[13px] font-bold transition-transform hover:-translate-y-0.5 disabled:opacity-45",
                isActive
                  ? "border-ink bg-primary text-primary-foreground shadow-[0_2px_0_var(--color-ink-shadow)]"
                  : played
                    ? "border-success-line bg-success-soft text-foreground"
                    : "border-primary-line bg-field text-foreground",
              )}
            >
              {mascotAt(idx)} {name}
              {played ? (game === "dice" ? ` · ${rec.latest}점` : " ✓") : ""}
            </button>
          );
        })}
        {roster.length < MAX_PLAYERS && (
          <button
            type="button"
            disabled={disabled}
            aria-expanded={adding}
            onClick={() => setAdding((v) => !v)}
            className="min-h-9 rounded-full border-[1.5px] border-dashed border-primary-ink bg-field/60 px-3 py-1.5 text-[13px] font-bold text-primary-ink disabled:opacity-45"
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
  );
}
