"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  CLASS_META,
  CRAFT_SHARD_COST,
  type CardClass,
  type CardRarity,
  type DeckCard,
  type DeckSeries,
  RARITY_ORDER,
  formatAccessoryBonus,
} from "@/lib/card-battle";
import { useDeckArena } from "@/lib/deck-arena";
import { cn } from "@/lib/utils";
import { AllStarCard } from "./allstar-card";
import { CardFilterDropdown } from "./card-filter-dropdown";
import styles from "./deck-card.module.css";

export type OwnershipFilter = "all" | "owned" | "missing" | "craftable";
export type CodexSortMode = "default" | "rarity" | "atk" | "spd" | "stars" | "recent";

const SORT_OPTIONS: readonly { id: CodexSortMode; label: string }[] = [
  { id: "default", label: "세계관순" },
  { id: "rarity", label: "등급·코스트순" },
  { id: "atk", label: "공격력순" },
  { id: "spd", label: "속도순" },
  { id: "stars", label: "성급순" },
  { id: "recent", label: "최근 획득순" },
];

export function CodexTab({
  seriesMap,
  onInspectCard,
  ownerFilter,
  onChangeOwnerFilter,
  craftableCount,
  onOpenShardGuide,
}: {
  seriesMap: ReadonlyMap<string, DeckSeries>;
  onInspectCard: (card: DeckCard) => void;
  ownerFilter: OwnershipFilter;
  onChangeOwnerFilter: (next: OwnershipFilter) => void;
  craftableCount: number;
  onOpenShardGuide: () => void;
}) {
  const arena = useDeckArena();
  const [seriesFilter, setSeriesFilter] = useState<string>("all");
  const [classFilter, setClassFilter] = useState<CardClass | "all">("all");
  const [rarityFilter, setRarityFilter] = useState<CardRarity | "all">("all");
  const [traitFilter, setTraitFilter] = useState<"all" | "form" | "partner">("all");
  const [sortMode, setSortMode] = useState<CodexSortMode>("default");
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [codexView, setCodexView] = useState<"cards" | "accessories">("cards");
  const [visibleLimit, setVisibleLimit] = useState(60);

  const resetPaging = () => setVisibleLimit(60);

  const hasCardFilters =
    query.trim().length > 0 ||
    seriesFilter !== "all" ||
    classFilter !== "all" ||
    rarityFilter !== "all" ||
    traitFilter !== "all" ||
    ownerFilter !== "all" ||
    sortMode !== "default";
  const hasAccFilters = query.trim().length > 0 || ownerFilter === "owned" || ownerFilter === "missing";
  const hasActiveFilters = codexView === "cards" ? hasCardFilters : hasAccFilters;

  const resetAllFilters = () => {
    setQuery("");
    setSeriesFilter("all");
    setClassFilter("all");
    setRarityFilter("all");
    setTraitFilter("all");
    setSortMode("default");
    onChangeOwnerFilter("all");
    resetPaging();
  };

  // Single O(N) pass to precompute world totals & owned counts across 30 worlds
  const { totalCount, ownedCount, foilCount, worldStats } = useMemo(() => {
    const stats = new Map<string, { total: number; owned: number }>();
    for (const c of arena.cards) {
      const cur = stats.get(c.seriesId) ?? { total: 0, owned: 0 };
      cur.total += 1;
      if (arena.myCards[c.id]) cur.owned += 1;
      stats.set(c.seriesId, cur);
    }
    let foils = 0;
    const ownedKeys = Object.keys(arena.myCards);
    for (const k of ownedKeys) {
      if (arena.myCards[k].hasFoil) foils += 1;
    }
    return {
      totalCount: arena.cards.length,
      ownedCount: ownedKeys.length,
      foilCount: foils,
      worldStats: stats,
    };
  }, [arena.cards, arena.myCards]);

  const pct = totalCount > 0 ? Math.round((ownedCount / totalCount) * 100) : 0;

  const filteredAccessories = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    return arena.accessories.filter((acc) => {
      const prog = arena.myAccessories[acc.id];
      if (ownerFilter === "owned" && !prog) return false;
      if (ownerFilter === "missing" && prog) return false;
      if (q) {
        const hit =
          acc.name.toLowerCase().includes(q) ||
          acc.title.toLowerCase().includes(q) ||
          acc.rarity.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [arena.accessories, arena.myAccessories, ownerFilter, deferredQuery]);

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    const list = arena.cards.filter((card) => {
      if (seriesFilter !== "all" && card.seriesId !== seriesFilter) return false;
      if (classFilter !== "all" && !card.classes.includes(classFilter)) return false;
      if (rarityFilter !== "all" && card.rarity !== rarityFilter) return false;
      if (traitFilter === "form" && !card.formTag) return false;
      if (traitFilter === "partner" && (card.partnerKeys?.length ?? 0) === 0) return false;

      const prog = arena.myCards[card.id];
      if (ownerFilter === "owned" && !prog) return false;
      if (ownerFilter === "missing" && prog) return false;
      if (ownerFilter === "craftable") {
        const stars = prog?.stars ?? 0;
        if (stars >= 5 || arena.myStats.shards < CRAFT_SHARD_COST[card.rarity]) return false;
      }

      if (q) {
        const sName = seriesMap.get(card.seriesId)?.name.toLowerCase() ?? "";
        const hit =
          card.name.toLowerCase().includes(q) ||
          card.title.toLowerCase().includes(q) ||
          card.skillName.toLowerCase().includes(q) ||
          sName.includes(q);
        if (!hit) return false;
      }
      return true;
    });

    if (sortMode === "default") return list;

    return [...list].sort((a, b) => {
      if (sortMode === "rarity") {
        return RARITY_ORDER[a.rarity] - RARITY_ORDER[b.rarity] || b.cost - a.cost || b.baseAtk - a.baseAtk;
      }
      if (sortMode === "atk") {
        return b.baseAtk - a.baseAtk || RARITY_ORDER[a.rarity] - RARITY_ORDER[b.rarity];
      }
      if (sortMode === "spd") {
        return b.baseSpd - a.baseSpd || RARITY_ORDER[a.rarity] - RARITY_ORDER[b.rarity];
      }
      if (sortMode === "stars") {
        const sa = arena.myCards[a.id]?.stars ?? 0;
        const sb = arena.myCards[b.id]?.stars ?? 0;
        return sb - sa || RARITY_ORDER[a.rarity] - RARITY_ORDER[b.rarity];
      }
      const ta = arena.myCards[a.id]?.obtainedAt ?? "";
      const tb = arena.myCards[b.id]?.obtainedAt ?? "";
      return tb.localeCompare(ta) || RARITY_ORDER[a.rarity] - RARITY_ORDER[b.rarity];
    });
  }, [
    arena.cards,
    arena.myCards,
    arena.myStats.shards,
    seriesFilter,
    classFilter,
    rarityFilter,
    traitFilter,
    ownerFilter,
    deferredQuery,
    seriesMap,
    sortMode,
  ]);

  const chipClass = (active: boolean) =>
    cn(
      "min-h-10 shrink-0 rounded-lg border px-3 text-[0.8125rem] font-bold whitespace-nowrap transition-colors sm:text-sm",
      active
        ? "border-ink bg-primary text-primary-foreground"
        : "border-control bg-field text-foreground hover:bg-muted",
    );

  return (
    <div className="space-y-4">
      {/* Collection Summary Bar */}
      <div className="ink-box rounded-2xl bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-black md:text-lg">
              📖 올스타 도감{" "}
              <span className="text-primary tabular-nums">
                {ownedCount} / {totalCount}장 ({pct}%)
              </span>
            </h2>
            <p className="mt-0.5 text-[0.8125rem] text-subtle tabular-nums sm:text-sm">
              ✨ 홀로그램 {foilCount}종 수집 · 🧩 아케이드 파편{" "}
              <strong className="text-foreground">{arena.myStats.shards.toLocaleString()}</strong>개 (카드를 눌러 상세 스킬 및 확정 제작 가능)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              aria-pressed={codexView === "cards"}
              onClick={() => setCodexView("cards")}
              className={chipClass(codexView === "cards")}
            >
              🃏 캐릭터 ({totalCount.toLocaleString()})
            </button>
            <button
              type="button"
              aria-pressed={codexView === "accessories"}
              onClick={() => {
                setCodexView("accessories");
                if (ownerFilter === "craftable") onChangeOwnerFilter("all");
              }}
              className={chipClass(codexView === "accessories")}
            >
              💍 악세서리 ({Object.keys(arena.myAccessories).length}/{arena.accessories.length})
            </button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-10 bg-field text-[0.8125rem] font-bold sm:text-sm"
              onClick={onOpenShardGuide}
            >
              🧩 파편 모으는 법
            </Button>
          </div>
        </div>
        <div
          className="mt-2.5 h-2.5 overflow-hidden rounded-full border border-control bg-well"
          role="progressbar"
          aria-label="도감 수집률"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
        </div>

        {/* Compact Search & Dropdown Filter Toolbar */}
        <div className="mt-3 flex flex-col gap-2 lg:flex-row lg:items-center">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" aria-hidden />
            <Input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                resetPaging();
              }}
              placeholder={codexView === "cards" ? "캐릭터, 작품명, 필살기 검색…" : "악세서리 이름, 설명, 등급 검색…"}
              aria-label="도감 검색"
              className="h-10 bg-field pl-9"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <CardFilterDropdown
              label="보유"
              value={ownerFilter}
              defaultValue="all"
              options={
                codexView === "cards"
                  ? [
                      { value: "all", label: "전체" },
                      { value: "owned", label: "보유 중", badge: String(ownedCount) },
                      { value: "missing", label: "미보유", badge: String(Math.max(0, totalCount - ownedCount)) },
                      { value: "craftable", label: "🧩 제작 가능", badge: String(craftableCount) },
                    ]
                  : [
                      { value: "all", label: "전체" },
                      { value: "owned", label: "보유 중" },
                      { value: "missing", label: "미보유" },
                    ]
              }
              onChange={(v) => {
                onChangeOwnerFilter(v as OwnershipFilter);
                resetPaging();
              }}
            />

            {codexView === "cards" && (
              <>
                <CardFilterDropdown
                  label="세계관"
                  value={seriesFilter}
                  defaultValue="all"
                  contentClassName="min-w-64"
                  options={[
                    { value: "all", label: `🌐 전체 (${arena.series.length})` },
                    ...arena.series.map((s) => {
                      const ws = worldStats.get(s.id) ?? { total: 0, owned: 0 };
                      return {
                        value: s.id,
                        label: `${s.emblem} ${s.name}`,
                        badge: `${ws.owned}/${ws.total}`,
                      };
                    }),
                  ]}
                  onChange={(v) => {
                    setSeriesFilter(v);
                    resetPaging();
                  }}
                />
                <CardFilterDropdown
                  label="등급"
                  value={rarityFilter}
                  defaultValue="all"
                  options={[
                    { value: "all", label: "전체" },
                    { value: "UR", label: "UR" },
                    { value: "SSR", label: "SSR" },
                    { value: "SR", label: "SR" },
                    { value: "R", label: "R" },
                    { value: "N", label: "N" },
                  ]}
                  onChange={(v) => {
                    setRarityFilter(v as CardRarity | "all");
                    resetPaging();
                  }}
                />
                <CardFilterDropdown
                  label="클래스"
                  value={classFilter}
                  defaultValue="all"
                  options={[
                    { value: "all", label: "전체" },
                    ...(Object.keys(CLASS_META) as CardClass[]).map((cls) => ({
                      value: cls,
                      label: `${CLASS_META[cls].emoji} ${CLASS_META[cls].label}`,
                    })),
                  ]}
                  onChange={(v) => {
                    setClassFilter(v as CardClass | "all");
                    resetPaging();
                  }}
                />
                <CardFilterDropdown
                  label="특성"
                  value={traitFilter}
                  defaultValue="all"
                  options={[
                    { value: "all", label: "전체" },
                    { value: "form", label: "✦ 변신·폼 카드" },
                    { value: "partner", label: "🔗 합체·유대 공명" },
                  ]}
                  onChange={(v) => {
                    setTraitFilter(v as "all" | "form" | "partner");
                    resetPaging();
                  }}
                />
                <CardFilterDropdown
                  label="정렬"
                  value={sortMode}
                  defaultValue="default"
                  options={SORT_OPTIONS.map((o) => ({ value: o.id, label: o.label }))}
                  onChange={(v) => {
                    setSortMode(v as CodexSortMode);
                    resetPaging();
                  }}
                />
              </>
            )}

            {hasActiveFilters && (
              <Button
                type="button"
                variant="outline"
                className="col-span-2 min-h-10 bg-field px-3 text-[0.8125rem] font-bold sm:col-span-1 sm:text-sm"
                onClick={resetAllFilters}
              >
                ↺ 초기화
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Accessories Codex or Paginated Cards Grid */}
      {codexView === "accessories" ? (
        filteredAccessories.length === 0 ? (
          <div className="ink-box space-y-3 rounded-2xl bg-card p-8 text-center text-sm text-subtle">
            <p>조건에 맞는 악세서리가 없어요. 필터를 초기화해 보세요.</p>
            <Button type="button" variant="outline" className="min-h-10 bg-field px-4 font-bold" onClick={resetAllFilters}>
              ↺ 필터 초기화
            </Button>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredAccessories.map((acc) => {
              const prog = arena.myAccessories[acc.id];
              const stars = prog?.stars ?? 1;
              return (
                <div
                  key={acc.id}
                  className={cn(
                    "ink-box flex items-center gap-3 rounded-2xl p-4",
                    prog ? "bg-card" : "bg-well opacity-70",
                  )}
                >
                  <span className="grid size-12 shrink-0 place-items-center rounded-xl border border-control bg-field text-2xl" aria-hidden>
                    {acc.emblem}
                  </span>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-sm bg-primary px-1.5 py-0.5 text-xs font-black text-primary-foreground">
                        {acc.rarity}
                      </span>
                      <strong className="text-sm font-black text-foreground">{acc.name}</strong>
                      {prog ? (
                        <span className="text-xs font-bold text-warn-ink sm:text-[0.8125rem]">★{stars} ({prog.quantity}개)</span>
                      ) : (
                        <span className="text-xs font-bold text-subtle">미보유</span>
                      )}
                    </div>
                    <p className="text-xs text-subtle sm:text-[0.8125rem]">{acc.title}</p>
                    <p className="text-[0.8125rem] font-bold text-primary sm:text-sm">{formatAccessoryBonus(acc, stars)}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : filtered.length === 0 ? (
        <div className="ink-box space-y-3 rounded-2xl bg-card p-8 text-center text-sm text-subtle">
          <p>조건에 맞는 캐릭터 카드가 없어요. 필터를 초기화해 보세요.</p>
          <Button type="button" variant="outline" className="min-h-10 bg-field px-4 font-bold" onClick={resetAllFilters}>
            ↺ 필터 초기화
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-[0.8125rem] text-subtle tabular-nums sm:text-sm">
            <span>
              검색 결과 <strong className="text-foreground">{filtered.length.toLocaleString()}</strong>장 중{" "}
              <strong className="text-foreground">{Math.min(visibleLimit, filtered.length).toLocaleString()}</strong>장 표시
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {filtered.slice(0, visibleLimit).map((card, idx) => {
              const prog = arena.myCards[card.id];
              const series = seriesMap.get(card.seriesId);
              const artUrl = card.imagePath ? arena.artUrls[card.imagePath] : undefined;
              const craftable = !prog && arena.myStats.shards >= CRAFT_SHARD_COST[card.rarity];
              return (
                <div key={card.id} className={cn("h-full min-w-0", idx >= 15 && styles.codexDeferredCard)}>
                  <AllStarCard
                    card={card}
                    series={series}
                    progress={prog}
                    artUrl={artUrl}
                    locked={!prog}
                    badgeText={craftable ? "제작 가능" : undefined}
                    onClick={() => onInspectCard(card)}
                  />
                </div>
              );
            })}
          </div>
          {filtered.length > visibleLimit && (
            <div className="flex justify-center pt-1">
              <Button
                type="button"
                variant="outline"
                className="min-h-11 bg-card px-8 font-bold"
                onClick={() => setVisibleLimit((n) => n + 60)}
              >
                더 보기 (+60장 · 남은 {(filtered.length - visibleLimit).toLocaleString()}장)
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
