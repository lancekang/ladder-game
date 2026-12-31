"use client";

import { memo } from "react";
import { Info } from "lucide-react";
import { CLASS_META, type ActionImpact, type BattleFighter, MAX_FIGHTER_EP } from "@/lib/card-battle";
import { cn } from "@/lib/utils";
import { classPillToneClass } from "./battle-overlays";
import styles from "./deck-card.module.css";

export interface BattleFighterTileProps {
  fighter: BattleFighter;
  artUrl?: string;
  accentHue: number;
  isMyTurnReady: boolean;
  isAttackingNow: boolean;
  isWindup: boolean;
  isBystander: boolean;
  eventId: number;
  impact?: ActionImpact;
  isMvp: boolean;
  canTarget: boolean;
  isPrimaryAim: boolean;
  isSplashAim: boolean;
  showWeaknessHint: boolean;
  onSelectTarget: () => void;
  onInspect: () => void;
}

export const BattleFighterTile = memo(function BattleFighterTile({
  fighter,
  artUrl,
  accentHue,
  isMyTurnReady,
  isAttackingNow,
  isWindup,
  isBystander,
  eventId,
  impact,
  isMvp,
  canTarget,
  isPrimaryAim,
  isSplashAim,
  showWeaknessHint,
  onSelectTarget,
  onInspect,
}: BattleFighterTileProps) {
  const hpPct = Math.max(0, Math.min(100, Math.round((fighter.hp / Math.max(1, fighter.maxHp)) * 100)));
  const shieldPct = Math.max(0, Math.min(100, Math.round((fighter.shield / Math.max(1, fighter.maxHp)) * 100)));
  const epPct = Math.max(0, Math.min(100, Math.round((fighter.ep / MAX_FIGHTER_EP) * 100)));
  const ultReady = fighter.alive && fighter.ep >= MAX_FIGHTER_EP;

  const statusChip = fighter.alive
    ? fighter.tauntTurns > 0
      ? "🛡️도발"
      : fighter.counterStanceTurns > 0
        ? "🪞반격"
        : fighter.silencedTurns > 0
          ? "🔇봉인"
          : fighter.vulnerableTurns > 0
            ? "💔취약"
            : fighter.barriers > 0
              ? `♾️배리어${fighter.barriers}`
              : fighter.awakened
                ? "🔥각성"
                : null
    : null;

  const floatingStateBadge = isMyTurnReady
    ? { label: "⚡ 내 차례!", className: "bg-accent text-accent-foreground" }
    : isAttackingNow
      ? fighter.side === "attacker"
        ? { label: "⚔️ 공격 중!", className: "bg-hot text-hot-foreground" }
        : { label: "💥 적 공격!", className: "bg-danger text-danger-foreground" }
      : isWindup
        ? {
            label: "⚠️ 공격 준비",
            className: fighter.side === "defender" ? "bg-danger text-danger-foreground" : "bg-info text-info-foreground",
          }
        : isMvp
          ? { label: "👑 MVP", className: "bg-(--arena-gold) text-(--arena-gold-ink)" }
          : null;

  const inner = (
    <>
      {floatingStateBadge && (
        <span
          className={cn(
            "pointer-events-none absolute -top-3 left-1/2 z-30 -translate-x-1/2 rounded-sm px-1.5 py-0.5 text-xs leading-none font-black whitespace-nowrap shadow-md sm:px-2",
            floatingStateBadge.className,
          )}
        >
          {floatingStateBadge.label}
        </span>
      )}

      {impact && (
        <div key={eventId} className="pointer-events-none absolute inset-0 z-20">
          <div className="absolute inset-0 overflow-hidden rounded-xl">
            {impact.vfx === "slash" && (impact.damage ?? 0) > 0 && (
              <div
                className={cn(
                  styles.vfxSlash,
                  "absolute top-1/2 left-[-10%] h-1.5 w-[120%] rounded-full bg-linear-to-r from-transparent via-(--arena-gold) to-white shadow-[0_0_14px_var(--arena-ink)]",
                )}
              />
            )}
            {(impact.vfx === "impact" || impact.vfx === "blast") && (impact.damage ?? 0) > 0 && (
              <div
                className={cn(
                  styles.vfxImpact,
                  "absolute top-1/3 left-1/2 size-14 -translate-x-1/2 -translate-y-1/2 rounded-full border-4",
                  impact.vfx === "blast" ? "border-info bg-info/25" : "border-(--arena-gold) bg-hot/30",
                )}
              />
            )}
          </div>
          <span
            className={cn(
              styles.floatDamage,
              "absolute top-[30%] left-1/2 rounded-md px-2 py-0.5 text-sm leading-none font-black whitespace-nowrap tabular-nums shadow-lg sm:text-base",
              impact.blocked || impact.dodged
                ? "bg-info text-info-foreground"
                : impact.heal
                  ? "bg-success text-success-foreground"
                  : impact.shieldGain
                    ? "bg-info text-info-foreground"
                    : impact.crit
                      ? "border border-white bg-(--arena-gold) text-(--arena-gold-ink)"
                      : "bg-hot text-hot-foreground",
            )}
          >
            {impact.statusTag
              ? `${impact.statusTag}${impact.damage ? ` -${impact.damage}` : ""}`
              : impact.blocked
                ? "배리어 방어!"
                : impact.dodged
                  ? "회피!"
                  : impact.heal
                    ? `+${impact.heal} 회복`
                    : impact.shieldGain
                      ? `보호막 +${impact.shieldGain}`
                      : `${impact.crit ? "💥치명타 " : impact.weakness ? "⚡약점 " : ""}-${impact.damage ?? 0}`}
          </span>
        </div>
      )}

      {/* Top Metadata Row */}
      <div className="flex min-h-5 items-center justify-center gap-1 text-xs font-black text-(--arena-muted) tabular-nums sm:justify-between">
        <span className="hidden shrink-0 sm:inline">#{fighter.slot + 1}</span>
        <span
          className={cn(
            "inline-flex min-w-0 items-center gap-0.5 truncate rounded-sm px-1 py-0.5 text-xs leading-none font-black sm:px-1.5",
            classPillToneClass(fighter.primaryClass),
          )}
        >
          <span className="hidden sm:inline" aria-hidden>
            {CLASS_META[fighter.primaryClass].emoji}
          </span>
          <span className="truncate">{CLASS_META[fighter.primaryClass].label}</span>
        </span>
      </div>

      {/* Portrait Frame */}
      <div className="relative my-1 aspect-[3/3.3] w-full shrink-0 overflow-hidden rounded-lg border border-white/20 bg-(--arena-well)/75">
        {artUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={artUrl}
            alt=""
            referrerPolicy="no-referrer"
            className={cn(
              "absolute inset-0 size-full object-cover object-[50%_16%]",
              fighter.portraitCrop === "close" && styles.cropClose,
              fighter.portraitCrop === "hero" && styles.cropHero,
              fighter.portraitCrop === "upper" && styles.cropUpper,
              fighter.portraitCrop === "wide" && styles.cropWide,
            )}
          />
        ) : (
          <div className="absolute inset-0 grid place-items-center text-2xl sm:text-3xl">
            <span aria-hidden>{fighter.emblem}</span>
          </div>
        )}
        {fighter.formTag && !(((isPrimaryAim || isSplashAim) && fighter.alive) || ultReady) && (
          <span
            className="pointer-events-none absolute inset-x-0.5 bottom-0.5 z-10 hidden truncate rounded-sm bg-(--arena-well)/85 px-1 py-0.5 text-center text-xs leading-none font-black text-(--arena-gold) sm:block"
          >
            {fighter.formTag}
          </span>
        )}

        {(statusChip || (showWeaknessHint && fighter.alive)) && (
          <div className="pointer-events-none absolute inset-x-0.5 top-0.5 z-10 flex items-start justify-between gap-0.5">
            {statusChip ? (
              <span className="truncate rounded-sm bg-(--arena-well)/92 px-1 py-0.5 text-xs leading-none font-black text-white shadow sm:px-1.5">
                {statusChip}
              </span>
            ) : (
              <span />
            )}
            {showWeaknessHint && fighter.alive && (
              <span className="shrink-0 rounded-sm bg-(--arena-gold) px-1 py-0.5 text-xs leading-none font-black text-(--arena-gold-ink) shadow sm:px-1.5">
                <span className="sm:hidden" aria-label="약점 +25%">⚡</span>
                <span className="hidden sm:inline">⚡약점+25%</span>
              </span>
            )}
          </div>
        )}

        {(((isPrimaryAim || isSplashAim) && fighter.alive) || ultReady) && (
          <div className="pointer-events-none absolute inset-x-0.5 bottom-0.5 z-10 flex items-end justify-between gap-0.5">
            {(isPrimaryAim || isSplashAim) && fighter.alive ? (
              <span
                className={cn(
                  "shrink-0 rounded-sm px-1 py-0.5 text-xs leading-none font-black shadow sm:px-1.5",
                  isPrimaryAim ? "bg-hot text-hot-foreground" : "bg-warn text-warn-foreground",
                )}
              >
                <span className="sm:hidden" aria-label={isPrimaryAim ? "조준" : "범위"}>
                  {isPrimaryAim ? "🎯" : "💥"}
                </span>
                <span className="hidden sm:inline">{isPrimaryAim ? "🎯조준" : "💥범위"}</span>
              </span>
            ) : (
              <span />
            )}
            {ultReady && (
              <span className="shrink-0 rounded-sm bg-(--arena-gold) px-1 py-0.5 text-xs leading-none font-black text-(--arena-gold-ink) shadow sm:px-1.5">
                <span className="sm:hidden" aria-label="필살기 준비 완료">🌟</span>
                <span className="hidden sm:inline">🌟 필살 MAX</span>
              </span>
            )}
          </div>
        )}
      </div>

      <strong className="block truncate text-xs leading-tight font-black text-(--arena-ink) sm:text-sm">
        {fighter.name}
      </strong>

      <div className="mt-1 space-y-0.5">
        <div className="h-2 overflow-hidden rounded-full bg-(--arena-well)">
          <div
            className={cn("h-full transition-all", hpPct > 50 ? "bg-success" : hpPct > 24 ? "bg-warn" : "bg-danger")}
            style={{ width: `${hpPct}%` }}
          />
        </div>
        <div className={cn("h-1.5 overflow-hidden rounded-full bg-(--arena-well)", fighter.shield <= 0 && "opacity-0")}>
          <div className="h-full bg-info transition-all" style={{ width: `${fighter.shield > 0 ? shieldPct : 0}%` }} />
        </div>
        <div
          className={cn(
            "h-1.5 overflow-hidden rounded-full bg-(--arena-well)",
            ultReady && styles.epMaxGlow,
          )}
          title={`필살기 게이지 ${fighter.ep}/100`}
        >
          <div className="h-full bg-(--arena-gold) transition-all" style={{ width: `${epPct}%` }} />
        </div>
        <div className="text-xs font-extrabold text-(--arena-muted) tabular-nums">
          <span className="sm:hidden">{fighter.alive ? fighter.hp : "KO"}</span>
          <span className="hidden sm:inline">{fighter.alive ? `HP ${fighter.hp}` : "전투불능"}</span>
        </div>
      </div>
    </>
  );

  const tileClass = cn(
    "relative flex w-full min-w-0 flex-col justify-between rounded-xl border p-1 text-center transition-all sm:p-2",
    fighter.alive
      ? "border-white/25 bg-(--arena-well)/85"
      : "border-white/10 bg-(--arena-well)/40 opacity-45 grayscale",
    isMyTurnReady && styles.myTurnSpotlight,
    isAttackingNow &&
      (fighter.side === "attacker"
        ? cn(styles.allyAttackingSpotlight, styles.actorLunge)
        : cn(styles.enemyAttackingSpotlight, styles.actorLunge)),
    isWindup && styles.enemyWindupSpotlight,
    isBystander && styles.bystanderDim,
    isPrimaryAim && !isMyTurnReady && "border-hot ring-2 ring-hot",
    isSplashAim && !isMyTurnReady && "border-warn ring-1 ring-warn",
    canTarget && "cursor-pointer hover:-translate-y-0.5 hover:border-(--arena-gold)",
    impact && (impact.damage ?? 0) > 0 && styles.hitShake,
    isMvp && "border-(--arena-gold) ring-2 ring-(--arena-gold)",
  );

  const styleVars = { "--card-hue": accentHue } as React.CSSProperties;

  return (
    <div className="relative min-w-0">
      {canTarget ? (
        <button
          type="button"
          onClick={onSelectTarget}
          style={styleVars}
          aria-label={`${fighter.name} 조준 (한 번 더 누르면 스킬 발동)`}
          className={tileClass}
        >
          {inner}
        </button>
      ) : (
        <button
          type="button"
          onClick={onInspect}
          style={styleVars}
          aria-label={`${fighter.name} 상세 스탯 보기`}
          className={cn(tileClass, "cursor-pointer hover:border-(--arena-gold)/70")}
        >
          {inner}
        </button>
      )}
      {canTarget && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onInspect();
          }}
          aria-label={`${fighter.name} 정보 보기`}
          className="absolute top-0.5 right-0.5 z-30 grid size-7 place-items-center rounded-full border border-white/25 bg-(--arena-well)/90 text-(--arena-ink) hover:bg-white/15 sm:size-7"
        >
          <Info className="size-3.5" aria-hidden />
        </button>
      )}
    </div>
  );
});
