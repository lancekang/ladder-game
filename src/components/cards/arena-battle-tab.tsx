"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Bot,
  ChevronRight,
  ClipboardCopy,
  Crosshair,
  Gauge,
  Pause,
  Play,
  RotateCcw,
  Shield,
  SkipForward,
  Sparkles,
  Swords,
  Trophy,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ScrollStrip } from "@/components/ui/scroll-strip";
import { celebrate, flashScreen, shockwave } from "@/lib/celebrate";
import {
  CLASS_META,
  CLASS_TRIANGLE_SUMMARY,
  DAILY_RANKED_LIMIT,
  DECK_SIZE,
  MAX_FIGHTER_EP,
  MAX_TEAM_SP,
  type ActionImpact,
  type BattleFighter,
  type CutInBanner,
  type DeckCard,
  type DeckSeries,
  type DeckSlotEntry,
  type InteractiveBattleState,
  type MoveType,
  autoFinishBattle,
  buildSparringOpponents,
  createInteractiveBattle,
  executeBattleAction,
  getClassGroup,
  getFighterMoves,
  getUpcomingTurnPreview,
  getValidTargetUids,
  hasClassAdvantage,
  pickAiBattleAction,
} from "@/lib/card-battle";
import {
  type SavedUserDeck,
  resolveEquippedAccessories,
  recordAsyncBattleResult,
  resolveDeckEntries,
  useDeckArena,
} from "@/lib/deck-arena";
import { copyText, cue } from "@/lib/play";
import { prefersReducedMotion, randomInt } from "@/lib/random";
import { shortSquadLabel } from "@/lib/roster";
import { cn } from "@/lib/utils";
import {
  BattlePhaseSplash,
  BattleResultDialog,
  type PhaseSplashPayload,
  UltimateCutInLayer,
  classPillToneClass,
} from "./battle-overlays";
import styles from "./deck-card.module.css";

interface ActiveMatchMeta {
  defenderId: string | null;
  defenderName: string;
  defenderEntries: DeckSlotEntry[];
  defenderAccessories: ReturnType<typeof resolveEquippedAccessories>;
  isRanked: boolean;
}

type TurnPhase = "presenting" | "windup" | "ready";
type PacingPreset = "relaxed" | "normal" | "fast";

const PACING_CONFIG: Record<
  PacingPreset,
  { label: string; normalMs: number; ultMs: number; windupMs: number }
> = {
  relaxed: { label: "여유 0.7x", normalMs: 3200, ultMs: 4500, windupMs: 1050 },
  normal: { label: "보통 1x", normalMs: 2250, ultMs: 3400, windupMs: 750 },
  fast: { label: "빠름 1.8x", normalMs: 1200, ultMs: 1950, windupMs: 380 },
};

const NEXT_PACING: Record<PacingPreset, PacingPreset> = {
  relaxed: "normal",
  normal: "fast",
  fast: "relaxed",
};

const CLASS_ADVANTAGE_TARGET_LABEL = {
  strike: "술사·전술가",
  arcane: "수호자·지원가",
  guard: "검호·무투가",
} as const;

