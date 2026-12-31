"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { celebrate, flashScreen, shockwave } from "@/lib/celebrate";
import {
  type BattleFighter,
  type BattleReplayPayload,
  DECK_SIZE,
  type DeckAccessory,
  type DeckCard,
  type DeckSeries,
  type DeckSlotEntry,
  type EquippedAccessoryEntry,
  type InteractiveBattleState,
  type MoveType,
  autoFinishBattle,
  buildInitialBattleFromReplay,
  createInteractiveBattle,
  executeBattleAction,
  fastForwardReplay,
  getFighterMoves,
  getUpcomingTurnPreview,
  getValidTargetUids,
  hasClassAdvantage,
  pickAiBattleAction,
} from "@/lib/card-battle";
import { recordAsyncBattleResult } from "@/lib/deck-arena";
import { cue } from "@/lib/play";
import { prefersReducedMotion, randomInt } from "@/lib/random";
import type { PhaseSplashPayload } from "./battle-overlays";

export interface ActiveMatchMeta {
  defenderId: string | null;
  defenderName: string;
  attackerEntries: DeckSlotEntry[];
  defenderEntries: DeckSlotEntry[];
  attackerAccessories: EquippedAccessoryEntry[];
  defenderAccessories: EquippedAccessoryEntry[];
  isRanked: boolean;
  recordsProgress: boolean;
  isReplay?: boolean;
  replayPayload?: BattleReplayPayload;
}

export type TurnPhase = "presenting" | "windup" | "ready";
export type PacingPreset = "relaxed" | "normal" | "fast";

export const PACING_CONFIG: Record<
  PacingPreset,
  { label: string; normalMs: number; ultMs: number; windupMs: number }
> = {
  relaxed: { label: "여유 0.7x", normalMs: 3200, ultMs: 4500, windupMs: 1050 },
  normal: { label: "보통 1x", normalMs: 2250, ultMs: 3400, windupMs: 750 },
  fast: { label: "빠름 1.8x", normalMs: 1200, ultMs: 1950, windupMs: 380 },
};

export const NEXT_PACING: Record<PacingPreset, PacingPreset> = {
  relaxed: "normal",
  normal: "fast",
  fast: "relaxed",
};

