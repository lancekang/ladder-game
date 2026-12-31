"use client";

import { useEffect } from "react";
import { ClipboardCopy, RotateCcw, ScrollText, Shield, Trophy, XIcon } from "lucide-react";
import { ModalFrame } from "@/components/squad-dialogs";
import { Button } from "@/components/ui/button";
import {
  CLASS_META,
  type CardClass,
  type CutInBanner,
  type InteractiveBattleState,
  getClassGroup,
} from "@/lib/card-battle";
import { cn } from "@/lib/utils";
import styles from "./deck-card.module.css";

export interface PhaseSplashPayload {
  id: number;
  tone: "battle" | "round" | "ally" | "enemy" | "auto";
  eyebrow: string;
  title: string;
  subtitle?: string;
}

/** Shared high-contrast class pill CSS Module tone based on combat triangle group. */
export function classPillToneClass(cls: CardClass): string {
  const group = getClassGroup(cls);
  if (group === "strike") return styles.classPillStrike;
  if (group === "arcane") return styles.classPillArcane;
  return styles.classPillGuard;
}

const SPLASH_TONE_CLASSES: Record<
  PhaseSplashPayload["tone"],
  { border: string; eyebrow: string; shadow: string }
> = {
  battle: {
    border: "border-(--arena-gold)",
    eyebrow: "bg-(--arena-gold) text-(--arena-gold-ink)",
    shadow: "shadow-[0_14px_40px_color-mix(in_srgb,var(--arena-gold)_38%,transparent)]",
  },
  round: {
    border: "border-(--arena-gold)",
    eyebrow: "bg-(--arena-gold) text-(--arena-gold-ink)",
    shadow: "shadow-[0_14px_40px_color-mix(in_srgb,var(--arena-gold)_36%,transparent)]",
  },
  ally: {
    border: "border-accent",
    eyebrow: "bg-accent text-accent-foreground",
    shadow: "shadow-[0_14px_40px_color-mix(in_srgb,var(--accent)_38%,transparent)]",
  },
  enemy: {
    border: "border-danger",
    eyebrow: "bg-danger text-danger-foreground",
    shadow: "shadow-[0_14px_40px_color-mix(in_srgb,var(--danger)_42%,transparent)]",
  },
  auto: {
    border: "border-info",
    eyebrow: "bg-info text-info-foreground",
    shadow: "shadow-[0_14px_40px_color-mix(in_srgb,var(--info)_38%,transparent)]",
  },
};

/**
 * Floating zero-layout-shift phase/turn splash banner.
 * Intentionally excludes live-region roles so the narrator headline stays the single announcer.
 */
