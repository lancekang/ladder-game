"use client";

import Link from "next/link";
import { Check, LogIn, Settings2 } from "lucide-react";
import { openAuthDialog, useAuth } from "@/lib/auth";
import { MIN_PLAYERS } from "@/lib/constants";
import {
  MIXED_SQUAD_ID,
  rosterStore,
  setActiveSquad,
  shortSquadLabel,
  useSquadState,
} from "@/lib/roster";
import { cn } from "@/lib/utils";

interface SquadSwitcherProps {
  disabled?: boolean;
  /** Compact mode for 280px game sidebars: places the manage/login link above so pills get full width. */
  compact?: boolean;
  /** Shows a link to `/squads/` when the signed-in user is a Squad Leader or Master. */
  showManageLink?: boolean;
  /** Called after switching with the new active roster names. */
  onSwitch?: (roster: string[], msg: string) => void;
  /** Called on error message (e.g. insufficient members). */
  onError?: (msg: string) => void;
  className?: string;
}

export function SquadSwitcher({
  disabled = false,
  compact = true,
  showManageLink = true,
  onSwitch,
  onError,
  className,
}: SquadSwitcherProps) {
  const { isAuthenticated, isLeader, supabaseEnabled } = useAuth();
  const state = useSquadState();
  const hasMixed = state.mixedNames.length >= MIN_PLAYERS;

  const pick = (squadId: string) => {
    if (disabled || squadId === state.activeSquadId) return;
    const r = setActiveSquad(squadId);
    if (!r.ok) {
      onError?.(r.msg);
      return;
    }
    onSwitch?.(rosterStore.get(), r.msg);
  };

  const pills = (
    <div role="group" aria-label="스쿼드 선택" className="flex min-w-0 flex-1 flex-wrap gap-1.5">
      {state.squads.map((squad) => {
        const isActive = state.activeSquadId === squad.id;
        const tooSmall = squad.members.length < MIN_PLAYERS;
        const label = compact ? shortSquadLabel(squad.name) : squad.name;
        return (
          <button
            key={squad.id}
            type="button"
            disabled={disabled || tooSmall}
            aria-pressed={isActive}
            aria-label={`${squad.name} (${squad.members.length}명)${tooSmall ? " · 2명 이상 필요" : ""}`}
            title={tooSmall ? `${squad.name}: 게임에 쓰려면 2명 이상 필요해요` : squad.name}
            onClick={() => pick(squad.id)}
            className={cn(
              "inline-flex shrink-0 items-center gap-1 rounded-lg border-[1.5px] font-extrabold whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-45",
              compact ? "min-h-10 px-2 text-xs md:min-h-9" : "min-h-10 px-3 text-[13px]",
              isActive
                ? "border-ink bg-primary text-primary-foreground shadow-[0_2px_0_var(--color-ink-shadow)]"
                : "border-control bg-field text-foreground hover:bg-muted",
            )}
          >
            {isActive && <Check className="size-3.5 shrink-0" strokeWidth={2.8} aria-hidden />}
            <span>{label}</span>
            <span className={cn("tabular-nums", isActive ? "opacity-90" : "text-subtle")}>
              {squad.members.length}
            </span>
          </button>
        );
      })}
      {hasMixed && (
        <button
          type="button"
          disabled={disabled}
          aria-pressed={state.activeSquadId === MIXED_SQUAD_ID}
          aria-label={`직접 조합 (${state.mixedNames.length}명)`}
          onClick={() => pick(MIXED_SQUAD_ID)}
          className={cn(
            "inline-flex shrink-0 items-center gap-1 rounded-lg border-[1.5px] font-extrabold whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-45",
            compact ? "min-h-10 px-2 text-xs md:min-h-9" : "min-h-10 px-3 text-[13px]",
            state.activeSquadId === MIXED_SQUAD_ID
              ? "border-ink bg-primary text-primary-foreground shadow-[0_2px_0_var(--color-ink-shadow)]"
              : "border-dashed border-primary-line bg-field text-foreground hover:bg-muted",
          )}
        >
          {state.activeSquadId === MIXED_SQUAD_ID && (
            <Check className="size-3.5 shrink-0" strokeWidth={2.8} aria-hidden />
          )}
          <span>{compact ? "조합" : "직접 조합"}</span>
          <span
            className={cn(
              "tabular-nums",
              state.activeSquadId === MIXED_SQUAD_ID ? "opacity-90" : "text-subtle",
            )}
          >
            {state.mixedNames.length}
          </span>
        </button>
      )}
    </div>
  );

  const actionControl =
    showManageLink && isLeader ? (
      <Link
        href="/squads/"
        prefetch={false}
        aria-label="스쿼드 · 멤버 관리"
        title="스쿼드 · 멤버 관리"
        className={
          compact
            ? "inline-flex min-h-8 items-center gap-1 rounded-md px-1.5 text-[11px] font-bold text-primary-ink hover:bg-muted"
            : "inline-flex min-h-10 shrink-0 items-center gap-1 rounded-lg border border-control bg-field px-2.5 text-xs font-bold text-subtle hover:bg-muted hover:text-foreground"
        }
      >
        <Settings2 className="size-3.5" aria-hidden />
        <span>관리</span>
      </Link>
    ) : !isAuthenticated && supabaseEnabled ? (
      <button
        type="button"
        disabled={disabled}
        onClick={() => openAuthDialog("사내 메일로 로그인하면 플로우·코어·싱크 등 사내 스쿼드 명단을 불러와요.")}
        className={
          compact
            ? "inline-flex min-h-8 items-center gap-1 rounded-md px-1.5 text-[11px] font-bold text-primary-ink hover:bg-muted"
            : "inline-flex min-h-10 shrink-0 items-center gap-1 rounded-lg border border-control bg-field px-2.5 text-xs font-bold text-primary-ink hover:bg-muted"
        }
      >
        <LogIn className="size-3.5" aria-hidden />
        <span>사내 명단 로그인</span>
      </button>
    ) : null;

  if (compact) {
    return (
      <div className={cn("space-y-1.5", className)}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-extrabold tracking-wide text-subtle">
            {isAuthenticated ? "스쿼드 전환" : "참가 명단"}
          </span>
          {actionControl}
        </div>
        {pills}
      </div>
    );
  }

  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", className)}>
      {pills}
      {actionControl}
    </div>
  );
}