export function useBattleController({
  myDisplayName,
  cardMap,
  seriesMap,
  accessoriesMap,
  hasSavedDeck,
  rankedLeft,
  onGoDeckBuilder,
}: {
  myDisplayName: string;
  cardMap: ReadonlyMap<string, DeckCard>;
  seriesMap: ReadonlyMap<string, DeckSeries>;
  accessoriesMap: ReadonlyMap<string, DeckAccessory>;
  hasSavedDeck: boolean;
  rankedLeft: number;
  onGoDeckBuilder: () => void;
}) {
  const [matchMeta, setMatchMeta] = useState<ActiveMatchMeta | null>(null);
  const [battle, setBattle] = useState<InteractiveBattleState | null>(null);
  const [turnPhase, setTurnPhase] = useState<TurnPhase>("ready");
  const [paused, setPaused] = useState(false);
  const [pacing, setPacingState] = useState<PacingPreset>(() => {
    if (typeof window === "undefined") return "normal";
    try {
      const saved = window.localStorage.getItem("dfluid-arena-pacing");
      if (saved === "relaxed" || saved === "normal" || saved === "fast") return saved;
    } catch {
      // Ignore storage restrictions.
    }
    return "normal";
  });
  const setPacing: React.Dispatch<React.SetStateAction<PacingPreset>> = (next) => {
    setPacingState((cur) => {
      const resolved = typeof next === "function" ? next(cur) : next;
      try {
        window.localStorage.setItem("dfluid-arena-pacing", resolved);
      } catch {
        // Ignore storage restrictions.
      }
      return resolved;
    });
  };
  const [selectedMove, setSelectedMove] = useState<MoveType>("tactical");
  const [selectedTargetUid, setSelectedTargetUid] = useState<string | null>(null);
  const [autoMode, setAutoMode] = useState(false);
  const [ratingDelta, setRatingDelta] = useState<number | null>(null);
  const [savingResult, setSavingResult] = useState(false);
  const [cutInVisibleId, setCutInVisibleId] = useState<number | null>(null);
  const [splash, setSplash] = useState<PhaseSplashPayload | null>(null);
  const [resultModalOpen, setResultModalOpen] = useState(false);
  const [replayIndex, setReplayIndex] = useState(0);

  const stageRef = useRef<HTMLDivElement>(null);
  const recordedSeedRef = useRef<number | null>(null);
  const splashSeqRef = useRef(0);
  const splashTimerRef = useRef<number | null>(null);
  const resultTimerRef = useRef<number | null>(null);
  const extraTimersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      if (splashTimerRef.current !== null) window.clearTimeout(splashTimerRef.current);
      if (resultTimerRef.current !== null) window.clearTimeout(resultTimerRef.current);
      for (const id of extraTimersRef.current) window.clearTimeout(id);
      extraTimersRef.current = [];
    };
  }, []);

  const clearSplash = () => {
    if (splashTimerRef.current !== null) {
      window.clearTimeout(splashTimerRef.current);
      splashTimerRef.current = null;
    }
    setSplash(null);
  };

  const showSplash = (payload: Omit<PhaseSplashPayload, "id">, durationMs = 1600) => {
    if (splashTimerRef.current !== null) {
      window.clearTimeout(splashTimerRef.current);
      splashTimerRef.current = null;
    }
    const id = ++splashSeqRef.current;
    setSplash({ ...payload, id });
    splashTimerRef.current = window.setTimeout(() => {
      setSplash((cur) => (cur?.id === id ? null : cur));
      splashTimerRef.current = null;
    }, durationMs);
  };

  const resolveStageColor = (cssVar: string): string | undefined => {
    if (!stageRef.current) return undefined;
    const value = getComputedStyle(stageRef.current).getPropertyValue(cssVar).trim();
    return value || undefined;
  };

  const isReplay = Boolean(matchMeta?.isReplay);

  const nextScheduledActor = useMemo(() => {
    if (!battle || !battle.activeActorUid) return null;
    return battle.fighters.find((f) => f.uid === battle.activeActorUid) ?? null;
  }, [battle]);

  const isPlayerCommandReady = Boolean(
    battle &&
      !battle.finished &&
      !isReplay &&
      turnPhase === "ready" &&
      !autoMode &&
      nextScheduledActor?.side === "attacker",
  );

  const actorMoves = useMemo(() => {
    if (!battle || !nextScheduledActor) return [];
    return getFighterMoves(battle, nextScheduledActor);
  }, [battle, nextScheduledActor]);

  const effectiveMove: MoveType = useMemo(() => {
    if (!actorMoves.length) return "basic";
    const found = actorMoves.find((m) => m.type === selectedMove && m.usable);
    if (found) return found.type;
    const ult = actorMoves.find((m) => m.type === "ultimate" && m.usable);
    if (ult) return "ultimate";
    return "basic";
  }, [actorMoves, selectedMove]);

  const activeMoveInfo = useMemo(
    () => actorMoves.find((m) => m.type === effectiveMove) ?? actorMoves[0] ?? null,
    [actorMoves, effectiveMove],
  );

  const validTargetUids = useMemo(() => {
    if (!battle || !nextScheduledActor) return [];
    return getValidTargetUids(battle, nextScheduledActor, effectiveMove);
  }, [battle, nextScheduledActor, effectiveMove]);

  const effectiveTargetUid = useMemo(() => {
    if (validTargetUids.length === 0) return null;
    if (selectedTargetUid && validTargetUids.includes(selectedTargetUid)) return selectedTargetUid;
    if (battle && nextScheduledActor) {
      const candidates = validTargetUids
        .map((u) => battle.fighters.find((f) => f.uid === u))
        .filter((f): f is BattleFighter => Boolean(f));
      if (candidates[0]?.side === nextScheduledActor.side) {
        return [...candidates].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]?.uid ?? validTargetUids[0];
      }
      const weak = candidates.find((c) => hasClassAdvantage(nextScheduledActor.primaryClass, c.primaryClass));
      if (weak) return weak.uid;
    }
    return validTargetUids[0];
  }, [validTargetUids, selectedTargetUid, battle, nextScheduledActor]);

  const aimedFighter = useMemo(
    () => (battle && effectiveTargetUid ? (battle.fighters.find((f) => f.uid === effectiveTargetUid) ?? null) : null),
    [battle, effectiveTargetUid],
  );

  const previewSplashUids = useMemo(() => {
    if (!battle || !activeMoveInfo || !effectiveTargetUid) return new Set<string>();
    if (activeMoveInfo.aoeMode === "all") return new Set(validTargetUids);
    if (activeMoveInfo.aoeMode === "blast3") {
      const center = battle.fighters.find((f) => f.uid === effectiveTargetUid);
      if (!center) return new Set([effectiveTargetUid]);
      return new Set(
        battle.fighters
          .filter((f) => f.side === center.side && f.alive && Math.abs(f.slot - center.slot) <= 1)
          .map((f) => f.uid),
      );
    }
    return new Set([effectiveTargetUid]);
  }, [battle, activeMoveInfo, effectiveTargetUid, validTargetUids]);

  const upcomingOrder = useMemo(() => (battle ? getUpcomingTurnPreview(battle) : []), [battle]);
  const mvpFighter = useMemo(() => (battle?.mvpUid ? (battle.fighters.find((f) => f.uid === battle.mvpUid) ?? null) : null), [battle]);
  const nextAllyPreview = useMemo(() => {
    if (!battle || battle.finished) return null;
    if (nextScheduledActor?.side === "attacker" && nextScheduledActor.alive) return nextScheduledActor;
    return upcomingOrder.find((f) => f.side === "attacker" && f.alive) ?? battle.fighters.find((f) => f.side === "attacker" && f.alive) ?? null;
  }, [battle, nextScheduledActor, upcomingOrder]);

  const teamMetrics = useMemo(() => {
    if (!battle) return null;
    const allies = battle.fighters.filter((f) => f.side === "attacker");
    const enemies = battle.fighters.filter((f) => f.side === "defender");
    const allyAlive = allies.filter((f) => f.alive).length;
    const enemyAlive = enemies.filter((f) => f.alive).length;
    const allyMaxHp = Math.max(1, allies.reduce((sum, f) => sum + f.maxHp, 0));
    const enemyMaxHp = Math.max(1, enemies.reduce((sum, f) => sum + f.maxHp, 0));
    return {
      allyAlive,
      allyTotal: allies.length,
      allyHpPct: Math.round((allies.reduce((sum, f) => sum + f.hp, 0) / allyMaxHp) * 100),
      enemyAlive,
      enemyTotal: enemies.length,
      enemyHpPct: Math.round((enemies.reduce((sum, f) => sum + f.hp, 0) / enemyMaxHp) * 100),
    };
  }, [battle]);

  const buildReplayPayload = (doneState: InteractiveBattleState, meta: ActiveMatchMeta): BattleReplayPayload | null => {
    if (!meta.defenderId || doneState.recordedActions.length === 0) return null;
    return {
      v: 1,
      seed: doneState.seed,
      rounds: doneState.round,
      attackerLabel: doneState.attackerLabel,
      defenderLabel: doneState.defenderLabel,
      attackerSlots: meta.attackerEntries.map((e) => ({ id: e.card.id, stars: e.stars, hasFoil: e.hasFoil })),
      defenderSlots: meta.defenderEntries.map((e) => ({ id: e.card.id, stars: e.stars, hasFoil: e.hasFoil })),
      attackerAccs: meta.attackerAccessories.map((a) => ({ id: a.accessory.id, stars: a.stars })),
      defenderAccs: meta.defenderAccessories.map((a) => ({ id: a.accessory.id, stars: a.stars })),
      actions: doneState.recordedActions.slice(0, 140),
    };
  };

  const persistFinishedBattle = async (doneState: InteractiveBattleState, meta: ActiveMatchMeta) => {
    if (meta.isReplay) return;
    if (recordedSeedRef.current === doneState.seed) return;
    recordedSeedRef.current = doneState.seed;

    if (doneState.attackerWon) {
      cue("win");
      flashScreen("gold");
      extraTimersRef.current.push(window.setTimeout(() => celebrate(stageRef.current, "fireworks"), 80));
    } else {
      cue("tap");
    }

    // Pure practice sparring bots never pollute `deck_battles` or clear arena missions!
    if (!meta.isRanked && (!meta.recordsProgress || !hasSavedDeck)) return;

    setSavingResult(true);
    const replay = buildReplayPayload(doneState, meta);
    const res = await recordAsyncBattleResult({
      defenderId: meta.defenderId,
      defenderName: meta.defenderName,
      isRanked: meta.isRanked,
      seed: doneState.seed,
      attackerWon: Boolean(doneState.attackerWon),
      summary: doneState.summary,
      replay,
    });
    setSavingResult(false);
    if (!res.ok) {
      toast.error(res.msg);
      return;
    }
    if (meta.isRanked) setRatingDelta(res.ratingDelta);
  };

  const triggerStepFeedback = (nextState: InteractiveBattleState, meta: ActiveMatchMeta) => {
    const ev = nextState.lastEvent;
    if (ev?.cutIn) {
      setCutInVisibleId(ev.id);
      cue("win");
      flashScreen("gold");
      if (stageRef.current && !prefersReducedMotion()) {
        shockwave(stageRef.current, resolveStageColor("--arena-gold"), 165);
      }
      const cutDuration = PACING_CONFIG[pacing].ultMs - 450;
      extraTimersRef.current.push(
        window.setTimeout(() => {
          setCutInVisibleId((cur) => (cur === ev.id ? null : cur));
        }, Math.max(1400, cutDuration)),
      );
    } else if (ev?.impacts.some((i) => i.crit || i.ko)) {
      cue("tap");
      if (stageRef.current && !prefersReducedMotion()) {
        shockwave(stageRef.current, resolveStageColor("--hot"), 115);
      }
    } else {
      cue("tap");
    }

    if (nextState.finished) {
      if (resultTimerRef.current !== null) window.clearTimeout(resultTimerRef.current);
      resultTimerRef.current = window.setTimeout(() => {
        setResultModalOpen(true);
        resultTimerRef.current = null;
      }, 900);
      void persistFinishedBattle(nextState, meta);
    }
  };

  const advanceAfterPresentation = (curBattle: InteractiveBattleState, curAuto: boolean) => {
    setCutInVisibleId(null);
    if (curBattle.finished) {
      clearSplash();
      setTurnPhase("ready");
      return;
    }
    if (matchMeta?.isReplay) {
      setTurnPhase("windup");
      return;
    }
    const nextActor = curBattle.fighters.find((f) => f.uid === curBattle.activeActorUid);
    if (!nextActor) return;
    const isNewRound = Boolean(curBattle.lastEvent && curBattle.round > curBattle.lastEvent.round);

    setTurnPhase(nextActor.side === "defender" || curAuto ? "windup" : "ready");

    if (isNewRound) {
      showSplash(
        {
          tone: "round",
          eyebrow: "NEW ROUND",
          title: `🔥 ROUND ${curBattle.round}`,
          subtitle:
            nextActor.side === "defender"
              ? `상대 [${nextActor.name}] 행동 준비!`
              : curAuto
                ? `AUTO 아군 [${nextActor.name}] 자동 전술 준비!`
                : `아군 [${nextActor.name}] · 전술을 선택하세요!`,
        },
        1650,
      );
    } else if (nextActor.side === "attacker" && !curAuto) {
      showSplash({ tone: "ally", eyebrow: "YOUR TURN", title: "⚡ 내 차례 지휘", subtitle: `${nextActor.name} · 전술을 선택하세요!` }, 1500);
    } else if (nextActor.side === "attacker" && curAuto) {
      showSplash({ tone: "auto", eyebrow: "AUTO COMMAND", title: "🤖 AUTO 아군 턴", subtitle: `${nextActor.name} · 자동 전술 준비!` }, 1400);
    } else {
      showSplash({ tone: "enemy", eyebrow: "ENEMY TURN", title: "⚠️ 상대 공격 턴", subtitle: `${nextActor.name} · 행동 준비!` }, 1500);
    }
  };

  useEffect(() => {
    if (!battle || !matchMeta || paused) return;

    if (turnPhase === "presenting") {
      const cfg = PACING_CONFIG[pacing];
      const isUlt = Boolean(battle.lastEvent?.cutIn);
      const isOpening = battle.lastEvent?.moveType === "opening";
      const holdMs = isUlt ? cfg.ultMs : isOpening ? Math.round(cfg.normalMs * 0.85) : cfg.normalMs;
      const timer = window.setTimeout(() => advanceAfterPresentation(battle, autoMode), holdMs);
      return () => window.clearTimeout(timer);
    }

    if (turnPhase === "windup" && !battle.finished && nextScheduledActor) {
      const cfg = PACING_CONFIG[pacing];
      const timer = window.setTimeout(() => {
        if (matchMeta.isReplay && matchMeta.replayPayload) {
          const act = matchMeta.replayPayload.actions[replayIndex];
          const nextState = act
            ? executeBattleAction(battle, act.m, act.t)
            : executeBattleAction(battle, pickAiBattleAction(battle, nextScheduledActor).moveType, pickAiBattleAction(battle, nextScheduledActor).targetUid);
          setReplayIndex((i) => i + 1);
          clearSplash();
          setBattle(nextState);
          setTurnPhase("presenting");
          triggerStepFeedback(nextState, matchMeta);
        } else {
          const choice = pickAiBattleAction(battle, nextScheduledActor);
          const nextState = executeBattleAction(battle, choice.moveType, choice.targetUid);
          clearSplash();
          setBattle(nextState);
          setTurnPhase("presenting");
          triggerStepFeedback(nextState, matchMeta);
        }
      }, cfg.windupMs);
      return () => window.clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [battle, turnPhase, paused, pacing, autoMode, matchMeta, nextScheduledActor, replayIndex]);

  const startNewBattle = (meta: Omit<ActiveMatchMeta, "attackerEntries" | "attackerAccessories">, myEntries: DeckSlotEntry[], myAccs: EquippedAccessoryEntry[]) => {
    if (savingResult) return;
    if (myEntries.length !== DECK_SIZE) {
      toast.error("먼저 5인 대표 덱을 편성해 주세요!");
      onGoDeckBuilder();
      return;
    }
    if (meta.isRanked && !hasSavedDeck) {
      toast.error("공식 랭크전을 시작하려면 덱 편성 탭에서 [대표 방어 덱 저장]을 먼저 눌러 주세요.");
      onGoDeckBuilder();
      return;
    }
    if (meta.isRanked && rankedLeft <= 0) {
      toast.error("오늘의 공식 아레나 도전(5회)을 모두 사용했어요. 친선 모의전으로 즐겨 보세요!");
      return;
    }

    if (resultTimerRef.current !== null) {
      window.clearTimeout(resultTimerRef.current);
      resultTimerRef.current = null;
    }

    const seed = randomInt(2_000_000_000) + 1;
    recordedSeedRef.current = null;
    setRatingDelta(null);
    setCutInVisibleId(null);
    setResultModalOpen(false);
    setPaused(false);
    setReplayIndex(0);

    const fullMeta: ActiveMatchMeta = { ...meta, attackerEntries: myEntries, attackerAccessories: myAccs };
    const initial = createInteractiveBattle(
      myEntries,
      meta.defenderEntries,
      seriesMap,
      seed,
      myDisplayName,
      meta.defenderName,
      myAccs,
      meta.defenderAccessories,
    );

    setSelectedMove("tactical");
    setSelectedTargetUid(null);
    setMatchMeta(fullMeta);
    setBattle(initial);
    setTurnPhase("presenting");
    showSplash(
      {
        tone: "battle",
        eyebrow: meta.isRanked ? "OFFICIAL MATCH" : "SPARRING",
        title: "⚔️ BATTLE START",
        subtitle: `${myDisplayName} vs ${meta.defenderName}`,
      },
      1750,
    );
    cue("count");
    extraTimersRef.current.push(
      window.setTimeout(() => stageRef.current?.scrollIntoView({ block: "start", behavior: "smooth" }), 50),
    );
  };

  const startReplay = (replay: BattleReplayPayload, isRanked: boolean, savedDelta: number) => {
    const initial = buildInitialBattleFromReplay(replay, cardMap, seriesMap, accessoriesMap);
    if (!initial) {
      toast.error("리플레이 카드 정보를 불러올 수 없어요.");
      return;
    }
    if (resultTimerRef.current !== null) {
      window.clearTimeout(resultTimerRef.current);
      resultTimerRef.current = null;
    }
    setRatingDelta(isRanked ? savedDelta : null);
    setCutInVisibleId(null);
    setResultModalOpen(false);
    setPaused(false);
    setReplayIndex(0);
    setMatchMeta({
      defenderId: null,
      defenderName: replay.defenderLabel,
      attackerEntries: [],
      defenderEntries: [],
      attackerAccessories: [],
      defenderAccessories: [],
      isRanked,
      recordsProgress: false,
      isReplay: true,
      replayPayload: replay,
    });
    setBattle(initial);
    setTurnPhase("presenting");
    showSplash({ tone: "battle", eyebrow: "BATTLE REPLAY", title: "🎬 리플레이 재생", subtitle: `${replay.attackerLabel} vs ${replay.defenderLabel}` }, 1500);
    extraTimersRef.current.push(
      window.setTimeout(() => stageRef.current?.scrollIntoView({ block: "start", behavior: "smooth" }), 50),
    );
  };

  const handlePlayerCommit = (targetOverride?: string) => {
    if (!battle || !matchMeta || !isPlayerCommandReady || battle.finished) return;
    clearSplash();
    const target = targetOverride ?? effectiveTargetUid ?? undefined;
    const nextState = executeBattleAction(battle, effectiveMove, target);
    setBattle(nextState);
    setSelectedTargetUid(null);
    setSelectedMove("tactical");
    setPaused(false);
    setTurnPhase("presenting");
    triggerStepFeedback(nextState, matchMeta);
  };

  const handleInstantFinish = () => {
    if (!battle || !matchMeta || battle.finished) return;
    if (resultTimerRef.current !== null) {
      window.clearTimeout(resultTimerRef.current);
      resultTimerRef.current = null;
    }
    clearSplash();
    setPaused(false);
    setCutInVisibleId(null);
    const done =
      matchMeta.isReplay && matchMeta.replayPayload
        ? fastForwardReplay(battle, matchMeta.replayPayload.actions.slice(replayIndex))
        : autoFinishBattle(battle);
    setBattle(done);
    setTurnPhase("ready");
    setResultModalOpen(true);
    void persistFinishedBattle(done, matchMeta);
  };

  const handleToggleAuto = () => {
    const next = !autoMode;
    setAutoMode(next);
    setPaused(false);
    if (next && battle && !battle.finished && turnPhase === "ready") {
      setTurnPhase("windup");
    } else if (!next && battle && !battle.finished && turnPhase === "windup" && nextScheduledActor?.side === "attacker") {
      setTurnPhase("ready");
    }
  };

  const handleFoldStage = () => {
    if (resultTimerRef.current !== null) {
      window.clearTimeout(resultTimerRef.current);
      resultTimerRef.current = null;
    }
    clearSplash();
    setResultModalOpen(false);
    setCutInVisibleId(null);
    setBattle(null);
    setMatchMeta(null);
  };

  // Desktop keyboard shortcuts: 1/2/3 moves, ArrowLeft/ArrowRight aim, Space/Enter commit or advance.
  useEffect(() => {
    if (!battle || resultModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (target?.closest("input, textarea, select, dialog, [role='menu']")) return;

      if (isPlayerCommandReady) {
        if (e.key === "1" || e.key === "2" || e.key === "3") {
          const mvType: MoveType = e.key === "1" ? "basic" : e.key === "2" ? "tactical" : "ultimate";
          const mv = actorMoves.find((m) => m.type === mvType);
          if (mv?.usable) {
            e.preventDefault();
            cue("tap");
            setSelectedMove(mvType);
          }
          return;
        }
        if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && validTargetUids.length > 1) {
          e.preventDefault();
          const curIdx = Math.max(0, effectiveTargetUid ? validTargetUids.indexOf(effectiveTargetUid) : 0);
          const delta = e.key === "ArrowRight" ? 1 : -1;
          const nextIdx = (curIdx + delta + validTargetUids.length) % validTargetUids.length;
          cue("tap");
          setSelectedTargetUid(validTargetUids[nextIdx]);
          return;
        }
      }

      if ((e.key === " " || e.key === "Enter") && !target?.closest("button, a, summary")) {
        if (isPlayerCommandReady) {
          e.preventDefault();
          handlePlayerCommit();
        } else if (turnPhase === "presenting" && !battle.finished) {
          e.preventDefault();
          advanceAfterPresentation(battle, autoMode);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [battle, resultModalOpen, isPlayerCommandReady, actorMoves, validTargetUids, effectiveTargetUid, turnPhase, autoMode]);

  return {
    stageRef,
    matchMeta,
    battle,
    isReplay,
    turnPhase,
    paused,
    setPaused,
    pacing,
    setPacing,
    setSelectedMove,
    effectiveMove,
    effectiveTargetUid,
    setSelectedTargetUid,
    autoMode,
    ratingDelta,
    savingResult,
    cutInVisibleId,
    setCutInVisibleId,
    splash,
    clearSplash,
    resultModalOpen,
    setResultModalOpen,
    nextScheduledActor,
    isPlayerCommandReady,
    actorMoves,
    activeMoveInfo,
    validTargetUids,
    aimedFighter,
    previewSplashUids,
    upcomingOrder,
    mvpFighter,
    nextAllyPreview,
    teamMetrics,
    startNewBattle,
    startReplay,
    handlePlayerCommit,
    handleInstantFinish,
    handleToggleAuto,
    handleFoldStage,
    advanceAfterPresentation,
  };
}
