"use client";

import { ChevronRight, ClipboardCopy, Crosshair, RotateCcw, Sparkles, Trophy, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  CLASS_META,
  CLASS_TRIANGLE_SUMMARY,
  type BattleFighter,
  type InteractiveBattleState,
  MAX_FIGHTER_EP,
  MAX_TEAM_SP,
  type MoveDescriptor,
  type MoveType,
  hasClassAdvantage,
} from "@/lib/card-battle";
import { cue } from "@/lib/play";
import { cn } from "@/lib/utils";
import { classPillToneClass } from "./battle-overlays";
import styles from "./deck-card.module.css";

export function BattleCommandConsole({
  battle,
  isReplay,
  isRanked,
  isPlayerCommandReady,
  turnPhase,
  paused,
  autoMode,
  nextScheduledActor,
  actorMoves,
  effectiveMove,
  activeMoveInfo,
  aimedFighter,
  teamMetrics,
  mvpFighter,
  nextAllyPreview,
  ratingDelta,
  savingResult,
  artUrls,
  onSelectMove,
  onCommit,
  onToggleAuto,
  onAdvancePresentation,
  onOpenResultModal,
  onRematch,
  onCopyResult,
  onFoldStage,
}: {
  battle: InteractiveBattleState;
  isReplay: boolean;
  isRanked: boolean;
  isPlayerCommandReady: boolean;
  turnPhase: "presenting" | "windup" | "ready";
  paused: boolean;
  autoMode: boolean;
  nextScheduledActor: BattleFighter | null;
  actorMoves: MoveDescriptor[];
  effectiveMove: MoveType;
  activeMoveInfo: MoveDescriptor | null;
  aimedFighter: BattleFighter | null;
  teamMetrics: {
    allyAlive: number;
    allyTotal: number;
    allyHpPct: number;
    enemyAlive: number;
    enemyTotal: number;
    enemyHpPct: number;
  } | null;
  mvpFighter: BattleFighter | null;
  nextAllyPreview: BattleFighter | null;
  ratingDelta: number | null;
  savingResult: boolean;
  artUrls: Record<string, string>;
  onSelectMove: (mv: MoveType) => void;
  onCommit: () => void;
  onToggleAuto: () => void;
  onAdvancePresentation: () => void;
  onOpenResultModal: () => void;
  onRematch?: () => void;
  onCopyResult: () => void;
  onFoldStage: () => void;
}) {
  return (
    <div className="flex min-h-[22.5rem] flex-col justify-between gap-2.5 rounded-2xl border border-white/20 bg-(--arena-well)/95 p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2 text-xs sm:text-[0.8125rem]">
        <span className="font-extrabold text-(--arena-gold)">{CLASS_TRIANGLE_SUMMARY}</span>
        <div className="flex flex-wrap items-center gap-2">
          {!battle.finished && !isReplay && (
            <span className="hidden text-xs font-bold text-(--arena-muted) md:inline">
              ⌨️ 1~3 스킬 · ←/→ 조준 · Space 진행
            </span>
          )}
          {!battle.finished && (
            <span className="rounded-sm bg-white/10 px-2 py-0.5 text-xs font-black text-(--arena-ink) tabular-nums">
              {isReplay
                ? "🎬 리플레이 재생 중"
                : isPlayerCommandReady
                  ? "⚡ 아군 명령 대기"
                  : turnPhase === "presenting"
                    ? paused
                      ? "⏸ 연출 일시정지"
                      : "🎬 액션 연출 중"
                    : turnPhase === "windup"
                      ? "⚠️ 다음 행동 예고"
                      : "🤖 AUTO 진행 중"}
            </span>
          )}
        </div>
      </div>

      {isPlayerCommandReady && !battle.finished && nextScheduledActor ? (
        <div className="flex flex-1 flex-col justify-between gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-sm bg-accent px-2 py-0.5 text-xs font-black text-accent-foreground">
                ⚡ 내 차례 지휘
              </span>
              <strong className="text-sm font-black text-white sm:text-base">{nextScheduledActor.name}</strong>
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-xs font-black",
                  classPillToneClass(nextScheduledActor.primaryClass),
                )}
              >
                <span aria-hidden>{CLASS_META[nextScheduledActor.primaryClass].emoji}</span>
                <span>{CLASS_META[nextScheduledActor.primaryClass].label}</span>
              </span>
              <span className="text-xs font-bold text-(--arena-muted) tabular-nums">
                EP {nextScheduledActor.ep}/{MAX_FIGHTER_EP}
              </span>
            </div>

            <div className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-(--arena-well)/75 px-2.5 py-1">
              <Zap className="size-3.5 text-(--arena-gold)" aria-hidden />
              <span className="text-xs font-black text-(--arena-ink) tabular-nums">
                팀 전술 SP {battle.attackerSp}/{MAX_TEAM_SP}
              </span>
              <div className="ml-1 flex gap-1" aria-hidden>
                {Array.from({ length: MAX_TEAM_SP }, (_, idx) => (
                  <span
                    key={idx}
                    className={cn(
                      "size-2.5 rotate-45 rounded-[2px] border",
                      idx < battle.attackerSp
                        ? "border-(--arena-gold) bg-(--arena-gold)"
                        : "border-white/25 bg-transparent",
                    )}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-3">
            {actorMoves.map((mv) => {
              const active = effectiveMove === mv.type;
              const isUltReady = mv.type === "ultimate" && mv.usable;
              return (
                <button
                  key={mv.type}
                  type="button"
                  disabled={!mv.usable}
                  aria-pressed={active}
                  onClick={() => {
                    cue("tap");
                    onSelectMove(mv.type);
                  }}
                  className={cn(
                    "flex flex-col justify-between gap-1.5 rounded-xl border-2 p-2.5 text-left transition-all disabled:cursor-not-allowed disabled:opacity-45 sm:p-3",
                    active
                      ? "border-(--arena-gold) bg-white/14 shadow-[0_0_16px_color-mix(in_srgb,var(--arena-gold)_32%,transparent)]"
                      : "border-white/15 bg-white/5 hover:bg-white/10",
                    isUltReady && !active && styles.ultReadyGlow,
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span className="text-xs font-extrabold text-(--arena-gold)">{mv.tag}</span>
                    <span
                      className={cn(
                        "rounded-sm px-1.5 py-0.5 text-xs leading-none font-black tabular-nums",
                        mv.type === "basic"
                          ? "bg-success text-success-foreground"
                          : mv.type === "ultimate" && mv.usable
                            ? "bg-(--arena-gold) text-(--arena-gold-ink)"
                            : "bg-info text-info-foreground",
                      )}
                    >
                      {mv.reason ?? mv.costLabel}
                    </span>
                  </div>
                  <strong className="truncate text-sm font-black text-white sm:text-base">{mv.name}</strong>
                  <p className="text-[0.8125rem] leading-relaxed text-(--arena-muted) sm:text-sm">{mv.description}</p>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/15 bg-(--arena-well)/75 p-2.5 sm:p-3">
            {aimedFighter ? (
              <div className="min-w-0 flex-1 space-y-1 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Crosshair className="size-3.5 shrink-0 text-(--arena-gold)" aria-hidden />
                  <strong className="font-black text-white">조준 대상: {aimedFighter.name}</strong>
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-xs font-black",
                      classPillToneClass(aimedFighter.primaryClass),
                    )}
                  >
                    <span aria-hidden>{CLASS_META[aimedFighter.primaryClass].emoji}</span>
                    <span>{CLASS_META[aimedFighter.primaryClass].label}</span>
                  </span>
                  {aimedFighter.side !== nextScheduledActor.side &&
                    hasClassAdvantage(nextScheduledActor.primaryClass, aimedFighter.primaryClass) && (
                      <span className="rounded-sm bg-(--arena-gold) px-1.5 py-0.5 text-xs font-black text-(--arena-gold-ink)">
                        ⚡ 상성 약점 우위 (+25%)
                      </span>
                    )}
                  {aimedFighter.side !== nextScheduledActor.side && aimedFighter.ep >= 75 && (
                    <span className="rounded-sm bg-danger px-1.5 py-0.5 text-xs font-black text-white tabular-nums">
                      ⚠️ 적 필살기 임박 ({aimedFighter.ep}/100 EP)
                    </span>
                  )}
                </div>
                <p className="text-[0.8125rem] leading-relaxed text-(--arena-muted) tabular-nums sm:text-sm">
                  체력 <strong className="text-white">{aimedFighter.hp}</strong>/{aimedFighter.maxHp}
                  {aimedFighter.shield > 0 && ` · 보호막 ${aimedFighter.shield}`}
                  {aimedFighter.barriers > 0 && ` · 배리어 ${aimedFighter.barriers}회`}
                  {aimedFighter.tauntTurns > 0 && " · [도발 중]"}
                  {aimedFighter.counterStanceTurns > 0 && " · [확정 반격태세]"}
                  {aimedFighter.vulnerableTurns > 0 && " · [취약 +25%]"}
                  {aimedFighter.silencedTurns > 0 && " · [봉인됨]"} · 필살기:{" "}
                  <span className="text-(--arena-ink)">{aimedFighter.skillName}</span>
                </p>
              </div>
            ) : (
              <span className="text-xs text-(--arena-muted)">대상을 선택해 주세요.</span>
            )}

            <Button type="button" variant="cta" className="min-h-11 shrink-0 px-5 font-black" onClick={onCommit}>
              <Sparkles className="size-4" aria-hidden />
              {activeMoveInfo?.name} 발동! → {aimedFighter?.name ?? "대상"}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col justify-between gap-3">
          {teamMetrics && (
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div className="space-y-1.5 rounded-xl border border-info/40 bg-(--arena-well)/75 p-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <strong className="font-black text-(--arena-gold)">내 진영 · {battle.attackerLabel}</strong>
                  <span className="font-extrabold text-(--arena-ink) tabular-nums">
                    생존 {teamMetrics.allyAlive}/{teamMetrics.allyTotal}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-(--arena-muted) tabular-nums">
                  <span>전술 SP {battle.attackerSp}/{MAX_TEAM_SP}</span>
                  <div className="flex gap-1" aria-hidden>
                    {Array.from({ length: MAX_TEAM_SP }, (_, idx) => (
                      <span
                        key={idx}
                        className={cn(
                          "size-2.5 rotate-45 rounded-[2px] border",
                          idx < battle.attackerSp ? "border-accent bg-accent" : "border-white/25 bg-transparent",
                        )}
                      />
                    ))}
                  </div>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full bg-success transition-all" style={{ width: `${teamMetrics.allyHpPct}%` }} />
                </div>
              </div>

              <div className="space-y-1.5 rounded-xl border border-danger-line/45 bg-(--arena-well)/75 p-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <strong className="font-black text-hot">상대 진영 · {battle.defenderLabel}</strong>
                  <span className="font-extrabold text-(--arena-ink) tabular-nums">
                    생존 {teamMetrics.enemyAlive}/{teamMetrics.enemyTotal}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-(--arena-muted) tabular-nums">
                  <span>전술 SP {battle.defenderSp}/{MAX_TEAM_SP}</span>
                  <div className="flex gap-1" aria-hidden>
                    {Array.from({ length: MAX_TEAM_SP }, (_, idx) => (
                      <span
                        key={idx}
                        className={cn(
                          "size-2.5 rotate-45 rounded-[2px] border",
                          idx < battle.defenderSp ? "border-danger bg-danger" : "border-white/25 bg-transparent",
                        )}
                      />
                    ))}
                  </div>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full bg-hot transition-all" style={{ width: `${teamMetrics.enemyHpPct}%` }} />
                </div>
              </div>
            </div>
          )}

          {battle.finished ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-(--arena-gold)/60 bg-white/6 p-3">
              <div className="min-w-0 space-y-0.5">
                <h3 className="text-base font-black text-(--arena-gold) sm:text-lg tabular-nums">
                  {battle.attackerWon ? "🏆 승리!" : "🛡️ 상대 방어 성공 (아쉬운 패배)"}
                  {ratingDelta !== null && (
                    <span className="ml-2 text-sm">
                      ({ratingDelta >= 0 ? `+${ratingDelta}` : ratingDelta} RP)
                    </span>
                  )}
                  {savingResult && <span className="ml-2 text-xs font-bold text-(--arena-muted)">기록 저장 중…</span>}
                </h3>
                <p className="text-xs text-(--arena-muted) tabular-nums">
                  MVP: <strong className="text-white">{battle.mvpName}</strong>
                  {mvpFighter ? ` (${mvpFighter.totalDamageDealt.toLocaleString()} 피해)` : ""} · 총 {battle.round}라운드 결전
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="cta" size="sm" className="min-h-10 font-black" onClick={onOpenResultModal}>
                  <Trophy className="size-3.5" aria-hidden />
                  결과 카드 다시 보기
                </Button>
                {!isRanked && !isReplay && onRematch && (
                  <Button type="button" variant="default" size="sm" className="min-h-10 font-bold" onClick={onRematch}>
                    <RotateCcw className="size-3.5" aria-hidden />
                    재대결
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-10 border-white/30 bg-transparent text-(--arena-ink) hover:bg-white/10"
                  onClick={onCopyResult}
                >
                  <ClipboardCopy className="size-3.5" aria-hidden />
                  전투 결과 복사
                </Button>
                <Button type="button" variant="secondary" size="sm" className="min-h-10 font-bold" onClick={onFoldStage}>
                  무대 접기
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/15 bg-white/5 p-3">
              {nextAllyPreview ? (
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div className="relative size-11 shrink-0 overflow-hidden rounded-lg border border-white/25 bg-(--arena-well)">
                    {nextAllyPreview.imagePath && artUrls[nextAllyPreview.imagePath] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={artUrls[nextAllyPreview.imagePath]}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="size-full object-cover object-[50%_15%]"
                      />
                    ) : (
                      <div className="grid size-full place-items-center text-xl">
                        <span aria-hidden>{nextAllyPreview.emblem}</span>
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-extrabold text-(--arena-muted)">다음 출전 아군</span>
                      <strong className="truncate text-sm font-black text-white sm:text-base">{nextAllyPreview.name}</strong>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-xs font-black",
                          classPillToneClass(nextAllyPreview.primaryClass),
                        )}
                      >
                        <span aria-hidden>{CLASS_META[nextAllyPreview.primaryClass].emoji}</span>
                        <span>{CLASS_META[nextAllyPreview.primaryClass].label}</span>
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-(--arena-muted) tabular-nums">
                      <span className={cn(nextAllyPreview.ep >= MAX_FIGHTER_EP && "font-black text-(--arena-gold)")}>
                        {nextAllyPreview.ep >= MAX_FIGHTER_EP
                          ? `🌟 필살기 MAX (${nextAllyPreview.ep}/${MAX_FIGHTER_EP})`
                          : `EP ${nextAllyPreview.ep}/${MAX_FIGHTER_EP}`}
                      </span>
                      <span className="truncate">필살기 「{nextAllyPreview.skillName}」</span>
                    </div>
                  </div>
                </div>
              ) : (
                <span className="text-xs font-bold text-(--arena-muted)">전투 진행 상황을 관찰하는 중…</span>
              )}

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {!isReplay && autoMode && (
                  <button
                    type="button"
                    onClick={onToggleAuto}
                    className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-(--arena-gold)/60 bg-(--arena-gold)/15 px-3 text-xs font-black text-(--arena-gold) hover:bg-(--arena-gold)/25"
                  >
                    수동 지휘로 전환
                  </button>
                )}
                {turnPhase === "presenting" && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAdvancePresentation();
                    }}
                    className="inline-flex min-h-10 items-center gap-0.5 rounded-lg border border-white/25 bg-white/10 px-3 text-xs font-black text-white hover:bg-white/15"
                  >
                    다음 차례
                    <ChevronRight className="size-3.5" aria-hidden />
                  </button>
                )}
              </div>
            </div>
          )}

          <p className="text-[0.8125rem] font-bold text-(--arena-muted) sm:text-sm">
            {battle.finished
              ? "아래 전체 전투 기록을 펼쳐 턴별 피해와 상태효과 로그를 다시 살펴볼 수 있어요."
              : isReplay
                ? "저장된 공식 대결의 실제 턴 진행을 그대로 재생 중입니다. 전투원 카드를 누르면 상세 스탯을 볼 수 있어요."
                : paused
                  ? "일시정지 상태예요. 중계 해설을 확인한 뒤 상단의 [연출 재개] 또는 [다음 차례]를 눌러 주세요."
                  : autoMode
                    ? "AUTO 전술 지휘 중이에요. 언제든 [수동 지휘로 전환]을 눌러 직접 스킬과 대상을 고를 수 있어요."
                    : "연출이 끝나고 내 차례가 오면 하단 전술 커맨드 카드 3종이 자동으로 열립니다."}
          </p>
        </div>
      )}
    </div>
  );
}