export function ArenaBattleTab({
  myUserId,
  myDisplayName,
  cardMap,
  seriesMap,
  draftSlots,
  onGoDeckBuilder,
}: {
  myUserId: string;
  myDisplayName: string;
  cardMap: ReadonlyMap<string, DeckCard>;
  seriesMap: ReadonlyMap<string, DeckSeries>;
  draftSlots: (string | null)[];
  onGoDeckBuilder: () => void;
}) {
  const arena = useDeckArena();
  const [matchMeta, setMatchMeta] = useState<ActiveMatchMeta | null>(null);
  const [battle, setBattle] = useState<InteractiveBattleState | null>(null);
  const [turnPhase, setTurnPhase] = useState<TurnPhase>("ready");
  const [paused, setPaused] = useState(false);
  const [pacing, setPacing] = useState<PacingPreset>("normal");
  const [selectedMove, setSelectedMove] = useState<MoveType>("tactical");
  const [selectedTargetUid, setSelectedTargetUid] = useState<string | null>(null);
  const [autoMode, setAutoMode] = useState(false);
  const [ratingDelta, setRatingDelta] = useState<number | null>(null);
  const [savingResult, setSavingResult] = useState(false);
  const [cutInVisibleId, setCutInVisibleId] = useState<number | null>(null);
  const [splash, setSplash] = useState<PhaseSplashPayload | null>(null);
  const [resultModalOpen, setResultModalOpen] = useState(false);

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

  const accessoriesMap = useMemo(() => new Map(arena.accessories.map((a) => [a.id, a])), [arena.accessories]);
  const myEquippedAccessories = useMemo(
    () => resolveEquippedAccessories(arena.myDeck?.equippedAccessoryIds ?? [], accessoriesMap, arena.myAccessories),
    [arena.myDeck?.equippedAccessoryIds, accessoriesMap, arena.myAccessories],
  );
  const sparringBots = useMemo(() => buildSparringOpponents(arena.cards), [arena.cards]);

  const mySavedEntries = useMemo(() => {
    if (!arena.myDeck) return [];
    return resolveDeckEntries(arena.myDeck.slotCardIds, cardMap, arena.myCards);
  }, [arena.myDeck, cardMap, arena.myCards]);

  const myDraftEntries = useMemo(() => {
    const clean = draftSlots.filter((x): x is string => Boolean(x));
    if (clean.length !== DECK_SIZE) return [];
    return resolveDeckEntries(clean, cardMap, arena.myCards);
  }, [draftSlots, cardMap, arena.myCards]);

  const activeMyEntries = mySavedEntries.length === DECK_SIZE ? mySavedEntries : myDraftEntries;
  const hasSavedDeck = mySavedEntries.length === DECK_SIZE;
  const rankedLeft = Math.max(0, DAILY_RANKED_LIMIT - arena.rankedUsedToday);

  const squadStandings = useMemo(() => {
    const map = new Map<string, { name: string; members: number; totalRating: number; wins: number }>();
    for (const d of arena.coworkerDecks) {
      if (!d.squadName) continue;
      const cur = map.get(d.squadName) ?? { name: d.squadName, members: 0, totalRating: 0, wins: 0 };
      cur.members += 1;
      cur.totalRating += d.rating;
      cur.wins += d.wins + d.defenseWins;
      map.set(d.squadName, cur);
    }
    return [...map.values()]
      .map((s) => ({ ...s, avgRating: Math.round(s.totalRating / Math.max(1, s.members)) }))
      .sort((a, b) => b.avgRating - a.avgRating || b.wins - a.wins);
  }, [arena.coworkerDecks]);

  // Next scheduled actor (who will act once current presentation finishes)
  const nextScheduledActor = useMemo(() => {
    if (!battle || !battle.activeActorUid) return null;
    return battle.fighters.find((f) => f.uid === battle.activeActorUid) ?? null;
  }, [battle]);

  // Player command input is active ONLY when presentation finished ("ready") and it's an allied manual turn
  const isPlayerCommandReady = Boolean(
    battle &&
      !battle.finished &&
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

  const mvpFighter = useMemo(() => {
    if (!battle?.mvpUid) return null;
    return battle.fighters.find((f) => f.uid === battle.mvpUid) ?? null;
  }, [battle]);

  const nextAllyPreview = useMemo(() => {
    if (!battle || battle.finished) return null;
    if (nextScheduledActor?.side === "attacker" && nextScheduledActor.alive) return nextScheduledActor;
    const fromQueue = upcomingOrder.find((f) => f.side === "attacker" && f.alive);
    if (fromQueue) return fromQueue;
    return battle.fighters.find((f) => f.side === "attacker" && f.alive) ?? null;
  }, [battle, nextScheduledActor, upcomingOrder]);

  const teamMetrics = useMemo(() => {
    if (!battle) return null;
    const allies = battle.fighters.filter((f) => f.side === "attacker");
    const enemies = battle.fighters.filter((f) => f.side === "defender");
    const allyAlive = allies.filter((f) => f.alive).length;
    const enemyAlive = enemies.filter((f) => f.alive).length;
    const allyMaxHp = Math.max(1, allies.reduce((sum, f) => sum + f.maxHp, 0));
    const enemyMaxHp = Math.max(1, enemies.reduce((sum, f) => sum + f.maxHp, 0));
    const allyHpPct = Math.round((allies.reduce((sum, f) => sum + f.hp, 0) / allyMaxHp) * 100);
    const enemyHpPct = Math.round((enemies.reduce((sum, f) => sum + f.hp, 0) / enemyMaxHp) * 100);
    return {
      allyAlive,
      allyTotal: allies.length,
      allyHpPct,
      enemyAlive,
      enemyTotal: enemies.length,
      enemyHpPct,
    };
  }, [battle]);

  const persistFinishedBattle = async (doneState: InteractiveBattleState, meta: ActiveMatchMeta) => {
    if (recordedSeedRef.current === doneState.seed) return;
    recordedSeedRef.current = doneState.seed;

    if (doneState.attackerWon) {
      cue("win");
      flashScreen("gold");
      extraTimersRef.current.push(window.setTimeout(() => celebrate(stageRef.current, "fireworks"), 80));
    } else {
      cue("tap");
    }

    if (!meta.isRanked && !hasSavedDeck) return;

    setSavingResult(true);
    const res = await recordAsyncBattleResult({
      defenderId: meta.defenderId,
      defenderName: meta.defenderName,
      isRanked: meta.isRanked,
      seed: doneState.seed,
      attackerWon: Boolean(doneState.attackerWon),
      summary: doneState.summary,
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

  // Advances from "presenting" to the next character's turn ("ready" for manual player, "windup" for AI)
  const advanceAfterPresentation = (curBattle: InteractiveBattleState, curAuto: boolean) => {
    setCutInVisibleId(null);
    if (curBattle.finished) {
      clearSplash();
      setTurnPhase("ready");
      return;
    }
    const nextActor = curBattle.fighters.find((f) => f.uid === curBattle.activeActorUid);
    if (!nextActor) return;
    const isNewRound = Boolean(curBattle.lastEvent && curBattle.round > curBattle.lastEvent.round);

    if (nextActor.side === "defender" || curAuto) {
      setTurnPhase("windup");
    } else {
      setTurnPhase("ready");
    }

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
      showSplash(
        {
          tone: "ally",
          eyebrow: "YOUR TURN",
          title: "⚡ 내 차례 지휘",
          subtitle: `${nextActor.name} · 전술을 선택하세요!`,
        },
        1500,
      );
    } else if (nextActor.side === "attacker" && curAuto) {
      showSplash(
        {
          tone: "auto",
          eyebrow: "AUTO COMMAND",
          title: "🤖 AUTO 아군 턴",
          subtitle: `${nextActor.name} · 자동 전술 준비!`,
        },
        1400,
      );
    } else {
      showSplash(
        {
          tone: "enemy",
          eyebrow: "ENEMY TURN",
          title: "⚠️ 상대 공격 턴",
          subtitle: `${nextActor.name} · 행동 준비!`,
        },
        1500,
      );
    }
  };

  // Multi-beat Pacing Timer Effect ("presenting" showcase -> "windup" telegraph -> AI action)
  useEffect(() => {
    if (!battle || !matchMeta || paused) return;

    if (turnPhase === "presenting") {
      const cfg = PACING_CONFIG[pacing];
      const isUlt = Boolean(battle.lastEvent?.cutIn);
      const isOpening = battle.lastEvent?.moveType === "opening";
      const holdMs = isUlt ? cfg.ultMs : isOpening ? Math.round(cfg.normalMs * 0.85) : cfg.normalMs;

      const timer = window.setTimeout(() => {
        advanceAfterPresentation(battle, autoMode);
      }, holdMs);
      return () => window.clearTimeout(timer);
    }

    if (turnPhase === "windup" && !battle.finished && nextScheduledActor) {
      const cfg = PACING_CONFIG[pacing];
      const timer = window.setTimeout(() => {
        const choice = pickAiBattleAction(battle, nextScheduledActor);
        const nextState = executeBattleAction(battle, choice.moveType, choice.targetUid);
        clearSplash();
        setBattle(nextState);
        setTurnPhase("presenting");
        triggerStepFeedback(nextState, matchMeta);
      }, cfg.windupMs);
      return () => window.clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [battle, turnPhase, paused, pacing, autoMode, matchMeta, nextScheduledActor]);

  const startNewBattle = (meta: ActiveMatchMeta) => {
    if (savingResult) return;
    if (activeMyEntries.length !== DECK_SIZE) {
      toast.error("먼저 5인 대표 덱을 편성해 주세요!");
      onGoDeckBuilder();
      return;
    }
    if (meta.isRanked && !hasSavedDeck) {
      toast.error("공식 랭크전을 시작하려면 덱 편성 탭에서 [대표 덱 저장]을 먼저 눌러 주세요.");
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

    const myEntries = meta.isRanked ? mySavedEntries : activeMyEntries;
    const seed = randomInt(2_000_000_000) + 1;
    recordedSeedRef.current = null;
    setRatingDelta(null);
    setCutInVisibleId(null);
    setResultModalOpen(false);
    setPaused(false);

    const initial = createInteractiveBattle(
      myEntries,
      meta.defenderEntries,
      seriesMap,
      seed,
      myDisplayName,
      meta.defenderName,
      myEquippedAccessories,
      meta.defenderAccessories,
    );

    setSelectedMove("tactical");
    setSelectedTargetUid(null);
    setMatchMeta(meta);
    setBattle(initial);
    // Show opening synergy briefing first before Turn 1 starts!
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

  const handlePlayerCommit = (targetOverride?: string) => {
    if (!battle || !matchMeta || !isPlayerCommandReady || battle.finished) return;
    clearSplash();
    const target = targetOverride ?? effectiveTargetUid ?? undefined;
    const nextState = executeBattleAction(battle, effectiveMove, target);
    setBattle(nextState);
    setSelectedTargetUid(null);
    setSelectedMove("tactical");
    setPaused(false);
    // Stay in "presenting" phase so the player can clearly watch their own attack & commentary!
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
    const done = autoFinishBattle(battle);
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

  const challengeCoworker = (deck: SavedUserDeck, isRanked: boolean) => {
    const entries = resolveDeckEntries(deck.slotCardIds, cardMap, arena.coworkerCardProgress[deck.userId]);
    if (entries.length !== DECK_SIZE) {
      toast.error("상대방의 덱 카드 정보를 불러오지 못했어요.");
      return;
    }
    const defAccessories = resolveEquippedAccessories(
      deck.equippedAccessoryIds ?? [],
      accessoriesMap,
      arena.coworkerAccessoryProgress[deck.userId],
    );
    startNewBattle({
      defenderId: deck.userId,
      defenderName: deck.displayName,
      defenderEntries: entries,
      defenderAccessories: defAccessories,
      isRanked,
    });
  };

  const showImpactsNow = Boolean(battle && (turnPhase === "presenting" || battle.finished));
  const activeCutIn: CutInBanner | null =
    battle?.lastEvent?.cutIn && cutInVisibleId === battle.lastEvent.id ? battle.lastEvent.cutIn : null;

  const isPresentingAction = Boolean(
    battle && !battle.finished && turnPhase === "presenting" && battle.lastEvent?.moveType !== "opening",
  );

  const renderFighterTile = (f: BattleFighter, isEnemyRow: boolean) => {
    const canTarget =
      isPlayerCommandReady &&
      (isEnemyRow
        ? validTargetUids.includes(f.uid)
        : activeMoveInfo?.targetSide !== "enemy" && validTargetUids.includes(f.uid));
    const isPrimaryAim =
      isPlayerCommandReady &&
      (isEnemyRow
        ? effectiveTargetUid === f.uid
        : activeMoveInfo?.targetSide !== "enemy" && effectiveTargetUid === f.uid);
    const isSplashAim =
      isPlayerCommandReady &&
      (isEnemyRow
        ? previewSplashUids.has(f.uid) && !isPrimaryAim
        : activeMoveInfo?.targetSide !== "enemy" && previewSplashUids.has(f.uid) && !isPrimaryAim);
    const showWeak =
      isEnemyRow &&
      canTarget &&
      nextScheduledActor &&
      hasClassAdvantage(nextScheduledActor.primaryClass, f.primaryClass);

    const impact = showImpactsNow
      ? battle?.lastEvent?.impacts.find((im) => im.uid === f.uid)
      : undefined;
    const isMyTurnReady = Boolean(isPlayerCommandReady && nextScheduledActor?.uid === f.uid);
    const isAttackingNow = Boolean(isPresentingAction && battle?.lastEvent?.actorUid === f.uid);
    const isWindup = Boolean(turnPhase === "windup" && nextScheduledActor?.uid === f.uid);
    const isBystander = Boolean(isPresentingAction && f.alive && !isAttackingNow && !impact);

    return (
      <BattleFighterTile
        key={f.uid}
        fighter={f}
        artUrl={f.imagePath ? arena.artUrls[f.imagePath] : undefined}
        accentHue={seriesMap.get(f.seriesId)?.accentHue ?? 250}
        isMyTurnReady={isMyTurnReady}
        isAttackingNow={isAttackingNow}
        isWindup={isWindup}
        isBystander={isBystander}
        eventId={battle?.lastEvent?.id ?? 0}
        impact={impact}
        isMvp={Boolean(battle?.finished && battle.mvpUid === f.uid)}
        canTarget={canTarget}
        isPrimaryAim={isPrimaryAim}
        isSplashAim={isSplashAim}
        showWeaknessHint={Boolean(showWeak)}
        onSelectTarget={() => {
          // First click aims & previews target briefing; clicking an already-aimed target fires!
          if (effectiveTargetUid === f.uid) {
            handlePlayerCommit(f.uid);
          } else {
            cue("tap");
            setSelectedTargetUid(f.uid);
          }
        }}
      />
    );
  };

  return (
    <div className="space-y-4">
      {/* Arena Header Summary & Beginner Guide */}
      <section className="ink-box space-y-2.5 rounded-2xl bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-base font-black md:text-lg">
              <span aria-hidden>🏟️ </span>사내 비동기 올스타 아레나{" "}
              <span className="text-primary tabular-nums">{arena.myStats.rating} RP</span>
            </h2>
            <p className="text-xs text-subtle tabular-nums">
              공식 전적 {arena.myStats.wins}승 {arena.myStats.losses}패 (방어 승 {arena.myStats.defenseWins}회) · 오늘 남은 공식 도전{" "}
              <strong className="text-foreground">
                {rankedLeft} / {DAILY_RANKED_LIMIT}회
              </strong>{" "}
              (친선 모의전은 무제한!)
            </p>
          </div>
          {!hasSavedDeck && (
            <Button type="button" variant="cta" className="min-h-10 font-bold" onClick={onGoDeckBuilder}>
              <span aria-hidden>⚔️ </span>내 방어·대표 덱 등록하기
            </Button>
          )}
        </div>

        {/* Collapsible Combat Rules & Status Effects Encyclopedia */}
        <details className="rounded-xl border border-border bg-well px-3.5 py-2.5 text-xs">
          <summary className="flex cursor-pointer items-center gap-1.5 font-extrabold text-foreground">
            <BookOpen className="size-3.5 text-primary" aria-hidden />
            전투 규칙 · 상성 · 상태효과 가이드 보기 (처음이라면 확인해 보세요!)
          </summary>
          <div className="mt-2.5 grid gap-2.5 border-t border-border pt-2.5 leading-relaxed text-subtle sm:grid-cols-3">
            <div>
              <strong className="block text-foreground">1. 전술 SP &amp; 필살기 EP</strong>
              팀 공용 <strong>전술 SP(기본 3, 최대 5)</strong>를 관리하는 게임입니다. <strong>일반 공격(+1 SP)</strong>으로 포인트를 모으고, 결정적 순간에 <strong>클래스 전술기(-1 SP)</strong>를 쓰세요. 공격하거나 피격되면 개인 <strong>EP(0~100)</strong>가 차오르며, 100이 되면 SP 소모 없이 <strong>고유 필살기</strong>를 터뜨립니다!
            </div>
            <div>
              <strong className="block text-foreground">2. 클래스 3각 상성 (+25% 피해)</strong>
              <strong>{CLASS_TRIANGLE_SUMMARY}</strong> 순서로 약점을 찌릅니다. 내 차례에 상성 우위인 적 카드 위에 <strong>⚡약점+25%</strong> 표시가 자동으로 뜹니다.
            </div>
            <div>
              <strong className="block text-foreground">3. 주요 상태 태그 뜻</strong>
              <strong>도발</strong>: 적 단일 공격을 자신에게 유도 · <strong>배리어</strong>: 직격 피해를 횟수만큼 완전 무효화 · <strong>보호막(푸른 바)</strong>: 체력 대신 피해 흡수 · <strong>취약</strong>: 받는 피해 +25% · <strong>봉인</strong>: 전술기·필살기 사용 불가.
            </div>
          </div>
        </details>
      </section>

      {/* =====================================================================
       * Interactive 5v5 Turn-Based Command Battle Stage
       * ===================================================================== */}
      {battle && matchMeta && (
        <>
          <section
            ref={stageRef}
            onClick={() => {
              if (splash) clearSplash();
            }}
            aria-label="5대5 턴제 커맨드 배틀 무대"
            className="relative scroll-mt-3 space-y-3 overflow-hidden rounded-2xl border-2 border-(--arena-line) p-3.5 text-(--arena-ink) shadow-xl sm:p-5"
            style={{
              background:
                "radial-gradient(ellipse at 50% 48%, color-mix(in srgb, var(--arena-glow) 30%, transparent), transparent 70%), linear-gradient(170deg, var(--arena-top), var(--arena) 82%)",
            }}
          >
            {/* Zero-layout-shift Phase / Turn Splash Banner */}
            <BattlePhaseSplash splash={splash} />

            {/* Full-Stage Cinematic Ultimate Cut-in Overlay */}
            <UltimateCutInLayer
              cutIn={activeCutIn}
              eventId={battle.lastEvent?.id ?? 0}
              artUrl={activeCutIn?.imagePath ? arena.artUrls[activeCutIn.imagePath] : undefined}
              onDismiss={() => setCutInVisibleId(null)}
            />

            {/* Top Control Bar: Round + Pacing Speed + Pause + AUTO + Skip */}
            <div className="flex min-h-10 flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-sm bg-(--arena-gold) px-2.5 py-0.5 text-[11px] font-black text-(--arena-gold-ink) tabular-nums">
                  {matchMeta.isRanked ? "공식 랭크전" : "친선 모의전"} · {battle.round}/{battle.maxRounds}라운드
                </span>
                <strong className="text-xs font-black sm:text-sm">
                  {battle.attackerLabel} vs {battle.defenderLabel}
                </strong>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {!battle.finished ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setPaused((p) => !p)}
                      disabled={turnPhase === "ready"}
                      title="연출을 멈추고 설명을 천천히 읽을 수 있어요"
                      className={cn(
                        "inline-flex min-h-10 items-center gap-1 rounded-lg border px-2.5 text-xs font-bold transition-colors disabled:opacity-40",
                        paused
                          ? "border-warn bg-warn text-warn-foreground"
                          : "border-white/25 bg-(--arena-well)/80 text-(--arena-ink)",
                      )}
                    >
                      {paused ? <Play className="size-3.5" aria-hidden /> : <Pause className="size-3.5" aria-hidden />}
                      {paused ? "연출 재개" : "일시정지"}
                    </button>

                    <button
                      type="button"
                      onClick={() => setPacing((cur) => NEXT_PACING[cur])}
                      title="연출 속도 조절 (여유 0.7x → 보통 1x → 빠름 1.8x)"
                      className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-white/25 bg-(--arena-well)/80 px-2.5 text-xs font-black text-(--arena-gold) tabular-nums"
                    >
                      <Gauge className="size-3.5" aria-hidden />
                      {PACING_CONFIG[pacing].label}
                    </button>

                    <button
                      type="button"
                      aria-pressed={autoMode}
                      onClick={handleToggleAuto}
                      className={cn(
                        "inline-flex min-h-10 items-center gap-1 rounded-lg border px-2.5 text-xs font-black transition-colors",
                        autoMode
                          ? "border-(--arena-gold) bg-(--arena-gold) text-(--arena-gold-ink)"
                          : "border-white/25 bg-(--arena-well)/80 text-(--arena-ink)",
                      )}
                    >
                      <Bot className="size-3.5" aria-hidden />
                      {autoMode ? "AUTO 켜짐" : "수동 지휘"}
                    </button>

                    <button
                      type="button"
                      onClick={handleInstantFinish}
                      className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-white/25 bg-(--arena-well)/80 px-2.5 text-xs font-bold text-(--arena-ink)"
                    >
                      <SkipForward className="size-3.5" aria-hidden />
                      즉시 결판
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setResultModalOpen(true)}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-(--arena-gold) bg-(--arena-gold) px-3 text-xs font-black text-(--arena-gold-ink)"
                  >
                    <Trophy className="size-3.5" aria-hidden />
                    결과 카드 다시 보기
                  </button>
                )}
              </div>
            </div>

            {/* Turn Order Timeline Strip (ALWAYS fixed min-h-11 to prevent layout shift) */}
            <ScrollStrip
              tone="arena"
              ariaLabel="다음 행동 순서"
              className="min-h-11 rounded-xl border border-white/12 bg-(--arena-well)/75 px-2.5 py-1.5"
              scrollerClassName="items-center gap-1.5"
            >
              {!battle.finished && upcomingOrder.length > 0 ? (
                <>
                  <span className="shrink-0 text-[11px] font-extrabold tracking-wide text-(--arena-muted)">
                    다음 행동 순서
                  </span>
                  {upcomingOrder.map((f, i) => {
                    const isFirst = i === 0;
                    const mine = f.side === "attacker";
                    return (
                      <span
                        key={`${f.uid}-${i}`}
                        className={cn(
                          "inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-extrabold",
                          isFirst
                            ? mine
                              ? "border-accent bg-accent text-accent-foreground"
                              : "border-danger bg-danger text-danger-foreground"
                            : mine
                              ? "border-info/55 bg-info/20 text-(--arena-ink)"
                              : "border-danger-line/60 bg-danger/20 text-(--arena-ink)",
                        )}
                      >
                        <span className="text-[10px] font-black">{mine ? "아군" : "상대"}</span>
                        <span>{f.name}</span>
                        {f.ep >= MAX_FIGHTER_EP && <span aria-hidden>🌟</span>}
                      </span>
                    );
                  })}
                </>
              ) : (
                <div className="flex w-full items-center justify-between gap-2 text-xs font-black text-(--arena-gold) tabular-nums">
                  <span className="truncate">
                    <span aria-hidden>🏁 </span>
                    결전 종료 · MVP: {battle.mvpName ?? "-"}
                    {mvpFighter ? ` (${mvpFighter.totalDamageDealt.toLocaleString()} 피해)` : ""}
                  </span>
                  <span className="shrink-0 text-[11px] font-bold text-(--arena-muted)">
                    총 {battle.round}라운드
                  </span>
                </div>
              )}
            </ScrollStrip>

            {/* Enemy Row (Defender · Top) */}
            <div className="space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-bold text-(--arena-muted)">
                <span>
                  <span aria-hidden>🛡️ </span>상대 방어 진형 · {battle.defenderLabel}{" "}
                  <span className="ml-1 text-(--arena-gold) tabular-nums">
                    (전술 SP {battle.defenderSp}/{MAX_TEAM_SP})
                  </span>
                </span>
                <span className={cn("text-(--arena-gold)", !(isPlayerCommandReady && activeMoveInfo?.targetSide === "enemy") && "invisible")}>
                  <span aria-hidden>🎯 </span>적 클릭으로 조준 변경 · 재클릭 또는 하단 [발동]으로 공격!
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5 px-1 pt-4 pb-1 sm:gap-2.5">
                {battle.fighters
                  .filter((f) => f.side === "defender")
                  .map((f) => renderFighterTile(f, true))}
              </div>
            </div>

            {/* =================================================================
             * 2-Tier Live Battle Narrator Dock (STRICT fixed height, ONLY live region!)
             * ================================================================= */}
            <div className="flex h-[172px] flex-col justify-between overflow-hidden rounded-2xl border border-(--arena-gold)/40 bg-(--arena-well)/95 p-3.5 shadow-inner sm:h-[176px]">
              {/* Header row */}
              <div className="flex min-h-10 shrink-0 items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  {turnPhase === "windup" && nextScheduledActor ? (
                    <span
                      className={cn(
                        "shrink-0 rounded-sm px-2 py-0.5 text-[10px] font-black",
                        nextScheduledActor.side === "defender"
                          ? "bg-danger text-danger-foreground"
                          : "bg-info text-info-foreground",
                      )}
                    >
                      {nextScheduledActor.side === "defender" ? "⚠️ 상대 행동 예고" : "🤖 AUTO 행동 예고"}
                    </span>
                  ) : (
                    <span className="shrink-0 rounded-sm bg-white/12 px-2 py-0.5 text-[10px] font-extrabold text-(--arena-gold)">
                      <span aria-hidden>🎙️ </span>실황 중계
                    </span>
                  )}

                  {turnPhase === "windup" && nextScheduledActor ? (
                    <span
                      className={cn(
                        "truncate rounded-sm px-1.5 py-0.5 text-[10.5px] font-black",
                        classPillToneClass(nextScheduledActor.primaryClass),
                      )}
                    >
                      <span aria-hidden>{CLASS_META[nextScheduledActor.primaryClass].emoji} </span>
                      {nextScheduledActor.name} · {CLASS_META[nextScheduledActor.primaryClass].label}
                    </span>
                  ) : (
                    battle.lastEvent?.moveLabel && (
                      <span
                        className={cn(
                          "truncate rounded-sm px-2 py-0.5 text-[10px] font-black",
                          battle.lastEvent.actorSide === "defender"
                            ? "bg-danger/35 text-white"
                            : "bg-info/35 text-white",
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

                {turnPhase === "presenting" && !battle.finished && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      advanceAfterPresentation(battle, autoMode);
                    }}
                    className="inline-flex min-h-10 shrink-0 items-center gap-0.5 rounded-lg border border-(--arena-gold)/60 bg-(--arena-gold)/15 px-2.5 text-[11px] font-black text-(--arena-gold) hover:bg-(--arena-gold)/25"
                  >
                    다음 차례 바로 진행
                    <ChevronRight className="size-3.5" aria-hidden />
                  </button>
                )}
              </div>

              {/* Main Narrator Headline — SINGLE live region for the combat stage */}
              <p
                role="status"
                aria-live="polite"
                className="line-clamp-2 min-h-[44px] text-[15px] leading-snug font-black text-white sm:text-lg"
              >
                {turnPhase === "windup" && nextScheduledActor
                  ? nextScheduledActor.ep >= MAX_FIGHTER_EP
                    ? `${nextScheduledActor.side === "defender" ? "상대" : "AUTO 아군"} [${nextScheduledActor.name}] 고유 필살기 「${nextScheduledActor.skillName}」 발동 준비!!`
                    : `${nextScheduledActor.side === "defender" ? "상대" : "AUTO 아군"} [${nextScheduledActor.name}]이(가) ${CLASS_META[nextScheduledActor.primaryClass].emoji} 공격 태세를 갖춥니다…`
                  : (battle.lastEvent?.log ?? "")}
              </p>

              {/* Bottom Tactical Commentary Well (fixed h-[54px] with scroll containment) */}
              <div className="h-[54px] shrink-0 overflow-y-auto overscroll-contain border-t border-white/10 pt-1.5 text-xs leading-relaxed text-(--arena-muted)">
                {turnPhase === "windup" && nextScheduledActor ? (
                  <div className="space-y-0.5 tabular-nums">
                    <p>
                      <strong className="text-(--arena-gold)">전술 예고:</strong>{" "}
                      HP {nextScheduledActor.hp}/{nextScheduledActor.maxHp} · EP {nextScheduledActor.ep}/{MAX_FIGHTER_EP} ·{" "}
                      <span className="text-(--arena-ink)">
                        상성 우위 대상: {CLASS_ADVANTAGE_TARGET_LABEL[getClassGroup(nextScheduledActor.primaryClass)]}
                      </span>
                    </p>
                    <p className="truncate">
                      보유 필살기 <strong className="text-white">「{nextScheduledActor.skillName}」</strong> —{" "}
                      {nextScheduledActor.skillDesc}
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
                  <p className="text-(--arena-muted)">
                    <span aria-hidden>💡 </span>
                    {battle.finished ? battle.summary : CLASS_TRIANGLE_SUMMARY}
                  </p>
                )}
              </div>
            </div>

            {/* Allied Row (Attacker · Bottom) */}
            <div className="space-y-1">
              <div className="grid grid-cols-5 gap-1.5 px-1 pt-4 pb-1 sm:gap-2.5">
                {battle.fighters
                  .filter((f) => f.side === "attacker")
                  .map((f) => renderFighterTile(f, false))}
              </div>
              <div className="flex items-center justify-between text-[11px] font-bold text-(--arena-muted)">
                <span>
                  <span aria-hidden>⚔️ </span>내 공격 진형 · {battle.attackerLabel}
                </span>
                <span>선봉 1번(좌) → 후열 5번(우)</span>
              </div>
            </div>

            {/* =================================================================
             * Bottom Tactical Command Console (Fixed min-h to prevent layout shift)
             * ================================================================= */}
            <div className="flex min-h-[348px] flex-col justify-between gap-2.5 rounded-2xl border border-white/20 bg-(--arena-well)/95 p-3 sm:min-h-[348px] sm:p-4">
              {/* Persistent Class Triangle Hint Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2 text-[11px]">
                <span className="font-extrabold text-(--arena-gold)">{CLASS_TRIANGLE_SUMMARY}</span>
                {!battle.finished && (
                  <span className="rounded-sm bg-white/10 px-2 py-0.5 font-black text-(--arena-ink) tabular-nums">
                    {isPlayerCommandReady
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

              {isPlayerCommandReady && !battle.finished && nextScheduledActor ? (
                <div className="flex flex-1 flex-col justify-between gap-2.5">
                  {/* Actor Identity + Team SP Orbs */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-sm bg-accent px-2 py-0.5 text-[11px] font-black text-accent-foreground">
                        ⚡ 내 차례 지휘
                      </span>
                      <strong className="text-sm font-black text-white sm:text-base">{nextScheduledActor.name}</strong>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-[11px] font-black",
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

                  {/* 3 Command Cards */}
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
                            setSelectedMove(mv.type);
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
                            <span className="text-[10.5px] font-extrabold text-(--arena-gold)">{mv.tag}</span>
                            <span
                              className={cn(
                                "rounded-sm px-1.5 py-0.5 text-[10px] leading-none font-black tabular-nums",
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
                          <strong className="truncate text-xs font-black text-white sm:text-sm">{mv.name}</strong>
                          <p className="text-[11px] leading-relaxed text-(--arena-muted)">{mv.description}</p>
                        </button>
                      );
                    })}
                  </div>

                  {/* Aimed Target Tactical Briefing Card + Commit Button */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/15 bg-(--arena-well)/75 p-2.5 sm:p-3">
                    {aimedFighter ? (
                      <div className="min-w-0 flex-1 space-y-1 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Crosshair className="size-3.5 shrink-0 text-(--arena-gold)" aria-hidden />
                          <strong className="font-black text-white">조준 대상: {aimedFighter.name}</strong>
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-[10.5px] font-black",
                              classPillToneClass(aimedFighter.primaryClass),
                            )}
                          >
                            <span aria-hidden>{CLASS_META[aimedFighter.primaryClass].emoji}</span>
                            <span>{CLASS_META[aimedFighter.primaryClass].label}</span>
                          </span>
                          {aimedFighter.side !== nextScheduledActor.side &&
                            hasClassAdvantage(nextScheduledActor.primaryClass, aimedFighter.primaryClass) && (
                              <span className="rounded-sm bg-(--arena-gold) px-1.5 py-0.5 text-[10px] font-black text-(--arena-gold-ink)">
                                ⚡ 상성 약점 우위 (+25%)
                              </span>
                            )}
                          {aimedFighter.side !== nextScheduledActor.side && aimedFighter.ep >= 75 && (
                            <span className="rounded-sm bg-danger px-1.5 py-0.5 text-[10px] font-black text-white tabular-nums">
                              ⚠️ 적 필살기 임박 ({aimedFighter.ep}/100 EP)
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] leading-relaxed text-(--arena-muted) tabular-nums">
                          체력 <strong className="text-white">{aimedFighter.hp}</strong>/{aimedFighter.maxHp}
                          {aimedFighter.shield > 0 && ` · 보호막 ${aimedFighter.shield}`}
                          {aimedFighter.barriers > 0 && ` · 무효 배리어 ${aimedFighter.barriers}회`}
                          {aimedFighter.tauntTurns > 0 && " · [도발 중: 단일 공격 유도]"}
                          {aimedFighter.vulnerableTurns > 0 && " · [취약: 받는 피해 +25%]"}
                          {aimedFighter.silencedTurns > 0 && " · [스킬 봉인됨]"} · 보유 필살기:{" "}
                          <span className="text-(--arena-ink)">{aimedFighter.skillName}</span>
                        </p>
                      </div>
                    ) : (
                      <span className="text-xs text-(--arena-muted)">대상을 선택해 주세요.</span>
                    )}

                    <Button
                      type="button"
                      variant="cta"
                      className="min-h-11 shrink-0 px-5 font-black"
                      onClick={() => handlePlayerCommit()}
                    >
                      <Sparkles className="size-4" aria-hidden />
                      {activeMoveInfo?.name} 발동! → {aimedFighter?.name ?? "대상"}
                    </Button>
                  </div>
                </div>
              ) : (
                /* Structured Live Battle Monitor / Finished Console (keeps exact height rock-steady!) */
                <div className="flex flex-1 flex-col justify-between gap-3">
                  {/* Dual Team Gauge Cards */}
                  {teamMetrics && (
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <div className="space-y-1.5 rounded-xl border border-info/40 bg-(--arena-well)/75 p-2.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <strong className="font-black text-(--arena-gold)">
                            내 진영 · {battle.attackerLabel}
                          </strong>
                          <span className="font-extrabold text-(--arena-ink) tabular-nums">
                            생존 {teamMetrics.allyAlive}/{teamMetrics.allyTotal}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-(--arena-muted) tabular-nums">
                          <span>전술 SP {battle.attackerSp}/{MAX_TEAM_SP}</span>
                          <div className="flex gap-1" aria-hidden>
                            {Array.from({ length: MAX_TEAM_SP }, (_, idx) => (
                              <span
                                key={idx}
                                className={cn(
                                  "size-2.5 rotate-45 rounded-[2px] border",
                                  idx < battle.attackerSp
                                    ? "border-accent bg-accent"
                                    : "border-white/25 bg-transparent",
                                )}
                              />
                            ))}
                          </div>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full bg-success transition-all"
                            style={{ width: `${teamMetrics.allyHpPct}%` }}
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5 rounded-xl border border-danger-line/45 bg-(--arena-well)/75 p-2.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <strong className="font-black text-hot">
                            상대 진영 · {battle.defenderLabel}
                          </strong>
                          <span className="font-extrabold text-(--arena-ink) tabular-nums">
                            생존 {teamMetrics.enemyAlive}/{teamMetrics.enemyTotal}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-(--arena-muted) tabular-nums">
                          <span>전술 SP {battle.defenderSp}/{MAX_TEAM_SP}</span>
                          <div className="flex gap-1" aria-hidden>
                            {Array.from({ length: MAX_TEAM_SP }, (_, idx) => (
                              <span
                                key={idx}
                                className={cn(
                                  "size-2.5 rotate-45 rounded-[2px] border",
                                  idx < battle.defenderSp
                                    ? "border-danger bg-danger"
                                    : "border-white/25 bg-transparent",
                                )}
                              />
                            ))}
                          </div>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full bg-hot transition-all"
                            style={{ width: `${teamMetrics.enemyHpPct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Next Ally Readiness Preview OR Finished Outcome Summary */}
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
                          {savingResult && (
                            <span className="ml-2 text-xs font-bold text-(--arena-muted)">기록 저장 중…</span>
                          )}
                        </h3>
                        <p className="text-xs text-(--arena-muted) tabular-nums">
                          MVP: <strong className="text-white">{battle.mvpName}</strong>
                          {mvpFighter ? ` (${mvpFighter.totalDamageDealt.toLocaleString()} 피해)` : ""} · 총 {battle.round}라운드 결전
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="cta"
                          size="sm"
                          className="min-h-10 font-black"
                          onClick={() => setResultModalOpen(true)}
                        >
                          <Trophy className="size-3.5" aria-hidden />
                          결과 카드 다시 보기
                        </Button>
                        {!matchMeta.isRanked && (
                          <Button
                            type="button"
                            variant="default"
                            size="sm"
                            className="min-h-10 font-bold"
                            onClick={() => startNewBattle(matchMeta)}
                          >
                            <RotateCcw className="size-3.5" aria-hidden />
                            재대결
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="min-h-10 border-white/30 bg-transparent text-(--arena-ink) hover:bg-white/10"
                          onClick={() => copyText(`🃏 올스타 덱 아레나 · ${battle.summary}`)}
                        >
                          <ClipboardCopy className="size-3.5" aria-hidden />
                          전투 결과 복사
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          className="min-h-10 font-bold"
                          onClick={handleFoldStage}
                        >
                          무대 접기
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/15 bg-white/5 p-3">
                      {nextAllyPreview ? (
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <div className="relative size-11 shrink-0 overflow-hidden rounded-lg border border-white/25 bg-(--arena-well)">
                            {nextAllyPreview.imagePath && arena.artUrls[nextAllyPreview.imagePath] ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={arena.artUrls[nextAllyPreview.imagePath]}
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
                              <span className="text-[10.5px] font-extrabold text-(--arena-muted)">
                                다음 출전 아군
                              </span>
                              <strong className="truncate text-xs font-black text-white sm:text-sm">
                                {nextAllyPreview.name}
                              </strong>
                              <span
                                className={cn(
                                  "inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-[10.5px] font-black",
                                  classPillToneClass(nextAllyPreview.primaryClass),
                                )}
                              >
                                <span aria-hidden>{CLASS_META[nextAllyPreview.primaryClass].emoji}</span>
                                <span>{CLASS_META[nextAllyPreview.primaryClass].label}</span>
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-(--arena-muted) tabular-nums">
                              <span
                                className={cn(
                                  nextAllyPreview.ep >= MAX_FIGHTER_EP
                                    ? "font-black text-(--arena-gold)"
                                    : "",
                                )}
                              >
                                {nextAllyPreview.ep >= MAX_FIGHTER_EP
                                  ? `🌟 필살기 MAX (${nextAllyPreview.ep}/${MAX_FIGHTER_EP})`
                                  : `EP ${nextAllyPreview.ep}/${MAX_FIGHTER_EP}`}
                              </span>
                              <span className="truncate">
                                필살기 「{nextAllyPreview.skillName}」
                              </span>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs font-bold text-(--arena-muted)">
                          전투 진행 상황을 관찰하는 중…
                        </span>
                      )}

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {autoMode && (
                          <button
                            type="button"
                            onClick={handleToggleAuto}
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
                              advanceAfterPresentation(battle, autoMode);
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

                  {/* Footer guidance line so vertical density stays consistent */}
                  <p className="text-[11px] font-bold text-(--arena-muted)">
                    {battle.finished
                      ? "아래 전체 전투 기록을 펼쳐 턴별 피해와 상태효과 로그를 다시 살펴볼 수 있어요."
                      : paused
                        ? "일시정지 상태예요. 중계 해설을 확인한 뒤 상단의 [연출 재개] 또는 [다음 차례]를 눌러 주세요."
                        : autoMode
                          ? "AUTO 전술 지휘 중이에요. 언제든 [수동 지휘로 전환]을 눌러 직접 스킬과 대상을 고를 수 있어요."
                          : "연출이 끝나고 내 차례가 오면 하단 전술 커맨드 카드 3종이 자동으로 열립니다."}
                  </p>
                </div>
              )}
            </div>

            {/* Expandable Full Combat Log */}
            <details className="rounded-xl border border-white/10 bg-(--arena-well)/60 px-3 py-2 text-xs">
              <summary className="cursor-pointer font-bold text-(--arena-muted)">
                <span aria-hidden>📜 </span>전체 전투 기록 보기 ({battle.logs.length}줄)
              </summary>
              <ol className="mt-2 max-h-48 space-y-1 overflow-y-auto pr-1 text-[11px] text-(--arena-muted) tabular-nums">
                {battle.logs.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ol>
            </details>
          </section>

          {/* Post-Battle Result Modal */}
          <BattleResultDialog
            open={resultModalOpen && battle.finished}
            battle={battle}
            isRanked={matchMeta.isRanked}
            ratingDelta={ratingDelta}
            savingResult={savingResult}
            mvpArtUrl={mvpFighter?.imagePath ? arena.artUrls[mvpFighter.imagePath] : undefined}
            onCloseKeepStage={() => setResultModalOpen(false)}
            onRematch={!matchMeta.isRanked ? () => startNewBattle(matchMeta) : undefined}
            onCopyResult={() => copyText(`🃏 올스타 덱 아레나 · ${battle.summary}`)}
            onCloseAndFold={handleFoldStage}
          />
        </>
      )}

      {/* =====================================================================
       * Lobby: Coworker Registered Decks + Sparring Bots + Squad Leaderboard
       * ===================================================================== */}
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_330px]">
        <div className="space-y-4">
          <section aria-label="사내 동료 대표 덱 도전" className="ink-box space-y-3 rounded-2xl bg-card p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-base font-black">
                <span aria-hidden>⚔️ </span>사내 동료 대표 덱 ({arena.coworkerDecks.length}명 등록됨)
              </h3>
              <span className="text-xs text-subtle">상대가 오프라인이어도 저장된 방어 덱과 턴제 수싸움을 벌여요</span>
            </div>

            {arena.coworkerDecks.length === 0 ? (
              <p className="rounded-xl bg-well p-4 text-center text-xs text-subtle">
                아직 등록된 동료 대표 덱이 없어요! 내가 먼저 1호 대표 덱을 등록하고 아래 스파링 트레이너와 맞붙어 보세요.
              </p>
            ) : (
              <div className="space-y-2.5">
                {arena.coworkerDecks.map((d, rankIdx) => {
                  const isMe = d.userId === myUserId;
                  return (
                    <div
                      key={d.userId}
                      className={cn(
                        "flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3",
                        isMe ? "border-primary-line bg-primary-soft" : "border-border bg-field",
                      )}
                    >
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-black text-subtle tabular-nums">#{rankIdx + 1}</span>
                          <strong className="text-sm font-black text-foreground">{d.displayName}</strong>
                          {d.squadName && (
                            <span className="rounded-sm bg-secondary px-1.5 py-0.5 text-[10px] font-extrabold text-secondary-foreground">
                              {shortSquadLabel(d.squadName)}
                            </span>
                          )}
                          <span className="rounded-sm border border-control bg-well px-1.5 py-0.5 text-[11px] font-black text-primary tabular-nums">
                            {d.rating} RP
                          </span>
                          <span className="text-[11px] text-subtle tabular-nums">
                            · {d.deckName} ({d.totalCost}코스트)
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-1">
                          {d.slotCardIds.map((cid, sIdx) => {
                            const c = cardMap.get(cid);
                            if (!c) return null;
                            const prog = arena.coworkerCardProgress[d.userId]?.[cid];
                            return (
                              <span
                                key={`${cid}-${sIdx}`}
                                className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-0.5 text-[11px] font-bold"
                              >
                                <span aria-hidden>{c.emblem}</span>
                                <span>{c.name}</span>
                                <span className="text-[10px] text-subtle tabular-nums">★{prog?.stars ?? 1}</span>
                              </span>
                            );
                          })}
                        </div>
                      </div>

                      {isMe ? (
                        <span className="rounded-lg border border-primary-line bg-card px-3 py-2 text-xs font-extrabold text-primary">
                          내 방어 덱
                        </span>
                      ) : (
                        <div className="flex shrink-0 gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="default"
                            className="min-h-10 font-bold"
                            disabled={savingResult || !hasSavedDeck || rankedLeft <= 0}
                            onClick={() => challengeCoworker(d, true)}
                          >
                            <Swords className="size-3.5" aria-hidden />
                            공식 도전
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="min-h-10 bg-card font-bold"
                            disabled={savingResult}
                            onClick={() => challengeCoworker(d, false)}
                          >
                            모의전
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section aria-label="스파링 트레이너" className="ink-box space-y-3 rounded-2xl bg-card p-4">
            <div>
              <h3 className="text-base font-black">
                <span aria-hidden>🤖 </span>상시 스파링 트레이너 (무제한 전략 연습)
              </h3>
              <p className="text-xs text-subtle">전술 SP 배분, 상성 점사, 필살기 타이밍을 자유롭게 실험해 보세요.</p>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-3">
              {sparringBots.map((bot) => (
                <div key={bot.id} className="flex flex-col justify-between gap-2.5 rounded-xl border border-border bg-field p-3">
                  <div className="space-y-1">
                    <span className="rounded-sm bg-secondary px-1.5 py-0.5 text-[10px] font-extrabold text-secondary-foreground">
                      {bot.badge} · {bot.totalCost}코스트
                    </span>
                    <h4 className="text-sm font-black">{bot.name}</h4>
                    <p className="text-[11px] leading-relaxed text-subtle">{bot.description}</p>
                    <div className="flex flex-wrap gap-1 pt-1">
                      {bot.slots.map((s) => (
                        <span
                          key={s.card.id}
                          title={s.card.name}
                          className="rounded-sm bg-well px-1.5 py-0.5 text-[10px] font-bold"
                        >
                          {s.card.emblem} {s.card.name}
                        </span>
                      ))}
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-10 w-full bg-card font-bold"
                    disabled={savingResult}
                    onClick={() =>
                      startNewBattle({
                        defenderId: null,
                        defenderName: bot.name,
                        defenderEntries: bot.slots,
                        defenderAccessories: [],
                        isRanked: false,
                      })
                    }
                  >
                    스파링 시작
                  </Button>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="space-y-4">
          <section aria-label="스쿼드 아레나 순위" className="ink-box space-y-2.5 rounded-2xl bg-card p-4">
            <div className="flex items-center gap-1.5">
              <Trophy className="size-4 text-primary" aria-hidden />
              <h3 className="text-sm font-black">스쿼드 아레나 현황</h3>
            </div>
            {squadStandings.length === 0 ? (
              <p className="text-xs text-subtle">스쿼드 소속 구성원이 대표 덱을 등록하면 스쿼드별 평균 레이팅이 집계돼요.</p>
            ) : (
              <ol className="space-y-2 text-xs tabular-nums">
                {squadStandings.map((sq, i) => (
                  <li key={sq.name} className="flex items-center justify-between rounded-xl bg-well px-3 py-2">
                    <div>
                      <strong className="font-black">
                        {i < 3 ? ["🥇", "🥈", "🥉"][i] : `${i + 1}위`} {sq.name}
                      </strong>
                      <span className="ml-1.5 text-[11px] text-subtle">({sq.members}명 참전)</span>
                    </div>
                    <strong className="text-primary">{sq.avgRating} RP</strong>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section aria-label="최근 아레나 전황" className="ink-box space-y-2.5 rounded-2xl bg-card p-4">
            <div className="flex items-center gap-1.5">
              <Shield className="size-4 text-primary" aria-hidden />
              <h3 className="text-sm font-black">최근 사내 배틀 피드</h3>
            </div>
            {arena.recentBattles.length === 0 ? (
              <p className="text-xs text-subtle">아직 기록된 대결이 없어요. 첫 승전보를 올려 보세요!</p>
            ) : (
              <ul className="max-h-80 space-y-2 overflow-y-auto pr-1 text-xs">
                {arena.recentBattles.slice(0, 12).map((b) => (
                  <li key={b.id} className="rounded-xl border border-border bg-field p-2.5">
                    <div className="flex items-center justify-between gap-1 font-extrabold">
                      <span>
                        {b.attackerName} vs {b.defenderName}
                      </span>
                      <span className={cn("text-[11px]", b.attackerWon ? "text-success" : "text-danger")}>
                        {b.attackerWon ? "공격 승" : "방어 승"}
                        {b.isRanked && b.ratingDelta !== 0
                          ? ` (${b.ratingDelta > 0 ? `+${b.ratingDelta}` : b.ratingDelta})`
                          : ""}
                      </span>
                    </div>
                    {b.summary && <p className="mt-0.5 text-[11px] text-subtle">{b.summary}</p>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * Individual Fighter Tile with Unmistakable Turn/Attack Spotlights & Large Badges
 * ============================================================================ */

function BattleFighterTile({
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
}: {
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
}) {
  const hpPct = Math.max(0, Math.min(100, Math.round((fighter.hp / Math.max(1, fighter.maxHp)) * 100)));
  const shieldPct = Math.max(0, Math.min(100, Math.round((fighter.shield / Math.max(1, fighter.maxHp)) * 100)));
  const epPct = Math.max(0, Math.min(100, Math.round((fighter.ep / MAX_FIGHTER_EP) * 100)));
  const ultReady = fighter.alive && fighter.ep >= MAX_FIGHTER_EP;

  // Build readable Korean micro-status badge (portrait top-left)
  const statusChip = fighter.alive
    ? fighter.tauntTurns > 0
      ? "🛡️도발"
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
      {/* Protruding unmistakable turn/attack badge (mutually exclusive) */}
      {floatingStateBadge && (
        <span
          className={cn(
            "pointer-events-none absolute -top-3 left-1/2 z-30 -translate-x-1/2 rounded-sm px-1.5 py-0.5 text-[10px] leading-none font-black whitespace-nowrap shadow-md sm:px-2 sm:text-[11px]",
            floatingStateBadge.className,
          )}
        >
          {floatingStateBadge.label}
        </span>
      )}

      {/* Impact VFX (slash/ring clipped to card frame, floating damage free to rise) */}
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
                ? "배리어 무효!"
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

      {/* Top Metadata Row: Slot + High-Contrast Class Pill */}
      <div className="flex min-h-5 items-center justify-between gap-1 text-[10.5px] font-black text-(--arena-muted) tabular-nums sm:text-[11px]">
        <span className="shrink-0">#{fighter.slot + 1}</span>
        <span
          className={cn(
            "inline-flex min-w-0 items-center gap-0.5 truncate rounded-sm px-1 py-0.5 text-[10.5px] leading-none font-black sm:px-1.5 sm:text-[11px]",
            classPillToneClass(fighter.primaryClass),
          )}
        >
          <span className="hidden sm:inline" aria-hidden>
            {CLASS_META[fighter.primaryClass].emoji}
          </span>
          <span className="truncate">{CLASS_META[fighter.primaryClass].label}</span>
        </span>
      </div>

      {/* Portrait Frame with Collision-Free Corner Badge Rows */}
      <div className="relative my-1 aspect-[3/3.3] w-full shrink-0 overflow-hidden rounded-lg border border-white/20 bg-(--arena-well)/75">
        {artUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={artUrl}
            alt=""
            referrerPolicy="no-referrer"
            className="absolute inset-0 size-full object-cover object-[50%_16%]"
          />
        ) : (
          <div className="absolute inset-0 grid place-items-center text-2xl sm:text-3xl">
            <span aria-hidden>{fighter.emblem}</span>
          </div>
        )}

        {/* Top Corner Row: Status Chip (left) & Weakness Hint (right) */}
        {(statusChip || (showWeaknessHint && fighter.alive)) && (
          <div className="pointer-events-none absolute inset-x-0.5 top-0.5 z-10 flex items-start justify-between gap-0.5">
            {statusChip ? (
              <span className="truncate rounded-sm bg-(--arena-well)/92 px-1 py-0.5 text-[9.5px] leading-none font-black text-white shadow sm:px-1.5 sm:text-[11px]">
                {statusChip}
              </span>
            ) : (
              <span />
            )}
            {showWeaknessHint && fighter.alive && (
              <span className="shrink-0 rounded-sm bg-(--arena-gold) px-1 py-0.5 text-[9.5px] leading-none font-black text-(--arena-gold-ink) shadow sm:px-1.5 sm:text-[11px]">
                <span className="sm:hidden">⚡+25%</span>
                <span className="hidden sm:inline">⚡약점+25%</span>
              </span>
            )}
          </div>
        )}

        {/* Bottom Corner Row: Aim/Splash (left) & Ult MAX (right) */}
        {(((isPrimaryAim || isSplashAim) && fighter.alive) || ultReady) && (
          <div className="pointer-events-none absolute inset-x-0.5 bottom-0.5 z-10 flex items-end justify-between gap-0.5">
            {(isPrimaryAim || isSplashAim) && fighter.alive ? (
              <span
                className={cn(
                  "shrink-0 rounded-sm px-1 py-0.5 text-[9.5px] leading-none font-black shadow sm:px-1.5 sm:text-[11px]",
                  isPrimaryAim ? "bg-hot text-hot-foreground" : "bg-warn text-warn-foreground",
                )}
              >
                {isPrimaryAim ? "🎯조준" : "💥범위"}
              </span>
            ) : (
              <span />
            )}
            {ultReady && (
              <span className="shrink-0 rounded-sm bg-(--arena-gold) px-1 py-0.5 text-[9.5px] leading-none font-black text-(--arena-gold-ink) shadow sm:px-1.5 sm:text-[11px]">
                <span className="sm:hidden">🌟MAX</span>
                <span className="hidden sm:inline">🌟 필살 MAX</span>
              </span>
            )}
          </div>
        )}
      </div>

      <strong className="block truncate text-[10px] leading-tight font-black text-(--arena-ink) sm:text-xs">
        {fighter.name}
      </strong>

      {/* Thicker Readable Gauges (EP MAX glows on the bar track, NOT outer border) */}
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
        <div className="text-[10px] font-extrabold text-(--arena-muted) tabular-nums sm:text-[11px]">
          {fighter.alive ? `HP ${fighter.hp}` : "전투불능"}
        </div>
      </div>
    </>
  );

  const tileClass = cn(
    "relative flex w-full min-w-0 flex-col justify-between rounded-xl border p-1.5 text-center transition-all sm:p-2",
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

  if (canTarget) {
    return (
      <button
        type="button"
        onClick={onSelectTarget}
        style={styleVars}
        aria-label={`${fighter.name} 조준 (한 번 더 누르면 스킬 발동)`}
        className={tileClass}
      >
        {inner}
      </button>
    );
  }

  return (
    <div style={styleVars} className={tileClass}>
      {inner}
    </div>
  );
}