export function BattlePhaseSplash({ splash }: { splash: PhaseSplashPayload | null }) {
  if (!splash) return null;
  const tone = SPLASH_TONE_CLASSES[splash.tone];

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-3 top-[19%] z-[25] flex justify-center sm:inset-x-8"
    >
      <div
        key={splash.id}
        className={cn(
          styles.phaseSplashBanner,
          "flex max-w-md flex-col items-center gap-1 rounded-2xl border-2 bg-(--arena-well)/94 px-5 py-3 text-center sm:max-w-lg sm:px-7 sm:py-3.5",
          tone.border,
          tone.shadow,
        )}
      >
        <span
          className={cn(
            "rounded-sm px-2 py-0.5 text-xs font-black tracking-[0.14em] uppercase",
            tone.eyebrow,
          )}
        >
          {splash.eyebrow}
        </span>
        <div className="text-lg font-black tracking-tight text-white sm:text-2xl">
          {splash.title}
        </div>
        {splash.subtitle && (
          <p className="text-sm font-bold text-(--arena-muted)">
            {splash.subtitle}
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * Full-stage cinematic scrim for ultimate skill cut-ins.
 * Click anywhere on the scrim, click the close button, or press Escape to dismiss immediately.
 */
export function UltimateCutInLayer({
  cutIn,
  eventId,
  artUrl,
  onDismiss,
}: {
  cutIn: CutInBanner | null;
  eventId: number;
  artUrl?: string;
  onDismiss: () => void;
}) {
  useEffect(() => {
    if (!cutIn) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onDismiss();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [cutIn, onDismiss]);

  if (!cutIn) return null;

  const isAlly = cutIn.side === "attacker";

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-(--arena-well)/78 p-3 backdrop-blur-[3px] sm:p-6">
      <button
        type="button"
        onClick={onDismiss}
        aria-label="필살기 컷인 연출 건너뛰기"
        className="absolute inset-0 cursor-pointer"
      />

      <div
        key={eventId}
        className={cn(
          styles.cutInOverlay,
          "pointer-events-none relative z-10 w-full max-w-2xl -skew-x-2 overflow-hidden rounded-2xl border-2 p-4 shadow-[0_24px_64px_color-mix(in_srgb,var(--arena-well)_82%,transparent)] sm:p-6",
          isAlly ? "border-(--arena-gold)" : "border-danger",
        )}
        style={{
          backgroundImage: isAlly
            ? "linear-gradient(115deg, color-mix(in srgb, var(--arena-gold) 28%, var(--arena-well)), var(--arena-well) 56%, color-mix(in srgb, var(--hot) 24%, var(--arena-well)))"
            : "linear-gradient(115deg, color-mix(in srgb, var(--danger) 32%, var(--arena-well)), var(--arena-well) 56%, color-mix(in srgb, var(--arena-gold) 18%, var(--arena-well)))",
        }}
      >
        <button
          type="button"
          onClick={onDismiss}
          aria-label="컷인 닫기"
          className="pointer-events-auto absolute top-2 right-2 z-20 grid size-11 skew-x-2 place-items-center rounded-full border border-white/25 bg-(--arena-well)/85 text-(--arena-ink) hover:bg-white/15"
        >
          <XIcon className="size-4" strokeWidth={2.4} aria-hidden />
        </button>

        <div className="flex skew-x-2 flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
          <div
            className={cn(
              "relative size-24 shrink-0 overflow-hidden rounded-xl border-2 bg-(--arena-well) sm:size-32",
              isAlly ? "border-(--arena-gold)" : "border-danger",
            )}
          >
            {artUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={artUrl}
                alt=""
                referrerPolicy="no-referrer"
                className={cn(
                  "size-full object-cover object-[50%_15%]",
                  cutIn.portraitCrop === "close" && styles.cropClose,
                  cutIn.portraitCrop === "hero" && styles.cropHero,
                  cutIn.portraitCrop === "upper" && styles.cropUpper,
                  cutIn.portraitCrop === "wide" && styles.cropWide,
                )}
              />
            ) : (
              <div className="grid size-full place-items-center text-5xl sm:text-6xl">
                <span aria-hidden>{cutIn.emblem}</span>
              </div>
            )}
            {cutIn.formTag && (
              <span className="pointer-events-none absolute inset-x-1 bottom-1 truncate rounded-sm bg-(--arena-well)/90 px-1 py-0.5 text-center text-xs leading-none font-black text-(--arena-gold)">
                {cutIn.formTag}
              </span>
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1.5 pr-6 sm:pr-8">
            <div className="flex flex-wrap items-center justify-center gap-1.5 sm:justify-start">
              <span
                className={cn(
                  "rounded-sm px-2 py-0.5 text-xs font-black tracking-wide",
                  isAlly ? "bg-(--arena-gold) text-(--arena-gold-ink)" : "bg-danger text-danger-foreground",
                )}
              >
                <span aria-hidden>🌟 </span>
                {isAlly ? "아군 고유 필살기!" : "상대 고유 필살기!"}
              </span>
              <span className="text-xs font-extrabold text-(--arena-gold) sm:text-sm">
                {cutIn.actorName} · {cutIn.actorTitle}
              </span>
            </div>

            <div className="text-xl font-black tracking-tight text-white sm:text-3xl">
              「{cutIn.skillName}」
            </div>

            <p className="text-sm leading-relaxed font-semibold text-(--arena-muted) sm:text-base">
              {cutIn.skillDesc}
            </p>

            <p className="pt-0.5 text-xs font-bold text-(--arena-muted)/85">
              화면 아무 곳이나 누르면 바로 넘어갑니다
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export interface BattleResultDialogProps {
  open: boolean;
  battle: InteractiveBattleState;
  isRanked: boolean;
  ratingDelta: number | null;
  savingResult: boolean;
  mvpArtUrl?: string;
  onCloseKeepStage: () => void;
  onRematch?: () => void;
  onCopyResult: () => void;
  onCloseAndFold: () => void;
}

/**
 * Post-battle result spotlight built on shared native `<dialog>` `ModalFrame`.
 * Never adds redundant `role="dialog"` or `aria-modal` attributes.
 */
export function BattleResultDialog({
  open,
  battle,
  isRanked,
  ratingDelta,
  savingResult,
  mvpArtUrl,
  onCloseKeepStage,
  onRematch,
  onCopyResult,
  onCloseAndFold,
}: BattleResultDialogProps) {
  const won = Boolean(battle.attackerWon);
  const mvpFighter = battle.mvpUid
    ? (battle.fighters.find((f) => f.uid === battle.mvpUid) ?? null)
    : null;
  const allies = battle.fighters.filter((f) => f.side === "attacker");
  const enemies = battle.fighters.filter((f) => f.side === "defender");
  const allyAlive = allies.filter((f) => f.alive).length;
  const enemyAlive = enemies.filter((f) => f.alive).length;
  const canRematch = !isRanked && Boolean(onRematch);

  return (
    <ModalFrame
      open={open}
      wide={true}
      title={won ? "🏆 VICTORY!" : "🛡️ DEFEAT"}
      description={`${battle.attackerLabel} vs ${battle.defenderLabel} · 총 ${battle.round}라운드 결전`}
      onClose={onCloseKeepStage}
    >
      <div className="space-y-4">
        {/* Outcome Hero Panel */}
        <div
          className={cn(
            "space-y-3 rounded-2xl border-2 p-4 text-center text-(--arena-ink) shadow-inner",
            won ? "border-(--arena-gold)" : "border-danger-line",
          )}
          style={{
            background: won
              ? "radial-gradient(ellipse at 50% 0%, color-mix(in srgb, var(--arena-gold) 32%, transparent), transparent 72%), linear-gradient(165deg, var(--arena-top), var(--arena-well))"
              : "radial-gradient(ellipse at 50% 0%, color-mix(in srgb, var(--danger) 30%, transparent), transparent 72%), linear-gradient(165deg, var(--arena-top), var(--arena-well))",
          }}
        >
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-sm px-2.5 py-0.5 text-xs font-black",
                won ? "bg-(--arena-gold) text-(--arena-gold-ink)" : "bg-danger text-danger-foreground",
              )}
            >
              {won ? (
                <Trophy className="size-3.5" aria-hidden />
              ) : (
                <Shield className="size-3.5" aria-hidden />
              )}
              {isRanked ? "공식 랭크전 결과" : "친선 모의전 결과"}
            </span>
            <span className="rounded-sm border border-white/20 bg-white/10 px-2 py-0.5 text-xs font-extrabold text-(--arena-ink) tabular-nums">
              {battle.round} / {battle.maxRounds} 라운드
            </span>
            {ratingDelta !== null && (
              <span
                className={cn(
                  "rounded-sm px-2 py-0.5 text-xs font-black tabular-nums",
                  ratingDelta >= 0 ? "bg-success text-success-foreground" : "bg-danger text-danger-foreground",
                )}
              >
                {ratingDelta >= 0 ? `+${ratingDelta}` : ratingDelta} RP
              </span>
            )}
            {savingResult && (
              <span className="text-xs font-bold text-(--arena-muted)">기록 저장 중…</span>
            )}
          </div>

          <p className="text-base font-black text-white sm:text-lg">
            {won ? "화려한 전술로 승리를 쟁취했습니다!" : "상대 방어 진형에 아쉽게 막혔습니다."}
          </p>

          <div className="grid grid-cols-2 gap-2 pt-1 text-[0.8125rem] font-extrabold tabular-nums">
            <div className="rounded-xl border border-white/15 bg-(--arena-well)/75 px-3 py-2">
              <span className="block text-xs font-bold text-(--arena-muted)">아군 생존</span>
              <span className="text-sm font-black text-(--arena-gold)">
                {allyAlive} / {allies.length}
              </span>
            </div>
            <div className="rounded-xl border border-white/15 bg-(--arena-well)/75 px-3 py-2">
              <span className="block text-xs font-bold text-(--arena-muted)">상대 생존</span>
              <span className="text-sm font-black text-hot">
                {enemyAlive} / {enemies.length}
              </span>
            </div>
          </div>
        </div>

        {/* MVP Fighter Spotlight Card */}
        {mvpFighter && (
          <div className="flex items-center gap-3.5 rounded-2xl border-2 border-control bg-well p-3.5">
            <div className="relative size-20 shrink-0 overflow-hidden rounded-xl border-2 border-(--arena-gold) bg-(--arena-well) sm:size-24">
              {mvpArtUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={mvpArtUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="size-full object-cover object-[50%_15%]"
                />
              ) : (
                <div className="grid size-full place-items-center text-4xl">
                  <span aria-hidden>{mvpFighter.emblem}</span>
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-sm bg-(--arena-gold) px-2 py-0.5 text-xs font-black text-(--arena-gold-ink)">
                  👑 MVP · {mvpFighter.side === "attacker" ? "아군" : "상대"}
                </span>
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-xs font-black",
                    classPillToneClass(mvpFighter.primaryClass),
                  )}
                >
                  <span aria-hidden>{CLASS_META[mvpFighter.primaryClass].emoji}</span>
                  <span>{CLASS_META[mvpFighter.primaryClass].label}</span>
                </span>
              </div>

              <div>
                <div className="truncate text-base font-black text-foreground">
                  {mvpFighter.name}
                </div>
                <div className="truncate text-sm font-bold text-subtle">{mvpFighter.title}</div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-sm font-bold tabular-nums">
                <span className="rounded-md bg-card px-2 py-0.5 text-primary">
                  총 피해량 {mvpFighter.totalDamageDealt.toLocaleString()}
                </span>
                <span className="text-subtle">
                  {mvpFighter.alive
                    ? `생존 HP ${mvpFighter.hp}/${mvpFighter.maxHp}`
                    : "전투불능"}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {canRematch && (
            <Button
              type="button"
              variant="cta"
              className="min-h-11 w-full font-black"
              onClick={onRematch}
            >
              <RotateCcw className="size-4" aria-hidden />
              즉시 재대결
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            className="min-h-11 w-full bg-field font-bold"
            onClick={onCopyResult}
          >
            <ClipboardCopy className="size-4" aria-hidden />
            전투 결과 복사
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="min-h-11 w-full font-bold"
            onClick={onCloseKeepStage}
          >
            <ScrollText className="size-4" aria-hidden />
            전장 · 로그 확인
          </Button>
          <Button
            type="button"
            variant={canRematch ? "default" : "cta"}
            className="min-h-11 w-full font-black"
            onClick={onCloseAndFold}
          >
            <span aria-hidden>🏟️</span>
            로비로 돌아가기
          </Button>
        </div>
      </div>
    </ModalFrame>
  );
}
