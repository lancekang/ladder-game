"use client";

import { useMemo, useRef, useState } from "react";
import { BookOpen, Film, Search, Shield, Swords, Trophy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  type BattleFighter,
  CLASS_TRIANGLE_SUMMARY,
  DAILY_RANKED_LIMIT,
  DECK_SIZE,
  type DeckCard,
  type DeckSeries,
  buildSparringOpponents,
  formatKstSeasonLabel,
  getArenaSeasonTier,
} from "@/lib/card-battle";
import {
  type SavedUserDeck,
  getKstDateString,
  resolveDeckEntries,
  resolveEquippedAccessories,
  useDeckArena,
} from "@/lib/deck-arena";
import { shortSquadLabel } from "@/lib/roster";
import { cn } from "@/lib/utils";
import { CoworkerDeckPreviewDialog, FighterInspectDialog } from "./arena-inspector-dialogs";
import { BattleStage } from "./battle-stage";
import { CardFilterDropdown } from "./card-filter-dropdown";
import { useBattleController } from "./use-battle-controller";

type FeedFilter = "all" | "mine" | "defense";
type AttackDeckSource = "rep" | "1" | "2" | "3" | "draft";

export function ArenaBattleTab({
  myUserId,
  myDisplayName,
  cardMap,
  seriesMap,
  draftSlots,
  draftAccessoryIds,
  onGoDeckBuilder,
}: {
  myUserId: string;
  myDisplayName: string;
  cardMap: ReadonlyMap<string, DeckCard>;
  seriesMap: ReadonlyMap<string, DeckSeries>;
  draftSlots: (string | null)[];
  draftAccessoryIds: string[];
  onGoDeckBuilder: () => void;
}) {
  const arena = useDeckArena();
  const [previewDeck, setPreviewDeck] = useState<SavedUserDeck | null>(null);
  const [inspectedFighter, setInspectedFighter] = useState<BattleFighter | null>(null);
  const [feedFilter, setFeedFilter] = useState<FeedFilter>("all");
  const [attackSource, setAttackSource] = useState<AttackDeckSource>("rep");
  const defSeenKey = `dfluid-arena-seen-def-${myUserId}`;
  const [lastSeenDefId, setLastSeenDefId] = useState<number | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem(defSeenKey);
      const parsed = raw ? Number(raw) : 0;
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch {
      return 0;
    }
  });
  const feedRef = useRef<HTMLElement>(null);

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

  const myDraftAccessories = useMemo(
    () => resolveEquippedAccessories(draftAccessoryIds, accessoriesMap, arena.myAccessories),
    [draftAccessoryIds, accessoriesMap, arena.myAccessories],
  );

  const hasSavedDeck = mySavedEntries.length === DECK_SIZE;
  const effectiveAttackSource: AttackDeckSource = useMemo(() => {
    if (attackSource === "1" || attackSource === "2" || attackSource === "3") {
      const hasPreset = arena.myPresets.some((p) => String(p.presetSlot) === attackSource && p.slotCardIds.length === DECK_SIZE);
      if (hasPreset) return attackSource;
    }
    if (attackSource === "draft" && myDraftEntries.length === DECK_SIZE) return "draft";
    if (hasSavedDeck) return "rep";
    if (arena.myPresets.length > 0) return String(arena.myPresets[0].presetSlot) as AttackDeckSource;
    return "draft";
  }, [attackSource, arena.myPresets, hasSavedDeck, myDraftEntries.length]);

  const { activeMyEntries, activeMyAccessories, rankedMyEntries, rankedMyAccessories } = useMemo(() => {
    const preset =
      effectiveAttackSource === "1" || effectiveAttackSource === "2" || effectiveAttackSource === "3"
        ? arena.myPresets.find((p) => String(p.presetSlot) === effectiveAttackSource)
        : undefined;
    if (preset) {
      const entries = resolveDeckEntries(preset.slotCardIds, cardMap, arena.myCards);
      const accs = resolveEquippedAccessories(preset.equippedAccessoryIds ?? [], accessoriesMap, arena.myAccessories);
      return {
        activeMyEntries: entries,
        activeMyAccessories: accs,
        rankedMyEntries: entries.length === DECK_SIZE ? entries : mySavedEntries,
        rankedMyAccessories: entries.length === DECK_SIZE ? accs : myEquippedAccessories,
      };
    }
    if (effectiveAttackSource === "draft" && myDraftEntries.length === DECK_SIZE) {
      return {
        activeMyEntries: myDraftEntries,
        activeMyAccessories: myDraftAccessories,
        rankedMyEntries: mySavedEntries,
        rankedMyAccessories: myEquippedAccessories,
      };
    }
    return {
      activeMyEntries: mySavedEntries.length === DECK_SIZE ? mySavedEntries : myDraftEntries,
      activeMyAccessories: mySavedEntries.length === DECK_SIZE ? myEquippedAccessories : myDraftAccessories,
      rankedMyEntries: mySavedEntries,
      rankedMyAccessories: myEquippedAccessories,
    };
  }, [
    effectiveAttackSource,
    arena.myPresets,
    arena.myCards,
    arena.myAccessories,
    cardMap,
    accessoriesMap,
    mySavedEntries,
    myEquippedAccessories,
    myDraftEntries,
    myDraftAccessories,
  ]);

  const attackDeckOptions = useMemo(() => {
    const opts: { value: AttackDeckSource; label: string; badge?: string }[] = [];
    if (arena.myDeck && hasSavedDeck) {
      opts.push({
        value: "rep",
        label: `🛡️ 대표 · ${arena.myDeck.deckName}`,
        badge: arena.myDeck.powerScore.toLocaleString(),
      });
    }
    for (const p of arena.myPresets) {
      opts.push({
        value: String(p.presetSlot) as AttackDeckSource,
        label: `⚔️ 프리셋 ${p.presetSlot} · ${p.deckName}`,
        badge: p.powerScore.toLocaleString(),
      });
    }
    if (myDraftEntries.length === DECK_SIZE) {
      const draftSig = draftSlots.join(",");
      const matchesRep = arena.myDeck?.slotCardIds.join(",") === draftSig;
      if (!matchesRep || opts.length === 0) {
        opts.push({ value: "draft", label: "✏️ 편집 중인 덱 (모의전)" });
      }
    }
    return opts;
  }, [arena.myDeck, arena.myPresets, hasSavedDeck, myDraftEntries.length, draftSlots]);

  const unreadDefenses = useMemo(() => {
    if (lastSeenDefId === null) return [];
    return arena.recentBattles.filter((b) => b.defenderId === myUserId && b.id > lastSeenDefId);
  }, [arena.recentBattles, myUserId, lastSeenDefId]);

  const acknowledgeDefenses = (focusFeed: boolean) => {
    const maxId = arena.recentBattles
      .filter((b) => b.defenderId === myUserId)
      .reduce((mx, b) => Math.max(mx, b.id), lastSeenDefId ?? 0);
    setLastSeenDefId(maxId);
    try {
      window.localStorage.setItem(defSeenKey, String(maxId));
    } catch {
      // Ignore storage quota / privacy mode failures.
    }
    if (focusFeed) {
      setFeedFilter("defense");
      feedRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  };

  const rankedLeft = Math.max(0, DAILY_RANKED_LIMIT - arena.rankedUsedToday);

  const kstDate = getKstDateString();
  const seasonLabel = formatKstSeasonLabel(kstDate);
  const myTier = getArenaSeasonTier(arena.myStats.rating);

  const { stageRef, ...ctrl } = useBattleController({
    myDisplayName,
    cardMap,
    seriesMap,
    accessoriesMap,
    hasSavedDeck,
    rankedLeft,
    onGoDeckBuilder,
  });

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

  const filteredBattles = useMemo(() => {
    return arena.recentBattles.filter((b) => {
      if (feedFilter === "mine") return b.attackerId === myUserId || b.defenderId === myUserId;
      if (feedFilter === "defense") return b.defenderId === myUserId;
      return true;
    });
  }, [arena.recentBattles, feedFilter, myUserId]);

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
    ctrl.startNewBattle(
      {
        defenderId: deck.userId,
        defenderName: deck.displayName,
        defenderEntries: entries,
        defenderAccessories: defAccessories,
        isRanked,
        recordsProgress: true,
      },
      isRanked ? rankedMyEntries : activeMyEntries,
      isRanked ? rankedMyAccessories : activeMyAccessories,
    );
  };

  return (
    <div className="space-y-4">
      {/* Unread Defense Result Banner */}
      {unreadDefenses.length > 0 && (
        <section
          aria-label="부재중 방어 결과 알림"
          className="ink-box flex flex-wrap items-center justify-between gap-3 rounded-2xl border-primary-line bg-primary-soft p-3.5"
        >
          <div className="text-sm font-black text-foreground tabular-nums">
            🛡️ 부재중 방어 결과 <strong>{unreadDefenses.length}건</strong>{" "}
            <span className="text-[0.8125rem] font-bold text-subtle">
              (방어 성공 {unreadDefenses.filter((b) => !b.attackerWon).length}승 · 패배{" "}
              {unreadDefenses.filter((b) => b.attackerWon).length}패)
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="default"
              className="min-h-10 font-bold"
              onClick={() => acknowledgeDefenses(true)}
            >
              배틀 피드 확인
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="min-h-10 bg-field font-bold"
              onClick={() => acknowledgeDefenses(false)}
            >
              닫기
            </Button>
          </div>
        </section>
      )}

      {/* Arena Header Summary with Monthly Season & Tier Badge */}
      <section className="ink-box space-y-2.5 rounded-2xl bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-black md:text-lg">
                🏟️ 사내 비동기 올스타 아레나{" "}
                <span className="text-primary tabular-nums">{arena.myStats.rating} RP</span>
              </h2>
              <span className={cn("rounded-sm border px-2 py-0.5 text-xs font-black", myTier.badgeClass)}>
                {myTier.emoji} {myTier.label}
              </span>
              <span className="rounded-sm border border-border bg-well px-2 py-0.5 text-xs font-bold text-subtle">
                {seasonLabel}
              </span>
            </div>
            <p className="text-[0.8125rem] text-subtle tabular-nums sm:text-sm">
              공식 공격 {arena.myStats.wins}승 {arena.myStats.losses}패 · 방어 {arena.myStats.defenseWins}승{" "}
              {arena.myStats.defenseLosses}패 · 오늘 남은 공식 도전{" "}
              <strong className="text-foreground">
                {rankedLeft} / {DAILY_RANKED_LIMIT}회
              </strong>
            </p>
          </div>
          {attackDeckOptions.length > 0 ? (
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <CardFilterDropdown
                label="출전 공격 덱"
                value={effectiveAttackSource}
                defaultValue="rep"
                contentClassName="min-w-64"
                options={attackDeckOptions}
                onChange={(v) => setAttackSource(v)}
              />
              {!hasSavedDeck && (
                <Button type="button" variant="cta" className="min-h-10 font-bold" onClick={onGoDeckBuilder}>
                  ⚔️ 방어 덱 등록
                </Button>
              )}
            </div>
          ) : (
            !hasSavedDeck && (
              <Button type="button" variant="cta" className="min-h-10 font-bold" onClick={onGoDeckBuilder}>
                ⚔️ 내 방어·대표 덱 등록하기
              </Button>
            )
          )}
        </div>

        <details className="rounded-xl border border-border bg-well px-3.5 py-2.5 text-[0.8125rem] sm:text-sm">
          <summary className="flex cursor-pointer items-center gap-1.5 font-extrabold text-foreground">
            <BookOpen className="size-3.5 text-primary" aria-hidden />
            전투 규칙 · 상성 · 상태효과 가이드 보기
          </summary>
          <div className="mt-2.5 grid gap-2.5 border-t border-border pt-2.5 leading-relaxed text-subtle sm:grid-cols-3">
            <div>
              <strong className="block text-foreground">1. 전술 SP &amp; 필살기 EP</strong>
              <strong>일반 공격(+1 SP · +28 EP)</strong>으로 포인트를 모으고, 결정적 순간에{" "}
              <strong>클래스 전술기(-1 SP · +36 EP)</strong>와 <strong>고유 필살기(100 EP)</strong>를 터뜨리세요!
            </div>
            <div>
              <strong className="block text-foreground">2. 클래스 3각 상성 (+25% 피해)</strong>
              <strong>{CLASS_TRIANGLE_SUMMARY}</strong> 순서로 약점을 찌릅니다. 전투 중 카드를 누르면 실시간 스탯을 볼 수 있어요.
            </div>
            <div>
              <strong className="block text-foreground">3. 주요 상태 태그 뜻</strong>
              <strong>도발</strong>: 단일 공격 흡수 · <strong>반격태세</strong>: 회피↑ + 100% 반격 · <strong>배리어</strong>: 직격 무효 ·{" "}
              <strong>취약</strong>: 받는 피해 +25% · <strong>봉인</strong>: 전술기·필살기 잠금.
            </div>
          </div>
        </details>
      </section>

      {/* Active 5v5 Battle / Replay Stage */}
      <BattleStage
        ctrl={ctrl}
        stageRef={stageRef}
        seriesMap={seriesMap}
        artUrls={arena.artUrls}
        onInspectFighter={(f) => setInspectedFighter(f)}
      />

      {/* Lobby */}
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <section aria-label="사내 동료 대표 덱 도전" className="ink-box space-y-3 rounded-2xl bg-card p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-base font-black">⚔️ 사내 동료 대표 덱 ({arena.coworkerDecks.length}명 등록됨)</h3>
              <span className="text-[0.8125rem] text-subtle sm:text-sm">상대가 오프라인이어도 저장된 방어 덱과 턴제 수싸움을 벌여요</span>
            </div>

            {arena.coworkerDecks.length === 0 ? (
              <p className="rounded-xl bg-well p-4 text-center text-[0.8125rem] text-subtle sm:text-sm">
                아직 등록된 동료 대표 덱이 없어요! 내가 먼저 1호 대표 덱을 등록하고 아래 스파링 트레이너와 맞붙어 보세요.
              </p>
            ) : (
              <div className="space-y-2.5">
                {arena.coworkerDecks.map((d, rankIdx) => {
                  const isMe = d.userId === myUserId;
                  const tier = getArenaSeasonTier(d.rating);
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
                          <strong className="text-sm font-black text-foreground sm:text-base">{d.displayName}</strong>
                          <span className={cn("rounded-sm border px-1.5 py-0.5 text-xs font-black", tier.badgeClass)}>
                            {tier.emoji} {tier.label}
                          </span>
                          {d.squadName && (
                            <span className="rounded-sm bg-secondary px-1.5 py-0.5 text-xs font-extrabold text-secondary-foreground">
                              {shortSquadLabel(d.squadName)}
                            </span>
                          )}
                          <span className="rounded-sm border border-control bg-well px-1.5 py-0.5 text-xs font-black text-primary tabular-nums">
                            {d.rating} RP
                          </span>
                          <span className="text-xs text-subtle tabular-nums">
                            · {d.deckName} ({d.totalCost}코 · 전투력 {d.powerScore.toLocaleString()})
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
                                className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-0.5 text-xs font-bold"
                              >
                                <span aria-hidden>{c.emblem}</span>
                                <span>{c.name}</span>
                                <span className="text-xs text-subtle tabular-nums">★{prog?.stars ?? 1}</span>
                              </span>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="min-h-10 bg-card font-bold"
                          onClick={() => setPreviewDeck(d)}
                        >
                          <Search className="size-3.5" aria-hidden />
                          덱 상세
                        </Button>
                        {isMe ? (
                          <span className="inline-flex min-h-10 items-center rounded-lg border border-primary-line bg-card px-3 text-xs font-extrabold text-primary">
                            내 방어 덱
                          </span>
                        ) : (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="default"
                              className="min-h-10 font-bold"
                              disabled={ctrl.savingResult || !hasSavedDeck || rankedLeft <= 0}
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
                              disabled={ctrl.savingResult}
                              onClick={() => challengeCoworker(d, false)}
                            >
                              모의전
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section aria-label="스파링 트레이너" className="ink-box space-y-3 rounded-2xl bg-card p-4">
            <div>
              <h3 className="text-base font-black">🤖 상시 스파링 트레이너</h3>
              <p className="text-[0.8125rem] text-subtle sm:text-sm">
                입문·숙련 봇은 피드/미션에 반영되지 않는 순수 전략 연습 전용입니다. 정예 15코스트 <strong>올스타 그랜드마스터</strong>만 미션에 인정돼요.
              </p>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-3">
              {sparringBots.map((bot) => (
                <div key={bot.id} className="flex flex-col justify-between gap-2.5 rounded-xl border border-border bg-field p-3">
                  <div className="space-y-1">
                    <span
                      className={cn(
                        "rounded-sm px-1.5 py-0.5 text-xs font-extrabold",
                        bot.recordsProgress
                          ? "bg-primary-soft text-primary"
                          : "bg-secondary text-secondary-foreground",
                      )}
                    >
                      {bot.badge} · {bot.totalCost}코스트
                    </span>
                    <h4 className="text-sm font-black">{bot.name}</h4>
                    <p className="text-[0.8125rem] leading-relaxed text-subtle">{bot.description}</p>
                    <div className="flex flex-wrap gap-1 pt-1">
                      {bot.slots.map((s) => (
                        <span
                          key={s.card.id}
                          title={s.card.name}
                          className="rounded-sm bg-well px-1.5 py-0.5 text-xs font-bold"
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
                    disabled={ctrl.savingResult}
                    onClick={() =>
                      ctrl.startNewBattle(
                        {
                          defenderId: null,
                          defenderName: bot.name,
                          defenderEntries: bot.slots,
                          defenderAccessories: [],
                          isRanked: false,
                          recordsProgress: bot.recordsProgress,
                        },
                        activeMyEntries,
                        activeMyAccessories,
                      )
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
              <p className="text-[0.8125rem] text-subtle sm:text-sm">스쿼드 소속 구성원이 대표 덱을 등록하면 스쿼드별 평균 레이팅이 집계돼요.</p>
            ) : (
              <ol className="space-y-2 text-[0.8125rem] tabular-nums sm:text-sm">
                {squadStandings.map((sq, i) => (
                  <li key={sq.name} className="flex items-center justify-between rounded-xl bg-well px-3 py-2">
                    <div>
                      <strong className="font-black">
                        {i < 3 ? ["🥇", "🥈", "🥉"][i] : `${i + 1}위`} {sq.name}
                      </strong>
                      <span className="ml-1.5 text-xs text-subtle">({sq.members}명 참전)</span>
                    </div>
                    <strong className="text-primary">{sq.avgRating} RP</strong>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section ref={feedRef} aria-label="최근 아레나 전황" className="ink-box space-y-2.5 rounded-2xl bg-card p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Shield className="size-4 text-primary" aria-hidden />
                <h3 className="text-sm font-black">사내 배틀 피드</h3>
              </div>
              <div className="flex gap-1" role="group" aria-label="배틀 피드 필터">
                {(
                  [
                    ["all", "전체"],
                    ["mine", "내 전적"],
                    ["defense", "방어"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={feedFilter === id}
                    onClick={() => setFeedFilter(id)}
                    className={cn(
                      "min-h-10 rounded-md border px-2.5 text-xs font-bold transition-colors",
                      feedFilter === id
                        ? "border-ink bg-primary text-primary-foreground"
                        : "border-control bg-field text-subtle hover:text-foreground",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {filteredBattles.length === 0 ? (
              <p className="rounded-xl bg-well p-4 text-center text-[0.8125rem] text-subtle sm:text-sm">
                {feedFilter === "defense"
                  ? "아직 다른 동료에게 도전받은 방어 기록이 없어요."
                  : feedFilter === "mine"
                    ? "아직 기록된 동료 대결이 없어요."
                    : "아직 동료 간 대결 기록이 없어요. 첫 승전보를 올려 보세요!"}
              </p>
            ) : (
              <ul className="max-h-96 space-y-2 overflow-y-auto pr-1 text-[0.8125rem] sm:text-sm">
                {filteredBattles.slice(0, 15).map((b) => {
                  const isMyDefense = b.defenderId === myUserId;
                  return (
                    <li
                      key={b.id}
                      className={cn(
                        "space-y-1.5 rounded-xl border p-2.5",
                        isMyDefense ? "border-primary-line bg-primary-soft/50" : "border-border bg-field",
                      )}
                    >
                      <div className="flex items-center justify-between gap-1 font-extrabold">
                        <span className="truncate">
                          {isMyDefense ? "🛡️ " : ""}
                          {b.attackerName} vs {b.defenderName}
                        </span>
                        <span className={cn("shrink-0 text-xs", b.attackerWon ? "text-success" : "text-danger")}>
                          {b.attackerWon ? "공격 승" : "방어 승"}
                          {b.isRanked && b.ratingDelta !== 0
                            ? ` (${b.ratingDelta > 0 ? `+${b.ratingDelta}` : b.ratingDelta})`
                            : ""}
                        </span>
                      </div>
                      {b.summary && <p className="text-[0.8125rem] text-subtle">{b.summary}</p>}
                      {b.battleReplay && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="min-h-10 w-full bg-card text-xs font-bold"
                          onClick={() => ctrl.startReplay(b.battleReplay!, b.isRanked, b.ratingDelta)}
                        >
                          <Film className="size-3.5" aria-hidden />
                          리플레이 보기
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>

      {/* Pre-battle Coworker Deck Inspector */}
      <CoworkerDeckPreviewDialog
        deck={previewDeck}
        myEntries={activeMyEntries}
        cardMap={cardMap}
        seriesMap={seriesMap}
        accessoriesMap={accessoriesMap}
        cardProgress={previewDeck ? arena.coworkerCardProgress[previewDeck.userId] : undefined}
        accessoryProgress={previewDeck ? arena.coworkerAccessoryProgress[previewDeck.userId] : undefined}
        artUrls={arena.artUrls}
        isMe={previewDeck?.userId === myUserId}
        canRanked={hasSavedDeck && rankedLeft > 0}
        disabled={ctrl.savingResult}
        onClose={() => setPreviewDeck(null)}
        onChallengeRanked={(d) => challengeCoworker(d, true)}
        onChallengeFriendly={(d) => challengeCoworker(d, false)}
      />

      {/* In-battle Live Fighter Inspector */}
      <FighterInspectDialog
        fighter={inspectedFighter}
        series={inspectedFighter ? seriesMap.get(inspectedFighter.seriesId) : undefined}
        artUrl={inspectedFighter?.imagePath ? arena.artUrls[inspectedFighter.imagePath] : undefined}
        onClose={() => setInspectedFighter(null)}
      />
    </div>
  );
}
