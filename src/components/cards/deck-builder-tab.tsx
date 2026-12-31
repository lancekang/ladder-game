"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Save, Sparkles, Trash2, Wand2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollStrip } from "@/components/ui/scroll-strip";
import {
  CLASS_META,
  CLASS_TRIANGLE_SUMMARY,
  DECK_SIZE,
  MAX_DECK_COST,
  type CardClass,
  type DeckCard,
  type DeckSeries,
  type DeckSlotEntry,
  computeDeckSynergies,
  estimateDeckPower,
  formatAccessoryBonus,
  recommendBestDeck,
} from "@/lib/card-battle";
import { resolveEquippedAccessories, saveRepresentativeDeck, setDeckAccessories, useDeckArena } from "@/lib/deck-arena";
import { cue } from "@/lib/play";
import { cn } from "@/lib/utils";
import { AllStarCard } from "./allstar-card";

const SLOT_LABELS = ["1번 · 선봉", "2번 · 전열", "3번 · 중열", "4번 · 후열", "5번 · 최후열"] as const;

export function DeckBuilderTab({
  cardMap,
  seriesMap,
  slots,
  setSlots,
  deckName,
  setDeckName,
  onInspectCard,
  onGoPackShop,
}: {
  cardMap: ReadonlyMap<string, DeckCard>;
  seriesMap: ReadonlyMap<string, DeckSeries>;
  slots: (string | null)[];
  setSlots: React.Dispatch<React.SetStateAction<(string | null)[]>>;
  deckName: string;
  setDeckName: React.Dispatch<React.SetStateAction<string>>;
  onInspectCard: (card: DeckCard) => void;
  onGoPackShop: () => void;
}) {
  const arena = useDeckArena();
  const [activeSlotIdx, setActiveSlotIdx] = useState<number | null>(null);
  const [seriesFilter, setSeriesFilter] = useState<string>("all");
  const [classFilter, setClassFilter] = useState<CardClass | "all">("all");
  const [costFilter, setCostFilter] = useState<number | "all">("all");
  const [saving, setSaving] = useState(false);
  const [savingAcc, setSavingAcc] = useState(false);
  const [visibleOwned, setVisibleOwned] = useState(60);

  const ownedProgressMap = useMemo(() => new Map(Object.entries(arena.myCards)), [arena.myCards]);
  const accessoriesMap = useMemo(() => new Map(arena.accessories.map((a) => [a.id, a])), [arena.accessories]);
  const equippedAccIds = useMemo(
    () => arena.myDeck?.equippedAccessoryIds ?? [],
    [arena.myDeck?.equippedAccessoryIds],
  );
  const equippedAccEntries = useMemo(
    () => resolveEquippedAccessories(equippedAccIds, accessoriesMap, arena.myAccessories),
    [equippedAccIds, accessoriesMap, arena.myAccessories],
  );
  const ownedAccessories = useMemo(
    () => arena.accessories.filter((a) => Boolean(arena.myAccessories[a.id])),
    [arena.accessories, arena.myAccessories],
  );
  const ownedCards = useMemo(
    () => arena.cards.filter((c) => Boolean(arena.myCards[c.id])),
    [arena.cards, arena.myCards],
  );

  const slotCards = useMemo(() => slots.map((id) => (id ? (cardMap.get(id) ?? null) : null)), [slots, cardMap]);
  const filledEntries = useMemo<DeckSlotEntry[]>(() => {
    const out: DeckSlotEntry[] = [];
    for (const c of slotCards) {
      if (!c) continue;
      const p = arena.myCards[c.id];
      out.push({ card: c, stars: p?.stars ?? 1, hasFoil: Boolean(p?.hasFoil) });
    }
    return out;
  }, [slotCards, arena.myCards]);

  const usedCost = slotCards.reduce((sum, c) => sum + (c?.cost ?? 0), 0);
  const filledCount = slotCards.filter(Boolean).length;
  const overCost = usedCost > MAX_DECK_COST;
  const power = estimateDeckPower(filledEntries, seriesMap, equippedAccEntries);
  const synergies = useMemo(() => computeDeckSynergies(slotCards, seriesMap), [slotCards, seriesMap]);
  const activeSynergies = synergies.filter((s) => s.tier > 0);

  const toggleOrPlaceCard = (card: DeckCard) => {
    const existingIdx = slots.indexOf(card.id);
    if (existingIdx >= 0) {
      cue("tap");
      setSlots((prev) => prev.map((id, i) => (i === existingIdx ? null : id)));
      return;
    }

    const targetIdx =
      activeSlotIdx !== null
        ? activeSlotIdx
        : slots.findIndex((id) => id === null);

    if (targetIdx < 0) {
      toast.info("5개 슬롯이 모두 찼어요. 교체할 슬롯을 먼저 선택하거나 비워 주세요.");
      return;
    }

    const replacedCost = slotCards[targetIdx]?.cost ?? 0;
    const nextCost = usedCost - replacedCost + card.cost;
    if (nextCost > MAX_DECK_COST) {
      toast.error(`코스트 상한(${MAX_DECK_COST})을 초과해요! (배치 시 ${nextCost}코스트)`);
      return;
    }

    cue("tap");
    setSlots((prev) => prev.map((id, i) => (i === targetIdx ? card.id : id)));
    setActiveSlotIdx(null);
  };

  const moveSlot = (idx: number, delta: -1 | 1) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= DECK_SIZE) return;
    cue("tap");
    setSlots((prev) => {
      const copy = [...prev];
      const tmp = copy[idx];
      copy[idx] = copy[nextIdx];
      copy[nextIdx] = tmp;
      return copy;
    });
  };

  const handleAutoRecommend = () => {
    const best = recommendBestDeck(arena.cards, ownedProgressMap, seriesMap);
    if (!best) {
      toast.error("15코스트 이하로 5장을 채울 카드가 아직 부족해요. 무료 팩을 먼저 개봉해 보세요!");
      return;
    }
    cue("tap");
    setSlots(best.map((c) => c.id));
    toast.success("보유 카드 중 시너지와 전·후열 밸런스가 가장 좋은 15코스트 덱을 편성했어요!");
  };

  const handleSave = async () => {
    if (saving) return;
    if (filledCount < DECK_SIZE) {
      toast.error("5개 슬롯을 모두 채워야 대표 덱으로 저장할 수 있어요.");
      return;
    }
    if (overCost) {
      toast.error(`덱 코스트 합계를 ${MAX_DECK_COST} 이하로 맞춰 주세요.`);
      return;
    }
    const cleanIds = slots.filter((x): x is string => Boolean(x));
    setSaving(true);
    const res = await saveRepresentativeDeck(deckName, cleanIds);
    setSaving(false);
    if (!res.ok) {
      toast.error(res.msg);
      return;
    }
    cue("win");
    toast.success(`대표 덱 저장 완료! (${res.totalCost}코스트 · 전투력 ${res.powerScore.toLocaleString()})`);
  };

  const handleToggleAccessory = async (accId: string) => {
    if (savingAcc) return;
    if (!arena.myDeck) {
      toast.info("먼저 대표 5인 덱을 저장한 뒤 악세서리를 장착해 주세요!");
      return;
    }
    const next = equippedAccIds.includes(accId)
      ? equippedAccIds.filter((id) => id !== accId)
      : equippedAccIds.length < 2
        ? [...equippedAccIds, accId]
        : null;
    if (next === null) {
      toast.info("악세서리는 최대 2개까지 장착할 수 있어요. 기존 장신구를 먼저 해제해 주세요.");
      return;
    }
    setSavingAcc(true);
    const res = await setDeckAccessories(next);
    setSavingAcc(false);
    if (!res.ok) {
      toast.error(res.msg);
      return;
    }
    cue("tap");
    toast.success(
      equippedAccIds.includes(accId) ? "악세서리 장착을 해제했어요." : "대표 덱에 악세서리를 장착했어요!",
    );
  };

  const filteredOwned = useMemo(() => {
    return ownedCards.filter((c) => {
      if (seriesFilter !== "all" && c.seriesId !== seriesFilter) return false;
      if (classFilter !== "all" && !c.classes.includes(classFilter)) return false;
      if (costFilter !== "all" && c.cost !== costFilter) return false;
      return true;
    });
  }, [ownedCards, seriesFilter, classFilter, costFilter]);
  const pagedOwned = filteredOwned.slice(0, visibleOwned);
  const hasDeckFilters = seriesFilter !== "all" || classFilter !== "all" || costFilter !== "all";
  const resetDeckFilters = () => {
    setSeriesFilter("all");
    setClassFilter("all");
    setCostFilter("all");
    setVisibleOwned(60);
  };

  if (ownedCards.length < DECK_SIZE) {
    return (
      <section className="ink-box rounded-2xl bg-card p-6 text-center">
        <p className="text-3xl" aria-hidden>
          🃏
        </p>
        <h2 className="mt-2 text-lg font-black">먼저 카드를 5장 이상 모아 주세요!</h2>
        <p className="mt-1 text-xs leading-relaxed text-subtle sm:text-sm">
          현재 보유 카드: <strong>{ownedCards.length}장</strong> · 팩 개봉소에서 기본 스타터 팩(10장)을 열면 바로 덱을 짤 수 있어요.
        </p>
        <Button type="button" variant="cta" className="mt-4 min-h-11 px-6 font-bold" onClick={onGoPackShop}>
          🎁 무료 팩 개봉하러 가기
        </Button>
      </section>
    );
  }

  const chipClass = (active: boolean) =>
    cn(
      "min-h-10 shrink-0 rounded-lg border px-2.5 text-xs font-bold whitespace-nowrap transition-colors",
      active
        ? "border-ink bg-primary text-primary-foreground"
        : "border-control bg-field text-foreground hover:bg-muted",
    );

  return (
    <div className="space-y-4">
      {/* Formation Panel */}
      <section aria-label="5인 대표 덱 편성" className="ink-box space-y-3.5 rounded-2xl bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-[210px] flex-1 flex-wrap items-center gap-2">
            <Input
              value={deckName}
              maxLength={24}
              onChange={(e) => setDeckName(e.target.value)}
              aria-label="대표 덱 이름"
              placeholder="대표 덱 이름 (최대 24자)"
              className="h-10 max-w-xs bg-field font-extrabold"
            />
            <span
              className={cn(
                "rounded-lg border px-3 py-1.5 text-xs font-black tabular-nums",
                overCost
                  ? "border-danger-line bg-danger-soft text-danger"
                  : usedCost === MAX_DECK_COST
                    ? "border-warn-line bg-warn-soft text-warn-ink"
                    : "border-primary-line bg-secondary text-secondary-foreground",
              )}
            >
              코스트 {usedCost} / {MAX_DECK_COST}
            </span>
            <span className="rounded-lg border border-control bg-well px-3 py-1.5 text-xs font-extrabold text-foreground tabular-nums">
              예상 전투력 {power.toLocaleString()}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" className="min-h-10 bg-field font-bold" onClick={handleAutoRecommend}>
              <Wand2 className="size-4" aria-hidden />
              최적 자동 편성
            </Button>
            <Button
              type="button"
              variant="outline"
              className="min-h-10 bg-field font-bold"
              disabled={filledCount === 0}
              onClick={() => {
                setSlots([null, null, null, null, null]);
                setActiveSlotIdx(null);
              }}
            >
              <Trash2 className="size-4" aria-hidden />
              비우기
            </Button>
            <Button
              type="button"
              variant="cta"
              className="min-h-10 px-4 font-black"
              disabled={saving || filledCount !== DECK_SIZE || overCost}
              onClick={handleSave}
            >
              <Save className="size-4" aria-hidden />
              {saving ? "저장 중…" : "대표 덱 저장"}
            </Button>
          </div>
        </div>

        <div className="space-y-1.5 text-xs text-subtle">
          <p>
            <strong>1~2번(전열)</strong>은 적의 기본 공격을 먼저 받아내므로 <strong>🛡️ 수호자 · 👊 무투가</strong>를,{" "}
            <strong>4~5번(후열)</strong>에는 <strong>🔮 술사 · 🎯 전술가 · 💚 지원가</strong> 배치를 추천해요.
          </p>
          <p className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-border bg-well px-2.5 py-1 text-[11px] font-bold text-foreground">
            <span className="rounded-sm bg-secondary px-1.5 py-0.5 text-[10px] font-black text-secondary-foreground">
              상성
            </span>
            <span>{CLASS_TRIANGLE_SUMMARY}</span>
          </p>
        </div>

        {/* 5 Slots Grid */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
          {SLOT_LABELS.map((label, idx) => {
            const card = slotCards[idx];
            const isTarget = activeSlotIdx === idx;
            const prog = card ? arena.myCards[card.id] : undefined;
            const series = card ? seriesMap.get(card.seriesId) : undefined;
            const artUrl = card?.imagePath ? arena.artUrls[card.imagePath] : undefined;

            return (
              <div
                key={label}
                className={cn(
                  "flex flex-col gap-1.5 rounded-2xl border-[1.5px] p-2 transition-colors",
                  isTarget ? "border-primary bg-primary-soft" : "border-border bg-well",
                )}
              >
                <div className="flex h-7 items-center justify-between gap-1 px-0.5">
                  <span className="truncate text-[11px] font-black text-foreground">{label}</span>
                </div>

                {card ? (
                  <AllStarCard
                    card={card}
                    series={series}
                    progress={prog}
                    artUrl={artUrl}
                    compact
                    selected={isTarget}
                    onClick={() => setActiveSlotIdx(isTarget ? null : idx)}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setActiveSlotIdx(isTarget ? null : idx)}
                    className={cn(
                      "grid min-h-[260px] flex-1 place-items-center rounded-xl border-[1.5px] border-dashed p-3 text-center text-xs font-bold transition-colors",
                      isTarget
                        ? "border-primary bg-field text-primary"
                        : "border-control bg-field/60 text-subtle hover:bg-field",
                    )}
                  >
                    <span className="whitespace-pre-line">
                      {isTarget ? "아래 목록에서\n배치할 카드를 클릭하세요" : "+ 빈 슬롯\n(눌러서 선택)"}
                    </span>
                  </button>
                )}

                <div className="flex h-10 items-center justify-between gap-1">
                  {card ? (
                    <>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveSlot(idx, -1)}
                          aria-label={`${label} 왼쪽으로 이동`}
                          className="grid size-10 place-items-center rounded-md border border-control bg-field text-foreground disabled:opacity-35"
                        >
                          <ArrowLeft className="size-4" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === DECK_SIZE - 1}
                          onClick={() => moveSlot(idx, 1)}
                          aria-label={`${label} 오른쪽으로 이동`}
                          className="grid size-10 place-items-center rounded-md border border-control bg-field text-foreground disabled:opacity-35"
                        >
                          <ArrowRight className="size-4" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSlots((prev) => prev.map((id, i) => (i === idx ? null : id)))}
                        aria-label={`${label} 비우기`}
                        className="grid size-10 place-items-center rounded-md border border-danger-line bg-danger-soft text-danger"
                      >
                        <X className="size-4" />
                      </button>
                    </>
                  ) : (
                    <span className="w-full text-center text-[11px] font-semibold text-subtle">슬롯 비어 있음</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Active Synergies Bar */}
        <div className="rounded-xl border border-border bg-field p-3">
          <div className="mb-1.5 flex items-center gap-1.5 text-xs font-black text-foreground">
            <Sparkles className="size-3.5 text-primary" aria-hidden />
            발동 시너지 ({activeSynergies.length}개 활성)
          </div>
          {activeSynergies.length === 0 ? (
            <p className="text-xs text-subtle">
              같은 작품 캐릭터 2명 이상 또는 같은 클래스(검호·무투가·술사 등) 2명 이상을 함께 배치하면 시너지가 켜져요!
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {activeSynergies.map((syn) => (
                <span
                  key={`${syn.kind}-${syn.key}`}
                  title={syn.description}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-extrabold",
                    syn.tier >= 3
                      ? "border-warn-line bg-warn-soft text-warn-ink"
                      : syn.tier === 2
                        ? "border-primary-line bg-secondary text-secondary-foreground"
                        : "border-control bg-well text-foreground",
                  )}
                >
                  <span aria-hidden>{syn.emblem}</span>
                  <span>{syn.label}</span>
                  <span className="rounded-sm bg-background/70 px-1.5 py-0.5 text-[10px] font-black tabular-nums">
                    {syn.count}인 (T{syn.tier})
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Collectible Deck Accessories (up to 2 equipped) */}
      <section aria-label="덱 악세서리 장착" className="ink-box space-y-3 rounded-2xl bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black md:text-base">
              💍 덱 악세서리 장착 ({equippedAccEntries.length} / 2)
            </h3>
            <p className="text-xs text-subtle">
              출석·주간 미션·파편 교환으로 얻은 장신구를 최대 2개 장착해 아군 전체 버프를 적용하세요.
            </p>
          </div>
          {!arena.myDeck && (
            <span className="rounded-sm bg-warn-soft px-2 py-0.5 text-[11px] font-bold text-warn-ink">
              먼저 대표 덱 저장 필요
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {[0, 1].map((slotIdx) => {
            const eq = equippedAccEntries[slotIdx];
            return (
              <div
                key={slotIdx}
                className={cn(
                  "flex items-center justify-between gap-2 rounded-xl border-[1.5px] p-3 text-xs",
                  eq ? "border-primary-line bg-primary-soft" : "border-dashed border-control bg-well text-subtle",
                )}
              >
                {eq ? (
                  <>
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="text-2xl" aria-hidden>{eq.accessory.emblem}</span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded-sm bg-primary px-1.5 py-0.5 text-[10px] font-black text-primary-foreground">
                            {eq.accessory.rarity}
                          </span>
                          <strong className="truncate font-black text-foreground">{eq.accessory.name}</strong>
                          <span className="text-[10px] font-bold text-warn-ink">★{eq.stars}</span>
                        </div>
                        <p className="mt-0.5 font-bold text-primary">
                          {formatAccessoryBonus(eq.accessory, eq.stars)}
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-h-10 shrink-0 bg-field px-2.5 text-[11px] font-bold"
                      disabled={savingAcc}
                      onClick={() => void handleToggleAccessory(eq.accessory.id)}
                    >
                      해제
                    </Button>
                  </>
                ) : (
                  <span className="font-bold">장신구 슬롯 {slotIdx + 1} (비어 있음)</span>
                )}
              </div>
            );
          })}
        </div>

        {ownedAccessories.length > 0 ? (
          <ScrollStrip ariaLabel="보유 악세서리 목록" scrollerClassName="gap-2 pb-0.5">
            {ownedAccessories.map((acc) => {
              const prog = arena.myAccessories[acc.id];
              const isEquipped = equippedAccIds.includes(acc.id);
              return (
                <button
                  key={acc.id}
                  type="button"
                  disabled={savingAcc}
                  onClick={() => void handleToggleAccessory(acc.id)}
                  className={cn(
                    "flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-colors",
                    isEquipped
                      ? "border-primary bg-primary-soft text-foreground"
                      : "border-control bg-field text-foreground hover:bg-muted",
                  )}
                >
                  <span className="text-xl" aria-hidden>{acc.emblem}</span>
                  <div>
                    <div className="font-black whitespace-nowrap">
                      [{acc.rarity}] {acc.name} ★{prog?.stars ?? 1}
                    </div>
                    <div className="text-[10px] font-bold text-subtle whitespace-nowrap">
                      {formatAccessoryBonus(acc, prog?.stars ?? 1)} {isEquipped ? "· 장착 중" : ""}
                    </div>
                  </div>
                </button>
              );
            })}
          </ScrollStrip>
        ) : (
          <p className="text-xs text-subtle">
            아직 보유한 악세서리가 없어요. <strong>출석 · 미션</strong> 탭에서 상자를 열어 획득해 보세요!
          </p>
        )}
      </section>

      {/* Owned Card Picker */}
      <section aria-label="보유 카드 목록" className="space-y-3">
        <div className="ink-box space-y-2.5 rounded-2xl bg-card p-3.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-black md:text-base">
              내 보유 카드 ({filteredOwned.length} / {ownedCards.length}장)
            </h3>
            <span className="text-xs text-subtle">
              {activeSlotIdx !== null
                ? `${SLOT_LABELS[activeSlotIdx]}에 넣을 카드를 선택 중이에요.`
                : "카드를 클릭해 빈 슬롯에 넣거나 뺄 수 있어요."}
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(["all", 6, 5, 4, 3, 2, 1] as const).map((c) => (
              <button
                key={String(c)}
                type="button"
                aria-pressed={costFilter === c}
                onClick={() => {
                  setCostFilter(c);
                  setVisibleOwned(60);
                }}
                className={chipClass(costFilter === c)}
              >
                {c === "all" ? "전체 코스트" : `${c}코스트`}
              </button>
            ))}
            <span className="mx-1 self-center text-subtle" aria-hidden>
              |
            </span>
            <button
              type="button"
              aria-pressed={classFilter === "all"}
              onClick={() => {
                setClassFilter("all");
                setVisibleOwned(60);
              }}
              className={chipClass(classFilter === "all")}
            >
              모든 클래스
            </button>
            {(Object.keys(CLASS_META) as CardClass[]).map((cls) => (
              <button
                key={cls}
                type="button"
                aria-pressed={classFilter === cls}
                onClick={() => {
                  setClassFilter(cls);
                  setVisibleOwned(60);
                }}
                className={chipClass(classFilter === cls)}
              >
                {CLASS_META[cls].emoji} {CLASS_META[cls].label}
              </button>
            ))}
            {hasDeckFilters && (
              <Button
                type="button"
                variant="outline"
                className="min-h-10 bg-field px-3 text-xs font-bold"
                onClick={resetDeckFilters}
              >
                ↺ 필터 초기화
              </Button>
            )}
          </div>

          <ScrollStrip role="group" ariaLabel="작품 필터" scrollerClassName="gap-1.5 pb-0.5">
            <button
              type="button"
              aria-pressed={seriesFilter === "all"}
              onClick={() => {
                setSeriesFilter("all");
                setVisibleOwned(60);
              }}
              className={chipClass(seriesFilter === "all")}
            >
              모든 작품
            </button>
            {arena.series.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={seriesFilter === s.id}
                onClick={() => {
                  setSeriesFilter(s.id);
                  setVisibleOwned(60);
                }}
                className={chipClass(seriesFilter === s.id)}
              >
                {s.emblem} {s.name}
              </button>
            ))}
          </ScrollStrip>
        </div>

        {filteredOwned.length === 0 ? (
          <div className="ink-box space-y-3 rounded-2xl bg-card p-8 text-center text-sm text-subtle">
            <p>조건에 맞는 보유 카드가 없어요. 필터를 초기화해 보세요.</p>
            <Button
              type="button"
              variant="outline"
              className="min-h-10 bg-field px-4 font-bold"
              onClick={resetDeckFilters}
            >
              ↺ 필터 초기화
            </Button>
          </div>
        ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {pagedOwned.map((card) => {
            const slotIdx = slots.indexOf(card.id);
            const inDeck = slotIdx >= 0;
            const prog = arena.myCards[card.id];
            const series = seriesMap.get(card.seriesId);
            const artUrl = card.imagePath ? arena.artUrls[card.imagePath] : undefined;
            const replacedCost = activeSlotIdx !== null ? (slotCards[activeSlotIdx]?.cost ?? 0) : 0;
            const budgetLeft = MAX_DECK_COST - usedCost + replacedCost;
            const tooExpensive = !inDeck && (filledCount < DECK_SIZE || activeSlotIdx !== null) && card.cost > budgetLeft;

            return (
              <div key={card.id} className="flex h-full min-w-0 flex-col gap-1">
                <AllStarCard
                  card={card}
                  series={series}
                  progress={prog}
                  artUrl={artUrl}
                  selected={inDeck}
                  badgeText={inDeck ? `${slotIdx + 1}번 배치` : tooExpensive ? "코스트 초과" : undefined}
                  className={cn("flex-1", tooExpensive && "opacity-60")}
                  onClick={() => toggleOrPlaceCard(card)}
                />
                <button
                  type="button"
                  onClick={() => onInspectCard(card)}
                  className="min-h-10 rounded-lg border border-control bg-field text-xs font-bold text-subtle hover:bg-muted hover:text-foreground"
                >
                  스킬 · 상세 보기
                </button>
              </div>
            );
          })}
        </div>
        )}
        {filteredOwned.length > pagedOwned.length && (
          <div className="flex justify-center pt-1">
            <Button
              type="button"
              variant="outline"
              className="min-h-10 bg-card px-6 font-bold"
              onClick={() => setVisibleOwned((n) => n + 60)}
            >
              보유 카드 더 보기 (+60장 · 남은 {filteredOwned.length - pagedOwned.length}장)
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}
