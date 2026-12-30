"use client";

import { useState } from "react";
import { toast } from "sonner";
import { AddPlayerForm, RemoveButton } from "@/components/roster-box";
import { SquadSwitcher } from "@/components/squad-switcher";
import { cn } from "@/lib/utils";
import { MAX_PLAYERS, MIN_PLAYERS, mascotAt } from "@/lib/constants";
import { getActiveSquadLabel, removeRosterMember, rosterStore, useRoster, useSquadState } from "@/lib/roster";
import { type ScoreGame, getActivePlayer, resolveActivePlayer, selectPlayer, useScores } from "@/lib/scores";

/** The currently selected challenger (reactive). */
export function useActivePlayer(): string {
  return resolveActivePlayer(useScores(), useRoster());
}

/** Moves the turn to the next person in the roster and returns their name. */
export function selectNextPlayer(): string {
  const roster = rosterStore.get();
  const next = roster[(roster.indexOf(getActivePlayer()) + 1) % roster.length];
  selectPlayer(next);
  return next;
}

/** One-tap player selection for the score games, with inline add / remove. */
export function PlayerPicker({
  game,
  disabled = false,
  onSelect,
  onRosterChange,
}: {
  game: ScoreGame;
  disabled?: boolean;
  onSelect?: (name: string) => void;
  /** Called after a player is added or removed here. */
  onRosterChange?: () => void;
}) {
  const state = useSquadState();
  const roster = useRoster();
  const scores = useScores();
  const active = resolveActivePlayer(scores, roster);
  const squadLabel = getActiveSquadLabel(state);
  const [adding, setAdding] = useState(false);

  const canRemove = roster.length > MIN_PLAYERS && !disabled;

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

  return (
    <div className="mb-4 rounded-2xl border-[1.5px] border-well-line bg-well p-3">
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
  );
}
