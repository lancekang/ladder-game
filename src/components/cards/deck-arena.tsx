"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, HelpCircle, Lock, LogIn, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollStrip } from "@/components/ui/scroll-strip";
import { openAuthDialog, useAuth } from "@/lib/auth";
import { CRAFT_SHARD_COST, DECK_SIZE, type DeckCard, countSynthesizableBatches } from "@/lib/card-battle";
import { loadDeckArenaData, useDeckArena } from "@/lib/deck-arena";
import { cn } from "@/lib/utils";
import { CardDetailDialog } from "./allstar-card";
import type { OwnershipFilter } from "./codex-tab";
import { buildMissionList } from "./mission-utils";
import { PackShopTab } from "./pack-shop-tab";
import { ShardGuideDialog } from "./shard-guide-dialog";

const TabSkeleton = () => (
  <div className="space-y-3" aria-busy="true">
    <div className="ink-box h-32 animate-pulse rounded-2xl bg-card" />
    <div className="ink-box h-80 animate-pulse rounded-2xl bg-card" />
  </div>
);

const MissionsAttendanceTab = dynamic(
  () => import("./missions-attendance-tab").then((m) => m.MissionsAttendanceTab),
  { ssr: false, loading: TabSkeleton },
);
const DeckBuilderTab = dynamic(
  () => import("./deck-builder-tab").then((m) => m.DeckBuilderTab),
  { ssr: false, loading: TabSkeleton },
);
const ArenaBattleTab = dynamic(
  () => import("./arena-battle-tab").then((m) => m.ArenaBattleTab),
  { ssr: false, loading: TabSkeleton },
);
const CodexTab = dynamic(
  () => import("./codex-tab").then((m) => m.CodexTab),
  { ssr: false, loading: TabSkeleton },
);
const CardSynthesisTab = dynamic(
  () => import("./card-synthesis-tab").then((m) => m.CardSynthesisTab),
  { ssr: false, loading: TabSkeleton },
);

type ArenaTabId = "packs" | "missions" | "deck" | "synthesis" | "arena" | "codex";

