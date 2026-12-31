"use client";

import { Bot, ChevronRight, Gauge, Pause, Play, SkipForward, Trophy } from "lucide-react";
import { ScrollStrip } from "@/components/ui/scroll-strip";
import {
  CLASS_META,
  CLASS_TRIANGLE_SUMMARY,
  type BattleFighter,
  type CutInBanner,
  type DeckSeries,
  MAX_FIGHTER_EP,
  MAX_TEAM_SP,
  getClassGroup,
  hasClassAdvantage,
} from "@/lib/card-battle";
import { copyText, cue } from "@/lib/play";
import { cn } from "@/lib/utils";
import { BattleCommandConsole } from "./battle-command-console";
import { BattleFighterTile } from "./battle-fighter-tile";
import { BattlePhaseSplash, BattleResultDialog, UltimateCutInLayer, classPillToneClass } from "./battle-overlays";
import { NEXT_PACING, PACING_CONFIG, type useBattleController } from "./use-battle-controller";

const CLASS_ADVANTAGE_TARGET_LABEL = {
  strike: "술사·전술가",
  arcane: "수호자·지원가",
  guard: "검호·무투가",
} as const;

export type BattleControllerView = Omit<ReturnType<typeof useBattleController>, "stageRef">;

export function BattleStage({
  ctrl,
  stageRef,
  seriesMap,
  artUrls,
  onInspectFighter,
}: {
  ctrl: BattleControllerView;
  stageRef: React.RefObject<HTMLDivElement | null>;
  seriesMap: ReadonlyMap<string, DeckSeries>;
  artUrls: Record<string, string>;
  onInspectFighter: (f: BattleFighter) => void;
}) {
  const { battle, matchMeta } = ctrl;
  if (!battle || !matchMeta) return null;

  const showImpactsNow = ctrl.turnPhase === "presenting" || battle.finished;
  const activeCutIn: CutInBanner | null =
    battle.lastEvent?.cutIn && ctrl.cutInVisibleId === battle.lastEvent.id ? battle.lastEvent.cutIn : null;
  const isPresentingAction = !battle.finished && ctrl.turnPhase === "presenting" && battle.lastEvent?.moveType !== "opening";

  const renderTile = (f: BattleFighter, isEnemyRow: boolean) => {
    const canTarget =
      ctrl.isPlayerCommandReady &&
      (isEnemyRow
        ? ctrl.validTargetUids.includes(f.uid)
        : ctrl.activeMoveInfo?.targetSide !== "enemy" && ctrl.validTargetUids.includes(f.uid));
    const isPrimaryAim =
      ctrl.isPlayerCommandReady &&
      (isEnemyRow
        ? ctrl.effectiveTargetUid === f.uid
        : ctrl.activeMoveInfo?.targetSide !== "enemy" && ctrl.effectiveTargetUid === f.uid);
    const isSplashAim =
      ctrl.isPlayerCommandReady &&
      (isEnemyRow
        ? ctrl.previewSplashUids.has(f.uid) && !isPrimaryAim
        : ctrl.activeMoveInfo?.targetSide !== "enemy" && ctrl.previewSplashUids.has(f.uid) && !isPrimaryAim);
    const showWeak =
      isEnemyRow &&
      canTarget &&
      ctrl.nextScheduledActor &&
      hasClassAdvantage(ctrl.nextScheduledActor.primaryClass, f.primaryClass);

    const impact = showImpactsNow ? battle.lastEvent?.impacts.find((im) => im.uid === f.uid) : undefined;
    const isMyTurnReady = ctrl.isPlayerCommandReady && ctrl.nextScheduledActor?.uid === f.uid;
    const isAttackingNow = isPresentingAction && battle.lastEvent?.actorUid === f.uid;
    const isWindup = ctrl.turnPhase === "windup" && ctrl.nextScheduledActor?.uid === f.uid;
    const isBystander = isPresentingAction && f.alive && !isAttackingNow && !impact;

    return (
      <BattleFighterTile
        key={f.uid}
        fighter={f}
        artUrl={f.imagePath ? artUrls[f.imagePath] : undefined}
        accentHue={f.auraHue ?? seriesMap.get(f.seriesId)?.accentHue ?? 250}
        isMyTurnReady={isMyTurnReady}
        isAttackingNow={isAttackingNow}
        isWindup={isWindup}
        isBystander={isBystander}
        eventId={battle.lastEvent?.id ?? 0}
        impact={impact}
        isMvp={battle.finished && battle.mvpUid === f.uid}
        canTarget={canTarget}
        isPrimaryAim={isPrimaryAim}
        isSplashAim={isSplashAim}
        showWeaknessHint={Boolean(showWeak)}
        onSelectTarget={() => {
          if (ctrl.effectiveTargetUid === f.uid) {
            ctrl.handlePlayerCommit(f.uid);
          } else {
            cue("tap");
            ctrl.setSelectedTargetUid(f.uid);
          }
        }}
        onInspect={() => onInspectFighter(f)}
      />
    );
  };

  return (
    <>
      <section
        ref={stageRef}
        onClick={() => {
          if (ctrl.splash) ctrl.clearSplash();
        }}
        aria-label="5대5 턴제 커맨드 배틀 무대"
        className="relative scroll-mt-3 space-y-3 overflow-hidden rounded-2xl border-2 border-(--arena-line) p-3.5 text-(--arena-ink) shadow-xl sm:p-5"
        style={{
          background:
            "radial-gradient(ellipse at 50% 48%, color-mix(in srgb, var(--arena-glow) 30%, transparent), transparent 70%), linear-gradient(170deg, var(--arena-top), var(--arena) 82%)",
        }}
      >
        <BattlePhaseSplash splash={ctrl.splash} />
        <UltimateCutInLayer
          cutIn={activeCutIn}
          eventId={battle.lastEvent?.id ?? 0}
          artUrl={activeCutIn?.imagePath ? artUrls[activeCutIn.imagePath] : undefined}
          onDismiss={() => ctrl.setCutInVisibleId(null)}
        />

        {/* Top Control Bar */}
        <div className="flex min-h-10 flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-sm bg-(--arena-gold) px-2.5 py-0.5 text-xs font-black text-(--arena-gold-ink) tabular-nums">
              {ctrl.isReplay ? "🎬 리플레이" : matchMeta.isRanked ? "공식 랭크전" : "친선 모의전"} · {battle.round}/{battle.maxRounds}라운드
            </span>
            <strong className="text-sm font-black sm:text-base">
              {battle.attackerLabel} vs {battle.defenderLabel}
            </strong>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {!battle.finished ? (
              <>
                <button
                  type="button"
                  onClick={() => ctrl.setPaused((p) => !p)}
                  disabled={ctrl.turnPhase === "ready"}
                  className={cn(
                    "inline-flex min-h-10 items-center gap-1 rounded-lg border px-2.5 text-xs font-bold transition-colors disabled:opacity-40",
                    ctrl.paused
                      ? "border-warn bg-warn text-warn-foreground"
                      : "border-white/25 bg-(--arena-well)/80 text-(--arena-ink)",
                  )}
                >
                  {ctrl.paused ? <Play className="size-3.5" aria-hidden /> : <Pause className="size-3.5" aria-hidden />}
                  {ctrl.paused ? "연출 재개" : "일시정지"}
                </button>
                <button
                  type="button"
                  onClick={() => ctrl.setPacing((cur) => NEXT_PACING[cur])}
                  className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-white/25 bg-(--arena-well)/80 px-2.5 text-xs font-black text-(--arena-gold) tabular-nums"
                >
                  <Gauge className="size-3.5" aria-hidden />
                  {PACING_CONFIG[ctrl.pacing].label}
                </button>
                {!ctrl.isReplay && (
                  <button
                    type="button"
                    aria-pressed={ctrl.autoMode}
                    onClick={ctrl.handleToggleAuto}
                    className={cn(
                      "inline-flex min-h-10 items-center gap-1 rounded-lg border px-2.5 text-xs font-black transition-colors",
                      ctrl.autoMode
                        ? "border-(--arena-gold) bg-(--arena-gold) text-(--arena-gold-ink)"
                        : "border-white/25 bg-(--arena-well)/80 text-(--arena-ink)",
                    )}
                  >
                    <Bot className="size-3.5" aria-hidden />
                    {ctrl.autoMode ? "AUTO 켜짐" : "수동 지휘"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={ctrl.handleInstantFinish}
                  className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-white/25 bg-(--arena-well)/80 px-2.5 text-xs font-bold text-(--arena-ink)"
                >
                  <SkipForward className="size-3.5" aria-hidden />
                  즉시 결판
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => ctrl.setResultModalOpen(true)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-(--arena-gold) bg-(--arena-gold) px-3 text-xs font-black text-(--arena-gold-ink)"
              >
                <Trophy className="size-3.5" aria-hidden />
                결과 카드 다시 보기
              </button>
            )}
          </div>
        </div>

        {/* Turn Order Strip */}
        <ScrollStrip
          tone="arena"
          ariaLabel="다음 행동 순서"
          className="min-h-11 rounded-xl border border-white/12 bg-(--arena-well)/75 px-2.5 py-1.5"
          scrollerClassName="items-center gap-1.5"
        >
          {!battle.finished && ctrl.upcomingOrder.length > 0 ? (
            <>
              <span className="shrink-0 text-xs font-extrabold tracking-wide text-(--arena-muted)">
                다음 행동 순서
              </span>
              {ctrl.upcomingOrder.map((f, i) => {
                const isFirst = i === 0;
                const mine = f.side === "attacker";
                return (
                  <span
                    key={`${f.uid}-${i}`}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-extrabold",
                      isFirst
                        ? mine
                          ? "border-accent bg-accent text-accent-foreground"
                          : "border-danger bg-danger text-danger-foreground"
                        : mine
                          ? "border-info/55 bg-info/20 text-(--arena-ink)"
                          : "border-danger-line/60 bg-danger/20 text-(--arena-ink)",
                    )}
                  >
                    <span className="text-xs font-black">{mine ? "아군" : "상대"}</span>
                    <span>{f.name}</span>
                    {f.ep >= MAX_FIGHTER_EP && <span aria-hidden>🌟</span>}
                  </span>
                );
              })}
            </>
          ) : (
            <div className="flex w-full items-center justify-between gap-2 text-sm font-black text-(--arena-gold) tabular-nums">
              <span className="truncate">
                🏁 결전 종료 · MVP: {battle.mvpName ?? "-"}
                {ctrl.mvpFighter ? ` (${ctrl.mvpFighter.totalDamageDealt.toLocaleString()} 피해)` : ""}
              </span>
              <span className="shrink-0 text-xs font-bold text-(--arena-muted)">총 {battle.round}라운드</span>
            </div>
          )}
        </ScrollStrip>

        {/* Enemy Row */}
        <div className="space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-bold text-(--arena-muted) sm:text-[0.8125rem]">
            <span>
              🛡️ 상대 방어 진형 · {battle.defenderLabel}{" "}
              <span className="ml-1 text-(--arena-gold) tabular-nums">
                (전술 SP {battle.defenderSp}/{MAX_TEAM_SP})
              </span>
            </span>
            <span className={cn("text-(--arena-gold)", !(ctrl.isPlayerCommandReady && ctrl.activeMoveInfo?.targetSide === "enemy") && "invisible")}>
              🎯 적 클릭으로 조준 변경 · 재클릭 또는 [발동]으로 공격!
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1.5 px-1 pt-4 pb-1 sm:gap-2.5">
            {battle.fighters.filter((f) => f.side === "defender").map((f) => renderTile(f, true))}
          </div>
        </div>

        {/* 2-Tier Live Narrator Dock — SINGLE live region */}
        <div className="flex h-[12.25rem] flex-col justify-between overflow-hidden rounded-2xl border border-(--arena-gold)/40 bg-(--arena-well)/95 p-3.5 shadow-inner sm:h-[12.75rem]">
          <div className="flex min-h-10 shrink-0 items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              {ctrl.turnPhase === "windup" && ctrl.nextScheduledActor ? (
                <span
                  className={cn(
                    "shrink-0 rounded-sm px-2 py-0.5 text-xs font-black",
                    ctrl.nextScheduledActor.side === "defender"
                      ? "bg-danger text-danger-foreground"
                      : "bg-info text-info-foreground",
                  )}
                >
                  {ctrl.isReplay ? "🎬 리플레이 예고" : ctrl.nextScheduledActor.side === "defender" ? "⚠️ 상대 행동 예고" : "🤖 AUTO 행동 예고"}
                </span>
              ) : (
                <span className="shrink-0 rounded-sm bg-white/12 px-2 py-0.5 text-xs font-extrabold text-(--arena-gold)">
                  🎙️ 실황 중계
                </span>
              )}

              {ctrl.turnPhase === "windup" && ctrl.nextScheduledActor ? (
                <span
                  className={cn(
                    "truncate rounded-sm px-1.5 py-0.5 text-xs font-black",
                    classPillToneClass(ctrl.nextScheduledActor.primaryClass),
                  )}
                >
                  {CLASS_META[ctrl.nextScheduledActor.primaryClass].emoji} {ctrl.nextScheduledActor.name} ·{" "}
                  {CLASS_META[ctrl.nextScheduledActor.primaryClass].label}
                </span>
              ) : (
                battle.lastEvent?.moveLabel && (
                  <span
                    className={cn(
                      "truncate rounded-sm px-2 py-0.5 text-xs font-black",
                      battle.lastEvent.actorSide === "defender" ? "bg-danger/35 text-white" : "bg-info/35 text-white",
                    )}
                  >
                    {battle.lastEvent.actorSide === "defender"
                      ? `상대 · ${battle.lastEvent.actorName}`
                      : battle.lastEvent.actorName
                        ? `아군 · ${battle.lastEvent.actorName}`
                        : "전황 브리핑"}{" "}
                    · {battle.lastEvent.moveLabel}
                  </span>
                )
              )}
            </div>

            {ctrl.turnPhase === "presenting" && !battle.finished && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  ctrl.advanceAfterPresentation(battle, ctrl.autoMode);
                }}
                className="inline-flex min-h-10 shrink-0 items-center gap-0.5 rounded-lg border border-(--arena-gold)/60 bg-(--arena-gold)/15 px-2.5 text-xs font-black text-(--arena-gold) hover:bg-(--arena-gold)/25"
              >
                다음 차례 바로 진행
                <ChevronRight className="size-3.5" aria-hidden />
              </button>
            )}
          </div>

          <p
            role="status"
            aria-live="polite"
            className="line-clamp-2 min-h-[2.875rem] text-base leading-snug font-black text-white sm:text-lg"
          >
            {ctrl.turnPhase === "windup" && ctrl.nextScheduledActor
              ? ctrl.nextScheduledActor.ep >= MAX_FIGHTER_EP
                ? `${ctrl.nextScheduledActor.side === "defender" ? "상대" : "아군"} [${ctrl.nextScheduledActor.name}] 고유 필살기 「${ctrl.nextScheduledActor.skillName}」 발동 준비!!`
                : `${ctrl.nextScheduledActor.side === "defender" ? "상대" : "아군"} [${ctrl.nextScheduledActor.name}]이(가) ${CLASS_META[ctrl.nextScheduledActor.primaryClass].emoji} 공격 태세를 갖춥니다…`
              : (battle.lastEvent?.log ?? "")}
          </p>

          <div className="h-[4.25rem] shrink-0 overflow-y-auto overscroll-contain border-t border-white/10 pt-1.5 text-[0.8125rem] leading-relaxed text-(--arena-muted) sm:text-sm">
            {ctrl.turnPhase === "windup" && ctrl.nextScheduledActor ? (
              <div className="space-y-0.5 tabular-nums">
                <p>
                  <strong className="text-(--arena-gold)">전술 예고:</strong> HP {ctrl.nextScheduledActor.hp}/
                  {ctrl.nextScheduledActor.maxHp} · EP {ctrl.nextScheduledActor.ep}/{MAX_FIGHTER_EP} ·{" "}
                  <span className="text-(--arena-ink)">
                    상성 우위: {CLASS_ADVANTAGE_TARGET_LABEL[getClassGroup(ctrl.nextScheduledActor.primaryClass)]}
                  </span>
                </p>
                <p className="truncate">
                  필살기 <strong className="text-white">「{ctrl.nextScheduledActor.skillName}」</strong> —{" "}
                  {ctrl.nextScheduledActor.skillDesc}
                </p>
              </div>
            ) : battle.lastEvent && battle.lastEvent.notes.length > 0 ? (
              <ul className="space-y-0.5">
                {battle.lastEvent.notes.map((note, idx) => (
                  <li key={idx} className="flex items-start gap-1.5">
                    <span className="shrink-0 text-(--arena-gold)" aria-hidden>
                      💡
                    </span>
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-(--arena-muted)">💡 {battle.finished ? battle.summary : CLASS_TRIANGLE_SUMMARY}</p>
            )}
          </div>
        </div>

        {/* Allied Row */}
        <div className="space-y-1">
          <div className="grid grid-cols-5 gap-1.5 px-1 pt-4 pb-1 sm:gap-2.5">
            {battle.fighters.filter((f) => f.side === "attacker").map((f) => renderTile(f, false))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-bold text-(--arena-muted) sm:text-[0.8125rem]">
            <span>⚔️ 내 공격 진형 · {battle.attackerLabel}</span>
            <span>카드 클릭 시 상세 스탯 확인 · 선봉 1번(좌) → 후열 5번(우)</span>
          </div>
        </div>

        <BattleCommandConsole
          battle={battle}
          isReplay={ctrl.isReplay}
          isRanked={matchMeta.isRanked}
          isPlayerCommandReady={ctrl.isPlayerCommandReady}
          turnPhase={ctrl.turnPhase}
          paused={ctrl.paused}
          autoMode={ctrl.autoMode}
          nextScheduledActor={ctrl.nextScheduledActor}
          actorMoves={ctrl.actorMoves}
          effectiveMove={ctrl.effectiveMove}
          activeMoveInfo={ctrl.activeMoveInfo}
          aimedFighter={ctrl.aimedFighter}
          teamMetrics={ctrl.teamMetrics}
          mvpFighter={ctrl.mvpFighter}
          nextAllyPreview={ctrl.nextAllyPreview}
          ratingDelta={ctrl.ratingDelta}
          savingResult={ctrl.savingResult}
          artUrls={artUrls}
          onSelectMove={ctrl.setSelectedMove}
          onCommit={() => ctrl.handlePlayerCommit()}
          onToggleAuto={ctrl.handleToggleAuto}
          onAdvancePresentation={() => ctrl.advanceAfterPresentation(battle, ctrl.autoMode)}
          onOpenResultModal={() => ctrl.setResultModalOpen(true)}
          onRematch={
            !matchMeta.isRanked && !ctrl.isReplay
              ? () =>
                  ctrl.startNewBattle(
                    {
                      defenderId: matchMeta.defenderId,
                      defenderName: matchMeta.defenderName,
                      defenderEntries: matchMeta.defenderEntries,
                      defenderAccessories: matchMeta.defenderAccessories,
                      isRanked: false,
                      recordsProgress: matchMeta.recordsProgress,
                    },
                    matchMeta.attackerEntries,
                    matchMeta.attackerAccessories,
                  )
              : undefined
          }
          onCopyResult={() => copyText(`🃏 올스타 덱 아레나 · ${battle.summary}`)}
          onFoldStage={ctrl.handleFoldStage}
        />

        <details className="rounded-xl border border-white/10 bg-(--arena-well)/60 px-3 py-2 text-sm">
          <summary className="cursor-pointer font-bold text-(--arena-muted)">
            📜 전체 전투 기록 보기 ({battle.logs.length}줄)
          </summary>
          <ol className="mt-2 max-h-48 space-y-1 overflow-y-auto pr-1 text-[0.8125rem] leading-relaxed text-(--arena-muted) tabular-nums">
            {battle.logs.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ol>
        </details>
      </section>

      <BattleResultDialog
        open={ctrl.resultModalOpen && battle.finished}
        battle={battle}
        isRanked={matchMeta.isRanked}
        ratingDelta={ctrl.ratingDelta}
        savingResult={ctrl.savingResult}
        mvpArtUrl={ctrl.mvpFighter?.imagePath ? artUrls[ctrl.mvpFighter.imagePath] : undefined}
        onCloseKeepStage={() => ctrl.setResultModalOpen(false)}
        onRematch={
          !matchMeta.isRanked && !ctrl.isReplay
            ? () =>
                ctrl.startNewBattle(
                  {
                    defenderId: matchMeta.defenderId,
                    defenderName: matchMeta.defenderName,
                    defenderEntries: matchMeta.defenderEntries,
                    defenderAccessories: matchMeta.defenderAccessories,
                    isRanked: false,
                    recordsProgress: matchMeta.recordsProgress,
                  },
                  matchMeta.attackerEntries,
                  matchMeta.attackerAccessories,
                )
            : undefined
        }
        onCopyResult={() => copyText(`🃏 올스타 덱 아레나 · ${battle.summary}`)}
        onCloseAndFold={ctrl.handleFoldStage}
      />
    </>
  );
}