export default function DeckArena() {
  const auth = useAuth();
  const arena = useDeckArena();
  const [tab, setTab] = useState<ArenaTabId>("packs");
  const [inspectedCardId, setInspectedCardId] = useState<string | null>(null);
  const [shardGuideOpen, setShardGuideOpen] = useState(false);
  const [codexOwnerFilter, setCodexOwnerFilter] = useState<OwnershipFilter>("all");
  const [draftSlots, setDraftSlots] = useState<(string | null)[]>([null, null, null, null, null]);
  const [draftAccessoryIds, setDraftAccessoryIds] = useState<string[]>([]);
  const [deckName, setDeckName] = useState("대표 올스타 덱");
  const hydratedDeckRef = useRef<string | null>(null);
  const tabBaseId = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (auth.isAuthenticated) {
      void loadDeckArenaData();
    }
  }, [auth.isAuthenticated]);

  useEffect(() => {
    if (!arena.myDeck) return;
    const sig = `${arena.myDeck.slotCardIds.join(",")}|${arena.myDeck.equippedAccessoryIds.join(",")}`;
    if (hydratedDeckRef.current !== sig) {
      hydratedDeckRef.current = sig;
      setDraftSlots(arena.myDeck.slotCardIds.slice(0, DECK_SIZE));
      setDraftAccessoryIds(arena.myDeck.equippedAccessoryIds.slice(0, 2));
      setDeckName(arena.myDeck.deckName);
    }
  }, [arena.myDeck]);

  const seriesMap = useMemo(() => new Map(arena.series.map((s) => [s.id, s])), [arena.series]);
  const cardMap = useMemo(() => new Map(arena.cards.map((c) => [c.id, c])), [arena.cards]);
  const craftableCount = useMemo(
    () =>
      arena.cards.filter(
        (c) => (arena.myCards[c.id]?.stars ?? 0) < 5 && arena.myStats.shards >= CRAFT_SHARD_COST[c.rarity],
      ).length,
    [arena.cards, arena.myCards, arena.myStats.shards],
  );
  const protectedIds = useMemo(() => {
    const set = new Set<string>();
    for (const id of arena.myDeck?.slotCardIds ?? []) set.add(id);
    for (const p of arena.myPresets) {
      for (const id of p.slotCardIds) set.add(id);
    }
    return set;
  }, [arena.myDeck, arena.myPresets]);
  const synthesizableBatches = useMemo(
    () => countSynthesizableBatches(arena.cards, arena.myCards, { protectedIds }),
    [arena.cards, arena.myCards, protectedIds],
  );

  if (auth.status === "loading") {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="ink-box h-28 animate-pulse rounded-2xl bg-card" />
        <div className="ink-box h-96 animate-pulse rounded-2xl bg-card" />
      </div>
    );
  }

  if (!auth.isAuthenticated || !auth.profile) {
    return (
      <section className="ink-box mx-auto max-w-lg space-y-4 rounded-2xl bg-card p-6 text-center">
        <div className="mx-auto grid size-12 place-items-center rounded-full border border-primary-line bg-secondary text-primary">
          <Lock className="size-5" aria-hidden />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-lg font-black md:text-xl">🃏 사내 전용 올스타 덱 아레나</h1>
          <p className="text-sm leading-relaxed text-subtle">
            출석과 미니게임으로 1,100종의 올스타 카드를 수집하고 5인 대표 덱으로 사내 동료와 턴제 수싸움을 벌이는 공간입니다.{" "}
            <strong>@dfluid.kr</strong> 사내 메일 로그인 후 입장할 수 있어요.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2.5 pt-1">
          <Button
            type="button"
            variant="default"
            className="min-h-11 px-5 font-bold"
            onClick={() => openAuthDialog("사내 메일로 로그인하고 올스타 덱 아레나에 입장해 보세요.")}
          >
            <LogIn className="size-4" aria-hidden />
            사내 메일 로그인
          </Button>
          <Button asChild variant="outline" className="min-h-11 bg-field px-4 font-bold">
            <Link href="/" prefetch={false}>
              홈으로 돌아가기
            </Link>
          </Button>
        </div>
      </section>
    );
  }

  const readyPacksCount =
    (!arena.myStats.starterClaimed ? 1 : 0) +
    (!arena.claimedToday.includes("daily_checkin") ? 1 : 0) +
    (!arena.claimedToday.includes("arcade_play_1") && arena.todayScoreRuns >= 1 ? 1 : 0) +
    (!arena.claimedToday.includes("arcade_play_2") && arena.todayDistinctScoreGames >= 2 ? 1 : 0) +
    arena.myStats.packTickets +
    arena.myStats.premiumTickets;

  const { claimableCount: missionClaimableCount } = buildMissionList(arena);
  const ownedCount = Object.keys(arena.myCards).length;

  const tabs: { id: ArenaTabId; label: string; emoji: string; badge?: string }[] = [
    {
      id: "packs",
      emoji: "🎁",
      label: "팩 개봉소",
      badge: readyPacksCount > 0 ? `${readyPacksCount}` : undefined,
    },
    {
      id: "missions",
      emoji: "🎯",
      label: "출석 · 미션",
      badge:
        missionClaimableCount + arena.myStats.accessoryBoxes > 0
          ? `${missionClaimableCount + arena.myStats.accessoryBoxes}`
          : undefined,
    },
    {
      id: "deck",
      emoji: "⚔️",
      label: "덱 편성",
      badge: arena.myDeck ? `${arena.myDeck.totalCost}코` : "미등록",
    },
    {
      id: "synthesis",
      emoji: "⚗️",
      label: "카드 합성",
      badge: synthesizableBatches > 0 ? `${synthesizableBatches}` : undefined,
    },
    {
      id: "arena",
      emoji: "🏟️",
      label: "비동기 아레나",
      badge: `${arena.myStats.rating} RP`,
    },
    {
      id: "codex",
      emoji: "📖",
      label: "올스타 도감",
      badge: `${ownedCount}/${arena.cards.length || 1100}`,
    },
  ];

  const selectTabAt = (idx: number) => {
    const item = tabs[idx];
    if (!item) return;
    setTab(item.id);
    const el = tabRefs.current[idx];
    if (el) {
      el.focus();
      el.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  };

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    const last = tabs.length - 1;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      selectTabAt(idx === last ? 0 : idx + 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      selectTabAt(idx === 0 ? last : idx - 1);
    } else if (e.key === "Home") {
      e.preventDefault();
      selectTabAt(0);
    } else if (e.key === "End") {
      e.preventDefault();
      selectTabAt(last);
    }
  };

  const inspectedCard = inspectedCardId ? (cardMap.get(inspectedCardId) ?? null) : null;

  const handlePickFromModal = (card: DeckCard) => {
    const existing = draftSlots.indexOf(card.id);
    if (existing >= 0) {
      setDraftSlots((prev) => prev.map((id, i) => (i === existing ? null : id)));
      return;
    }
    const emptyIdx = draftSlots.findIndex((x) => x === null);
    if (emptyIdx >= 0) {
      setDraftSlots((prev) => prev.map((id, i) => (i === emptyIdx ? card.id : id)));
    }
    setTab("deck");
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link
            href="/"
            prefetch={false}
            aria-label="홈으로"
            className="grid size-11 shrink-0 place-items-center rounded-lg border border-control bg-card md:hidden"
          >
            <ArrowLeft size={20} />
          </Link>
          <div>
            <h1 className="text-base font-black tracking-tight md:text-2xl">🃏 올스타 덱 아레나</h1>
            <p className="text-[0.8125rem] text-subtle sm:text-sm">
              {arena.series.length || 30}개 세계관 · {(arena.cards.length || 1100).toLocaleString()}장 캐릭터 수집형 5:5 턴제 아레나 ({auth.profile.displayName} 님)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(arena.myStats.packTickets > 0 || arena.myStats.premiumTickets > 0) && (
            <button
              type="button"
              onClick={() => setTab("packs")}
              className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-warn-line bg-warn-soft px-2.5 py-1 text-xs font-black text-warn-ink tabular-nums sm:text-sm"
            >
              🎫 {arena.myStats.packTickets}
              {arena.myStats.premiumTickets > 0 ? ` · ✨${arena.myStats.premiumTickets}` : ""}
            </button>
          )}
          {arena.myStats.accessoryBoxes > 0 && (
            <button
              type="button"
              onClick={() => setTab("missions")}
              className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-primary-line bg-primary-soft px-2.5 py-1 text-xs font-black text-primary tabular-nums sm:text-sm"
            >
              💍 {arena.myStats.accessoryBoxes}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShardGuideOpen(true)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-primary-line bg-secondary px-3 py-1.5 text-xs font-black text-secondary-foreground tabular-nums transition-colors hover:bg-primary-soft sm:text-sm"
          >
            <span>🧩 파편 {arena.myStats.shards.toLocaleString()}</span>
            <span className="inline-flex items-center gap-0.5 rounded-sm bg-field px-1.5 py-0.5 text-xs font-extrabold text-subtle">
              <HelpCircle className="size-3.5" aria-hidden />
              가이드
            </span>
          </button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-10 bg-card font-bold"
            disabled={arena.status === "loading"}
            onClick={() => void loadDeckArenaData(true, false)}
          >
            <RefreshCw className={cn("size-3.5", arena.status === "loading" && "animate-spin")} aria-hidden />
            새로고침
          </Button>
        </div>
      </div>

      {/* Accessible Single-Row Horizontal Tablist */}
      <ScrollStrip
        role="tablist"
        ariaLabel="올스타 덱 아레나 메뉴"
        scrollerClassName="gap-1.5 pb-0.5"
      >
        {tabs.map((t, idx) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              id={`${tabBaseId}-tab-${t.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              tabIndex={active ? 0 : -1}
              onClick={() => setTab(t.id)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              className={cn(
                "relative inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border-[1.5px] px-3.5 text-sm font-extrabold whitespace-nowrap transition-colors",
                active
                  ? "border-ink bg-primary-soft text-foreground after:pointer-events-none after:absolute after:inset-x-2 after:bottom-0 after:border-b-[3px] after:border-primary after:content-['']"
                  : "border-control bg-card text-foreground hover:bg-muted",
              )}
            >
              <span aria-hidden>{t.emoji}</span>
              <span>{t.label}</span>
              {t.badge && (
                <span
                  className={cn(
                    "rounded-sm px-1.5 py-0.5 text-xs leading-none font-black tabular-nums",
                    (t.id === "packs" && readyPacksCount > 0) ||
                      (t.id === "missions" && missionClaimableCount + arena.myStats.accessoryBoxes > 0)
                      ? "bg-hot text-hot-foreground"
                      : "bg-secondary text-secondary-foreground",
                  )}
                >
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </ScrollStrip>

      {/* Loading / Error / Active Panel */}
      {arena.status === "loading" && arena.cards.length === 0 ? (
        <TabSkeleton />
      ) : arena.status === "error" ? (
        <div className="ink-box space-y-3 rounded-2xl bg-danger-soft p-5 text-center">
          <p className="text-sm font-bold text-danger">{arena.errorMessage}</p>
          <Button type="button" variant="outline" onClick={() => void loadDeckArenaData(true, true)}>
            다시 시도
          </Button>
        </div>
      ) : (
        <div role="tabpanel" aria-labelledby={`${tabBaseId}-tab-${tab}`}>
          {tab === "packs" && (
            <PackShopTab
              cardMap={cardMap}
              seriesMap={seriesMap}
              craftableCount={craftableCount}
              onInspectCard={(c) => setInspectedCardId(c.id)}
              onGoDeckBuilder={() => setTab("deck")}
              onGoMissions={() => setTab("missions")}
              onOpenShardGuide={() => setShardGuideOpen(true)}
              onGoCraftableCodex={() => {
                setCodexOwnerFilter("craftable");
                setTab("codex");
              }}
            />
          )}
          {tab === "missions" && (
            <MissionsAttendanceTab
              onGoArena={() => setTab("arena")}
              onGoPacks={() => setTab("packs")}
              onGoDeckBuilder={() => setTab("deck")}
            />
          )}
          {tab === "deck" && (
            <DeckBuilderTab
              cardMap={cardMap}
              seriesMap={seriesMap}
              slots={draftSlots}
              setSlots={setDraftSlots}
              draftAccessoryIds={draftAccessoryIds}
              setDraftAccessoryIds={setDraftAccessoryIds}
              deckName={deckName}
              setDeckName={setDeckName}
              onInspectCard={(c) => setInspectedCardId(c.id)}
              onGoPackShop={() => setTab("packs")}
            />
          )}
          {tab === "synthesis" && (
            <CardSynthesisTab
              cardMap={cardMap}
              seriesMap={seriesMap}
              onInspectCard={(c) => setInspectedCardId(c.id)}
              onGoPackShop={() => setTab("packs")}
            />
          )}
          {tab === "arena" && (
            <ArenaBattleTab
              myUserId={auth.profile.userId}
              myDisplayName={auth.profile.displayName}
              cardMap={cardMap}
              seriesMap={seriesMap}
              draftSlots={draftSlots}
              draftAccessoryIds={draftAccessoryIds}
              onGoDeckBuilder={() => setTab("deck")}
            />
          )}
          {tab === "codex" && (
            <CodexTab
              seriesMap={seriesMap}
              onInspectCard={(c) => setInspectedCardId(c.id)}
              ownerFilter={codexOwnerFilter}
              onChangeOwnerFilter={setCodexOwnerFilter}
              craftableCount={craftableCount}
              onOpenShardGuide={() => setShardGuideOpen(true)}
            />
          )}
        </div>
      )}

      <CardDetailDialog
        card={inspectedCard}
        series={inspectedCard ? seriesMap.get(inspectedCard.seriesId) : undefined}
        progress={inspectedCard ? arena.myCards[inspectedCard.id] : undefined}
        artUrl={inspectedCard?.imagePath ? arena.artUrls[inspectedCard.imagePath] : undefined}
        shards={arena.myStats.shards}
        isMaster={auth.isMaster}
        allCards={arena.cards}
        ownedMap={arena.myCards}
        onInspectSibling={(id) => setInspectedCardId(id)}
        inDeck={inspectedCard ? draftSlots.includes(inspectedCard.id) : false}
        onPickForDeck={handlePickFromModal}
        onClose={() => setInspectedCardId(null)}
      />

      <ShardGuideDialog
        open={shardGuideOpen}
        shards={arena.myStats.shards}
        craftableCount={craftableCount}
        onClose={() => setShardGuideOpen(false)}
        onGoPackShop={() => setTab("packs")}
        onGoCraftableCodex={() => {
          setCodexOwnerFilter("craftable");
          setTab("codex");
        }}
      />
    </div>
  );
}
