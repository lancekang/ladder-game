"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Info, RotateCcw, Save, Search, Sparkles, Trash2, Wand2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollStrip } from "@/components/ui/scroll-strip";
import {
  CLASS_META,
  CLASS_TRIANGLE_SUMMARY,
  DECK_SIZE,
  MAX_DECK_COST,
  MAX_UR_PER_DECK,
  type CardClass,
  type CardRarity,
  type DeckCard,
  type DeckPresetSlot,
  type DeckSeries,
  type DeckSlotEntry,
  RARITY_ORDER,
  type RecommenderMode,
  computeDeckSynergies,
  computeNearSynergies,
  estimateDeckPower,
  formatAccessoryBonus,
  getCardCharacterKey,
  recommendBestDeck,
  validateDeckCards,
} from "@/lib/card-battle";
import {
  resolveEquippedAccessories,
  saveDeckPreset,
  saveRepresentativeDeck,
  setDeckAccessories,
  useDeckArena,
} from "@/lib/deck-arena";
import { cue } from "@/lib/play";
import { cn } from "@/lib/utils";
import { AllStarCard } from "./allstar-card";
import { CardFilterDropdown } from "./card-filter-dropdown";

const SLOT_LABELS = ["1번 · 선봉", "2번 · 전열", "3번 · 중열", "4번 · 후열", "5번 · 최후열"] as const;

type OwnedSortMode = "default" | "rarity" | "atk" | "spd" | "stars" | "recent";
const SORT_CHIPS: readonly { id: OwnedSortMode; label: string }[] = [
  { id: "default", label: "세계관순" },
  { id: "rarity", label: "등급·코스트순" },
  { id: "atk", label: "공격력순" },
  { id: "spd", label: "속도순" },
  { id: "stars", label: "성급순" },
  { id: "recent", label: "최근 획득순" },
];

export function DeckBuilderTab({
  cardMap,
  seriesMap,
  slots,
  setSlots,
  draftAccessoryIds,
  setDraftAccessoryIds,
  deckName,
  setDeckName,
  onInspectCard,
  onGoPackShop,
}: {
  cardMap: ReadonlyMap<string, DeckCard>;
  seriesMap: ReadonlyMap<string, DeckSeries>;
  slots: (string | null)[];
  setSlots: React.Dispatch<React.SetStateAction<(string | null)[]>>;
  draftAccessoryIds: string[];
  setDraftAccessoryIds: React.Dispatch<React.SetStateAction<string[]>>;
  deckName: string;
  setDeckName: React.Dispatch<React.SetStateAction<string>>;
  onInspectCard: (card: DeckCard) => void;
  onGoPackShop: () => void;
}) {
  const arena = useDeckArena();
  const [activeSlotIdx, setActiveSlotIdx] = useState<number | null>(null);
  const [activePreset, setActivePreset] = useState<"rep" | DeckPresetSlot>("rep");
  const [recMode, setRecMode] = useState<RecommenderMode>("balanced");
  const [seriesFilter, setSeriesFilter] = useState<string>("all");
  const [rarityFilter, setRarityFilter] = useState<CardRarity | "all">("all");
  const [classFilter, setClassFilter] = useState<CardClass | "all">("all");
  const [costFilter, setCostFilter] = useState<number | "all">("all");
  const [traitFilter, setTraitFilter] = useState<"all" | "deck_partner" | "form" | "partner">("all");
  const [partnerSourceCardId, setPartnerSourceCardId] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<OwnedSortMode>("default");
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [saving, setSaving] = useState(false);
  const [savingPreset, setSavingPreset] = useState<DeckPresetSlot | null>(null);
  const [savingAcc, setSavingAcc] = useState(false);
  const [visibleOwned, setVisibleOwned] = useState(60);

  useEffect(() => {
    if (activeSlotIdx === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveSlotIdx(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeSlotIdx]);

  const ownedProgressMap = useMemo(() => new Map(Object.entries(arena.myCards)), [arena.myCards]);
  const accessoriesMap = useMemo(() => new Map(arena.accessories.map((a) => [a.id, a])), [arena.accessories]);
  const equippedAccIds = draftAccessoryIds;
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

  const validation = useMemo(() => validateDeckCards(slotCards), [slotCards]);
  const usedCost = validation.usedCost;
  const filledCount = slotCards.filter(Boolean).length;
  const overCost = usedCost > MAX_DECK_COST;
  const power = estimateDeckPower(filledEntries, seriesMap, equippedAccEntries);
  const synergies = useMemo(() => computeDeckSynergies(slotCards, seriesMap), [slotCards, seriesMap]);
  const activeSynergies = synergies.filter((s) => s.tier > 0);
  const nearSynergies = useMemo(() => computeNearSynergies(slotCards, seriesMap), [slotCards, seriesMap]);

  const hasUnsavedChanges = useMemo(() => {
    const draftSig = slots.map((x) => x ?? "").join(",");
    const draftAccSig = [...draftAccessoryIds].sort().join(",");
    if (activePreset !== "rep") {
      const preset = arena.myPresets.find((p) => p.presetSlot === activePreset);
      if (!preset) return filledCount > 0;
      return (
        preset.slotCardIds.join(",") !== draftSig ||
        [...preset.equippedAccessoryIds].sort().join(",") !== draftAccSig ||
        deckName.trim() !== preset.deckName
      );
    }
    if (!arena.myDeck) return filledCount > 0;
    const savedSig = arena.myDeck.slotCardIds.join(",");
    const savedAccSig = [...arena.myDeck.equippedAccessoryIds].sort().join(",");
    return savedSig !== draftSig || savedAccSig !== draftAccSig || deckName.trim() !== arena.myDeck.deckName;
  }, [activePreset, arena.myDeck, arena.myPresets, slots, draftAccessoryIds, deckName, filledCount]);

  const placedCharKeys = useMemo(() => {
    const map = new Map<string, number>();
    slotCards.forEach((c, i) => {
      if (c) map.set(getCardCharacterKey(c), i);
    });
    return map;
  }, [slotCards]);

  const neededPartnerKeys = useMemo(() => {
    const set = new Set<string>();
    for (const c of slotCards) {
      if (!c) continue;
      for (const pk of c.partnerKeys ?? []) {
        if (!placedCharKeys.has(pk)) set.add(pk);
      }
    }
    return set;
  }, [slotCards, placedCharKeys]);

  const partnerSourceCard = partnerSourceCardId ? (cardMap.get(partnerSourceCardId) ?? null) : null;
  const partnerSourceKeys = useMemo(() => {
    if (!partnerSourceCard) return null;
    const set = new Set<string>(partnerSourceCard.partnerKeys ?? []);
    const srcOwnKey = getCardCharacterKey(partnerSourceCard);
    for (const c of arena.cards) {
      if ((c.partnerKeys ?? []).includes(srcOwnKey)) {
        set.add(getCardCharacterKey(c));
      }
    }
    set.delete(srcOwnKey);
    return set;
  }, [partnerSourceCard, arena.cards]);

  const urPlacedIdx = useMemo(() => slotCards.findIndex((c) => c?.rarity === "UR"), [slotCards]);

  const handleSlotClick = (idx: number) => {
    cue("tap");
    if (activeSlotIdx === idx) {
      setActiveSlotIdx(null);
      return;
    }
    if (activeSlotIdx === null) {
      setActiveSlotIdx(idx);
      return;
    }
    const fromId = slots[activeSlotIdx];
    const toId = slots[idx];
    if (fromId !== null || toId !== null) {
      setSlots((prev) => {
        const copy = [...prev];
        copy[activeSlotIdx] = toId;
        copy[idx] = fromId;
        return copy;
      });
      setActiveSlotIdx(null);
    } else {
      setActiveSlotIdx(idx);
    }
  };

  const toggleOrPlaceCard = (card: DeckCard) => {
    const existingIdx = slots.indexOf(card.id);
    if (existingIdx >= 0) {
      cue("tap");
      if (activeSlotIdx !== null && existingIdx !== activeSlotIdx) {
        setSlots((prev) => {
          const copy = [...prev];
          const tmp = copy[activeSlotIdx];
          copy[activeSlotIdx] = copy[existingIdx];
          copy[existingIdx] = tmp;
          return copy;
        });
        setActiveSlotIdx(null);
        return;
      }
      setSlots((prev) => prev.map((id, i) => (i === existingIdx ? null : id)));
      setActiveSlotIdx(null);
      return;
    }

    const targetIdx = activeSlotIdx !== null ? activeSlotIdx : slots.findIndex((id) => id === null);
    if (targetIdx < 0) {
      toast.info("5개 슬롯이 모두 찼어요. 교체할 슬롯을 먼저 선택하거나 비워 주세요.");
      return;
    }

    const replacedCard = slotCards[targetIdx];
    const replacedCost = replacedCard?.cost ?? 0;
    const nextCost = usedCost - replacedCost + card.cost;
    if (nextCost > MAX_DECK_COST) {
      toast.error(`코스트 상한(${MAX_DECK_COST})을 초과해요! (배치 시 ${nextCost}코스트)`);
      return;
    }

    const ck = getCardCharacterKey(card);
    const sameCharSlot = placedCharKeys.get(ck);
    if (sameCharSlot !== undefined && sameCharSlot !== targetIdx) {
      toast.error("같은 캐릭터의 다른 버전(각성·폼 체인지)은 한 덱에 동시에 배치할 수 없어요.");
      return;
    }

    if (card.rarity === "UR" && urPlacedIdx >= 0 && urPlacedIdx !== targetIdx) {
      toast.error(`UR 신화 등급 에이스는 한 덱에 최대 ${MAX_UR_PER_DECK}장까지만 편성할 수 있어요.`);
      return;
    }

    cue("tap");
    setSlots((prev) => prev.map((id, i) => (i === targetIdx ? card.id : id)));
    setActiveSlotIdx(null);
  };

  const handleAutoRecommend = () => {
    let counterCards: DeckCard[] | undefined;
    if (recMode === "counter") {
      const topOpponent = arena.coworkerDecks.find((d) => d.slotCardIds.length === 5);
      if (topOpponent) {
        counterCards = topOpponent.slotCardIds
          .map((id) => cardMap.get(id))
          .filter((c): c is DeckCard => Boolean(c));
      }
    }
    const best = recommendBestDeck(arena.cards, ownedProgressMap, seriesMap, {
      mode: recMode,
      counterCards,
      equippedAccessories: equippedAccEntries,
    });
    if (!best) {
      toast.error("15코스트·중복 인물 제한 규칙으로 5장을 채울 카드가 아직 부족해요.");
      return;
    }
    cue("tap");
    setSlots(best.map((c) => c.id));
    const modeLabel =
      recMode === "synergy" ? "시너지 집중" : recMode === "counter" ? "상위 랭커 카운터" : "밸런스";
    toast.success(`[${modeLabel}] 추천 15코스트 덱을 편성했어요! (UR 1장 제한·인물 중복 방지 적용)`);
  };

  const handleRestoreRepDeck = () => {
    if (!arena.myDeck) return;
    cue("tap");
    setActivePreset("rep");
    setSlots(arena.myDeck.slotCardIds.slice(0, DECK_SIZE));
    setDraftAccessoryIds(arena.myDeck.equippedAccessoryIds.slice(0, 2));
    setDeckName(arena.myDeck.deckName);
  };

  const handleLoadPreset = (slotNum: DeckPresetSlot) => {
    const preset = arena.myPresets.find((p) => p.presetSlot === slotNum);
    cue("tap");
    setActivePreset(slotNum);
    if (preset) {
      setSlots(preset.slotCardIds.slice(0, DECK_SIZE));
      setDraftAccessoryIds(preset.equippedAccessoryIds.slice(0, 2));
      setDeckName(preset.deckName);
      toast.info(`프리셋 ${slotNum} [${preset.deckName}] 구성을 불러왔어요.`);
    } else {
      toast.info(`프리셋 ${slotNum}이 비어 있어요. 현재 편성 후 [프리셋 ${slotNum}에 저장]을 눌러 보세요.`);
    }
  };

  const handleSavePreset = async (slotNum: DeckPresetSlot) => {
    if (savingPreset) return;
    if (!validation.ok) {
      toast.error(validation.errorReason ?? "5장 편성 규칙을 먼저 맞춰 주세요.");
      return;
    }
    const cleanIds = slots.filter((x): x is string => Boolean(x));
    setSavingPreset(slotNum);
    const res = await saveDeckPreset(slotNum, deckName || `전술 프리셋 ${slotNum}`, cleanIds, draftAccessoryIds);
    setSavingPreset(null);
    if (!res.ok) {
      toast.error(res.msg);
      return;
    }
    cue("win");
    toast.success(`프리셋 ${slotNum} 저장 완료! (전투력 ${res.preset.powerScore.toLocaleString()})`);
  };

  const handleSave = async () => {
    if (saving) return;
    if (!validation.ok) {
      toast.error(validation.errorReason ?? "덱 편성 규칙을 확인해 주세요.");
      return;
    }
    const cleanIds = slots.filter((x): x is string => Boolean(x));
    setSaving(true);
    const res = await saveRepresentativeDeck(deckName, cleanIds);
    let finalPower = res.ok ? res.powerScore : 0;
    if (res.ok && activePreset === "rep") {
      const savedAccSig = [...(arena.myDeck?.equippedAccessoryIds ?? [])].sort().join(",");
      const draftAccSig = [...draftAccessoryIds].sort().join(",");
      if (savedAccSig !== draftAccSig && draftAccessoryIds.length > 0) {
        const accRes = await setDeckAccessories(draftAccessoryIds);
        if (accRes.ok && typeof accRes.powerScore === "number") finalPower = accRes.powerScore;
      }
    }
    setSaving(false);
    if (!res.ok) {
      toast.error(res.msg);
      return;
    }
    cue("win");
    toast.success(`대표 방어 덱 저장 완료! (${res.totalCost}코스트 · 전투력 ${finalPower.toLocaleString()})`);
  };

  const handleToggleAccessory = async (accId: string) => {
    if (savingAcc) return;
    const next = equippedAccIds.includes(accId)
      ? equippedAccIds.filter((id) => id !== accId)
      : equippedAccIds.length < 2
        ? [...equippedAccIds, accId]
        : null;
    if (next === null) {
      toast.info("악세서리는 최대 2개까지 장착할 수 있어요. 기존 장신구를 먼저 해제해 주세요.");
      return;
    }
    if (activePreset !== "rep") {
      cue("tap");
      setDraftAccessoryIds(next);
      toast.info(
        equippedAccIds.includes(accId)
          ? `프리셋 ${activePreset} 장신구를 해제했어요. [프리셋 ${activePreset}에 저장]을 눌러 반영하세요.`
          : `프리셋 ${activePreset} 장신구에 추가했어요. [프리셋 ${activePreset}에 저장]을 눌러 반영하세요.`,
      );
      return;
    }
    if (!arena.myDeck) {
      toast.info("먼저 대표 5인 덱을 저장한 뒤 악세서리를 장착해 주세요!");
      return;
    }
    setSavingAcc(true);
    const res = await setDeckAccessories(next);
    setSavingAcc(false);
    if (!res.ok) {
      toast.error(res.msg);
      return;
    }
    setDraftAccessoryIds(res.equippedAccessoryIds);
    cue("tap");
    toast.success(
      equippedAccIds.includes(accId) ? "악세서리 장착을 해제했어요." : "대표 덱에 악세서리를 장착했어요!",
    );
  };

  const applyNearSynergyFilter = (kind: "series" | "class" | "partner", key: string) => {
    cue("tap");
    setQuery("");
    setRarityFilter("all");
    setCostFilter("all");
    setTraitFilter("all");
    if (kind === "partner") {
      const [, srcCardId] = key.split(":");
      setPartnerSourceCardId(srcCardId || null);
      setSeriesFilter("all");
      setClassFilter("all");
    } else if (kind === "series") {
      setPartnerSourceCardId(null);
      setSeriesFilter(key);
      setClassFilter("all");
    } else {
      setPartnerSourceCardId(null);
      setClassFilter(key as CardClass);
      setSeriesFilter("all");
    }
    setVisibleOwned(60);
  };

  const ownedByWorld = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of ownedCards) {
      map.set(c.seriesId, (map.get(c.seriesId) ?? 0) + 1);
    }
    return map;
  }, [ownedCards]);

  const filteredOwned = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    const list = ownedCards.filter((c) => {
      const ck = getCardCharacterKey(c);
      if (partnerSourceKeys && !partnerSourceKeys.has(ck)) return false;
      if (seriesFilter !== "all" && c.seriesId !== seriesFilter) return false;
      if (rarityFilter !== "all" && c.rarity !== rarityFilter) return false;
      if (classFilter !== "all" && !c.classes.includes(classFilter)) return false;
      if (costFilter !== "all" && c.cost !== costFilter) return false;
      if (traitFilter === "form" && !c.formTag) return false;
      if (traitFilter === "partner" && (c.partnerKeys?.length ?? 0) === 0) return false;
      if (traitFilter === "deck_partner") {
        const matches = neededPartnerKeys.has(ck) || (c.partnerKeys ?? []).some((pk) => placedCharKeys.has(pk));
        if (!matches) return false;
      }
      if (q) {
        const sName = seriesMap.get(c.seriesId)?.name.toLowerCase() ?? "";
        const hit =
          c.name.toLowerCase().includes(q) ||
          c.title.toLowerCase().includes(q) ||
          c.skillName.toLowerCase().includes(q) ||
          sName.includes(q);
        if (!hit) return false;
      }
      return true;
    });
    if (sortMode === "default") return list;
    return [...list].sort((a, b) => {
      if (sortMode === "rarity") return RARITY_ORDER[a.rarity] - RARITY_ORDER[b.rarity] || b.cost - a.cost || b.baseAtk - a.baseAtk;
      if (sortMode === "atk") return b.baseAtk - a.baseAtk || RARITY_ORDER[a.rarity] - RARITY_ORDER[b.rarity];
      if (sortMode === "spd") return b.baseSpd - a.baseSpd || RARITY_ORDER[a.rarity] - RARITY_ORDER[b.rarity];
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
    ownedCards,
    arena.myCards,
    partnerSourceKeys,
    seriesFilter,
    rarityFilter,
    classFilter,
    costFilter,
    traitFilter,
    neededPartnerKeys,
    placedCharKeys,
    sortMode,
    deferredQuery,
    seriesMap,
  ]);

  const pagedOwned = filteredOwned.slice(0, visibleOwned);
  const hasDeckFilters =
    query.trim().length > 0 ||
    partnerSourceCardId !== null ||
    seriesFilter !== "all" ||
    rarityFilter !== "all" ||
    classFilter !== "all" ||
    costFilter !== "all" ||
    traitFilter !== "all" ||
    sortMode !== "default";
  const resetDeckFilters = () => {
    setQuery("");
    setPartnerSourceCardId(null);
    setSeriesFilter("all");
    setRarityFilter("all");
    setClassFilter("all");
    setCostFilter("all");
    setTraitFilter("all");
    setSortMode("default");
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
      "min-h-10 shrink-0 rounded-lg border px-3 text-[0.8125rem] font-bold whitespace-nowrap transition-colors sm:text-sm",
      active
        ? "border-ink bg-primary text-primary-foreground"
        : "border-control bg-field text-foreground hover:bg-muted",
    );

  return (
    <div className="space-y-4">
      {/* Preset Bar: Defense Representative Deck + 3 Tactical Presets */}
      <section aria-label="덱 프리셋 전환" className="ink-box flex flex-wrap items-center justify-between gap-2.5 rounded-2xl bg-card p-3">
        <ScrollStrip ariaLabel="덱 프리셋 목록" scrollerClassName="gap-1.5">
          <button
            type="button"
            aria-pressed={activePreset === "rep"}
            onClick={handleRestoreRepDeck}
            className={chipClass(activePreset === "rep")}
          >
            🛡️ 대표 방어 덱{arena.myDeck ? ` (${arena.myDeck.totalCost}코)` : ""}
          </button>
          {([1, 2, 3] as const).map((slotNum) => {
            const pr = arena.myPresets.find((p) => p.presetSlot === slotNum);
            return (
              <button
                key={slotNum}
                type="button"
                aria-pressed={activePreset === slotNum}
                onClick={() => handleLoadPreset(slotNum)}
                className={chipClass(activePreset === slotNum)}
              >
                ⚔️ 프리셋 {slotNum}{pr ? ` · ${pr.deckName}` : " (비어 있음)"}
              </button>
            );
          })}
        </ScrollStrip>

        <div className="flex flex-wrap items-center gap-1.5">
          {activePreset !== "rep" && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-10 bg-field text-xs font-bold"
              disabled={!validation.ok || savingPreset !== null}
              onClick={() => void handleSavePreset(activePreset)}
            >
              <Save className="size-3.5" aria-hidden />
              {savingPreset === activePreset ? "저장 중…" : `프리셋 ${activePreset}에 저장`}
            </Button>
          )}
          {hasUnsavedChanges && arena.myDeck && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-10 bg-field text-xs font-bold"
              onClick={handleRestoreRepDeck}
            >
              <RotateCcw className="size-3.5" aria-hidden />
              대표 덱 복원
            </Button>
          )}
        </div>
      </section>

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
            <span
              className={cn(
                "rounded-lg border px-2.5 py-1.5 text-xs font-black tabular-nums sm:text-[0.8125rem]",
                validation.urCount > MAX_UR_PER_DECK
                  ? "border-danger-line bg-danger-soft text-danger"
                  : "border-border bg-field text-subtle",
              )}
            >
              UR {validation.urCount}/{MAX_UR_PER_DECK}
            </span>
            {hasUnsavedChanges && (
              <span className="rounded-sm border border-warn-line bg-warn-soft px-2 py-1 text-xs font-black text-warn-ink">
                저장 필요
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <div className="flex items-center gap-1 rounded-lg border border-border bg-well p-0.5">
              {(
                [
                  ["balanced", "밸런스"],
                  ["synergy", "시너지"],
                  ["counter", "카운터"],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={recMode === mode}
                  onClick={() => setRecMode(mode)}
                  className={cn(
                    "min-h-10 rounded-md px-2.5 text-xs font-bold transition-colors sm:text-[0.8125rem]",
                    recMode === mode ? "bg-primary text-primary-foreground" : "text-subtle hover:text-foreground",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <Button type="button" variant="outline" className="min-h-10 bg-field font-bold" onClick={handleAutoRecommend}>
              <Wand2 className="size-4" aria-hidden />
              자동 편성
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
              disabled={saving || !validation.ok}
              onClick={handleSave}
            >
              <Save className="size-4" aria-hidden />
              {saving ? "저장 중…" : "대표 방어 덱 저장"}
            </Button>
          </div>
        </div>

        {!validation.ok && filledCount === DECK_SIZE && validation.errorReason && (
          <p className="rounded-xl border border-danger-line bg-danger-soft px-3 py-2 text-sm font-bold text-danger">
            ⚠️ {validation.errorReason}
          </p>
        )}

        {activeSlotIdx !== null ? (
          <div className="flex min-h-10 flex-wrap items-center justify-between gap-2 rounded-xl border border-primary bg-primary-soft px-3 py-1.5 text-[0.8125rem] sm:text-sm">
            <span className="font-bold text-foreground">
              {slotCards[activeSlotIdx]
                ? `✦ [${SLOT_LABELS[activeSlotIdx]} · ${slotCards[activeSlotIdx]!.name}] 선택됨 — 다른 슬롯을 클릭해 자리를 바꾸거나, 아래 보유 카드를 클릭해 교체하세요.`
                : `✦ [${SLOT_LABELS[activeSlotIdx]}] 빈 슬롯 선택됨 — 다른 슬롯 카드를 클릭해 여기로 옮기거나, 아래 보유 카드를 클릭해 배치하세요.`}
            </span>
            <button
              type="button"
              onClick={() => setActiveSlotIdx(null)}
              className="min-h-10 shrink-0 rounded-md border border-control bg-field px-3 py-1 text-xs font-extrabold text-foreground hover:bg-muted"
            >
              선택 해제
            </button>
          </div>
        ) : (
          <div className="space-y-1.5 text-[0.8125rem] text-subtle sm:text-sm">
            <p>
              <strong>1~2번(전열)</strong>은 🛡️수호·👊무투, <strong>4~5번(후열)</strong>은 🔮술사·🎯전술·💚지원을 추천해요.{" "}
              <strong>슬롯 카드를 클릭</strong>하면 자리 이동·상세·빼기를 할 수 있어요. (동일 인물 중복 금지 · UR 최대 1장)
            </p>
            <p className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-border bg-well px-2.5 py-1 text-xs font-bold text-foreground sm:text-[0.8125rem]">
              <span className="rounded-sm bg-secondary px-1.5 py-0.5 text-xs font-black text-secondary-foreground">
                상성
              </span>
              <span>{CLASS_TRIANGLE_SUMMARY}</span>
            </p>
          </div>
        )}

        {/* 5 Slots Grid — Click-to-Select / Swap / Remove Flow (Zero bottom button clutter) */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
          {SLOT_LABELS.map((label, idx) => {
            const card = slotCards[idx];
            const isTarget = activeSlotIdx === idx;
            const activeHasCard = activeSlotIdx !== null && Boolean(slotCards[activeSlotIdx]);
            const isSwapCandidate = activeSlotIdx !== null && activeSlotIdx !== idx && (activeHasCard || Boolean(card));
            const prog = card ? arena.myCards[card.id] : undefined;
            const series = card ? seriesMap.get(card.seriesId) : undefined;
            const artUrl = card?.imagePath ? arena.artUrls[card.imagePath] : undefined;

            return (
              <div
                key={label}
                className={cn(
                  "flex flex-col gap-1.5 rounded-2xl border-[1.5px] p-2 transition-colors",
                  isTarget
                    ? "border-primary bg-primary-soft"
                    : isSwapCandidate
                      ? "border-dashed border-primary-line bg-primary-soft/45"
                      : "border-border bg-well",
                )}
              >
                <div className="flex min-h-7 items-center justify-between gap-1 px-0.5">
                  <span className="truncate text-xs font-black text-foreground sm:text-[0.8125rem]">{label}</span>
                  {isTarget ? (
                    <span className="shrink-0 rounded-sm bg-primary px-1.5 py-0.5 text-xs leading-none font-black text-primary-foreground">
                      선택됨
                    </span>
                  ) : (
                    isSwapCandidate && (
                      <span className="shrink-0 rounded-sm bg-accent px-1.5 py-0.5 text-xs leading-none font-black text-accent-foreground">
                        {card && activeHasCard ? "⇄ 교체" : "↳ 이동"}
                      </span>
                    )
                  )}
                </div>

                {card ? (
                  <div className="relative flex-1">
                    <AllStarCard
                      card={card}
                      series={series}
                      progress={prog}
                      artUrl={artUrl}
                      compact
                      selected={isTarget}
                      badgeText={
                        isSwapCandidate
                          ? activeHasCard
                            ? `⇄ ${activeSlotIdx! + 1}번과 교체`
                            : "↳ 빈 슬롯으로"
                          : undefined
                      }
                      onClick={() => handleSlotClick(idx)}
                    />
                    {isTarget && (
                      <div className="absolute inset-x-1.5 bottom-1.5 z-20 flex flex-col gap-1 rounded-lg border border-white/25 bg-(--arena-well)/95 p-1.5 shadow-lg">
                        <span className="block text-center text-xs font-extrabold text-(--arena-gold)">
                          다른 슬롯 클릭 시 자리 이동
                        </span>
                        <div className="grid grid-cols-2 gap-1">
                          <button
                            type="button"
                            onClick={() => onInspectCard(card)}
                            className="inline-flex min-h-10 items-center justify-center gap-1 rounded-md border border-white/25 bg-(--arena-top) px-2 text-xs font-black text-(--arena-ink) hover:brightness-110"
                          >
                            <Info className="size-3.5 shrink-0" aria-hidden />
                            상세
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              cue("tap");
                              setSlots((prev) => prev.map((id, i) => (i === idx ? null : id)));
                              setActiveSlotIdx(null);
                            }}
                            className="inline-flex min-h-10 items-center justify-center gap-1 rounded-md border border-danger bg-danger px-2 text-xs font-black text-danger-foreground hover:brightness-105"
                          >
                            <X className="size-3.5 shrink-0" aria-hidden />
                            빼기
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSlotClick(idx)}
                    className={cn(
                      "grid min-h-[248px] flex-1 place-items-center rounded-xl border-[1.5px] border-dashed p-3 text-center text-[0.8125rem] font-bold transition-colors sm:text-sm",
                      isSwapCandidate
                        ? "border-primary bg-primary-soft/60 text-foreground"
                        : isTarget
                          ? "border-primary bg-field text-primary"
                          : "border-control bg-field/60 text-subtle hover:bg-field",
                    )}
                  >
                    <span className="whitespace-pre-line">
                      {isSwapCandidate
                        ? `↳ ${activeSlotIdx! + 1}번 카드를\n여기로 이동`
                        : isTarget
                          ? "아래 보유 카드에서\n배치할 카드를 클릭하세요"
                          : "+ 빈 슬롯\n(클릭하여 선택)"}
                    </span>
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Active & Clickable Near-Synergies Bar */}
        <div className="space-y-2 rounded-xl border border-border bg-field p-3">
          <div className="flex items-center gap-1.5 text-[0.8125rem] font-black text-foreground sm:text-sm">
            <Sparkles className="size-3.5 text-primary" aria-hidden />
            발동 시너지 ({activeSynergies.length}개 활성)
          </div>
          {activeSynergies.length === 0 ? (
            <p className="text-[0.8125rem] text-subtle sm:text-sm">
              같은 작품 캐릭터 2명 이상 또는 같은 클래스(검호·무투가·술사 등) 2명 이상을 함께 배치하면 시너지가 켜져요!
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {activeSynergies.map((syn) => (
                <span
                  key={`${syn.kind}-${syn.key}`}
                  title={syn.description}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-extrabold sm:text-[0.8125rem]",
                    syn.tier >= 3
                      ? "border-warn-line bg-warn-soft text-warn-ink"
                      : syn.tier === 2
                        ? "border-primary-line bg-secondary text-secondary-foreground"
                        : "border-control bg-well text-foreground",
                  )}
                >
                  <span aria-hidden>{syn.emblem}</span>
                  <span>{syn.label}</span>
                  <span className="rounded-sm bg-background/70 px-1.5 py-0.5 text-xs font-black tabular-nums">
                    {syn.count}인 (T{syn.tier})
                  </span>
                </span>
              ))}
            </div>
          )}

          {nearSynergies.length > 0 && (
            <div className="border-t border-border pt-2">
              <div className="mb-1.5 text-xs font-bold text-subtle sm:text-[0.8125rem]">
                💡 1명만 더 넣으면 켜지는/강화되는 시너지 (클릭 시 아래 목록 자동 필터)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {nearSynergies.map((ns) => (
                  <button
                    key={`near-${ns.kind}-${ns.key}`}
                    type="button"
                    onClick={() => applyNearSynergyFilter(ns.kind, ns.key)}
                    className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-dashed border-primary-line bg-primary-soft/60 px-2.5 py-1 text-xs font-bold text-foreground transition-colors hover:bg-primary-soft sm:text-[0.8125rem]"
                  >
                    <span aria-hidden>{ns.emblem}</span>
                    <span>{ns.label}</span>
                    <span className="text-primary tabular-nums">
                      ({ns.count}/{ns.nextThreshold})
                    </span>
                  </button>
                ))}
              </div>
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
            <p className="text-[0.8125rem] text-subtle sm:text-sm">
              출석·주간 미션·파편 교환으로 얻은 장신구를 최대 2개 장착해 아군 전체 버프 및 전투력 보너스를 적용하세요.
            </p>
          </div>
          {!arena.myDeck && (
            <span className="rounded-sm bg-warn-soft px-2 py-0.5 text-xs font-bold text-warn-ink">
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
                  "flex items-center justify-between gap-2 rounded-xl border-[1.5px] p-3 text-[0.8125rem] sm:text-sm",
                  eq ? "border-primary-line bg-primary-soft" : "border-dashed border-control bg-well text-subtle",
                )}
              >
                {eq ? (
                  <>
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="text-2xl" aria-hidden>{eq.accessory.emblem}</span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded-sm bg-primary px-1.5 py-0.5 text-xs font-black text-primary-foreground">
                            {eq.accessory.rarity}
                          </span>
                          <strong className="truncate font-black text-foreground">{eq.accessory.name}</strong>
                          <span className="text-xs font-bold text-warn-ink">★{eq.stars}</span>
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
                      className="min-h-10 shrink-0 bg-field px-2.5 text-xs font-bold"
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
                    "flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-left text-[0.8125rem] transition-colors sm:text-sm",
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
                    <div className="text-xs font-bold text-subtle whitespace-nowrap">
                      {formatAccessoryBonus(acc, prog?.stars ?? 1)} {isEquipped ? "· 장착 중" : ""}
                    </div>
                  </div>
                </button>
              );
            })}
          </ScrollStrip>
        ) : (
          <p className="text-sm text-subtle">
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
            <span className="text-[0.8125rem] text-subtle sm:text-sm">
              {activeSlotIdx !== null
                ? `${SLOT_LABELS[activeSlotIdx]}에 넣을 카드를 선택 중이에요.`
                : "카드를 클릭해 빈 슬롯에 넣거나 뺄 수 있어요."}
            </span>
          </div>

          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" aria-hidden />
              <Input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setVisibleOwned(60);
                }}
                placeholder="보유 캐릭터, 작품명, 필살기 검색…"
                aria-label="보유 카드 검색"
                className="h-10 bg-field pl-9"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
              <CardFilterDropdown
                label="세계관"
                value={seriesFilter}
                defaultValue="all"
                contentClassName="min-w-64"
                options={[
                  { value: "all", label: "전체", badge: String(ownedCards.length) },
                  ...arena.series
                    .filter((s) => (ownedByWorld.get(s.id) ?? 0) > 0 || seriesFilter === s.id)
                    .map((s) => ({
                      value: s.id,
                      label: `${s.emblem} ${s.name}`,
                      badge: String(ownedByWorld.get(s.id) ?? 0),
                    })),
                ]}
                onChange={(v) => {
                  setSeriesFilter(v);
                  setVisibleOwned(60);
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
                  setVisibleOwned(60);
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
                  setVisibleOwned(60);
                }}
              />
              <CardFilterDropdown
                label="코스트"
                value={String(costFilter)}
                defaultValue="all"
                options={[
                  { value: "all", label: "전체" },
                  ...[6, 5, 4, 3, 2, 1].map((c) => ({ value: String(c), label: `${c}코스트` })),
                ]}
                onChange={(v) => {
                  setCostFilter(v === "all" ? "all" : Number(v));
                  setVisibleOwned(60);
                }}
              />
              <CardFilterDropdown
                label="특성"
                value={traitFilter}
                defaultValue="all"
                options={[
                  { value: "all", label: "전체" },
                  { value: "deck_partner", label: "🔗 현재 덱과 공명" },
                  { value: "form", label: "✦ 변신·폼 보유" },
                  { value: "partner", label: "🔗 합체·유대 보유" },
                ]}
                onChange={(v) => {
                  setTraitFilter(v as "all" | "deck_partner" | "form" | "partner");
                  setVisibleOwned(60);
                }}
              />
              <CardFilterDropdown
                label="정렬"
                value={sortMode}
                defaultValue="default"
                options={SORT_CHIPS.map((o) => ({ value: o.id, label: o.label }))}
                onChange={(v) => {
                  setSortMode(v as OwnedSortMode);
                  setVisibleOwned(60);
                }}
              />
              {hasDeckFilters && (
                <Button
                  type="button"
                  variant="outline"
                  className="col-span-2 min-h-10 bg-field px-3 text-[0.8125rem] font-bold sm:col-span-1 sm:text-sm"
                  onClick={resetDeckFilters}
                >
                  ↺ 초기화
                </Button>
              )}
            </div>
          </div>
          {partnerSourceCard && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary-line bg-primary-soft px-3 py-1.5 text-xs font-bold text-foreground sm:text-[0.8125rem]">
              <span>
                🔗 <strong>{partnerSourceCard.name}</strong>의 합체·유대 공명 파트너만 표시 중이에요.
              </span>
              <button
                type="button"
                onClick={() => setPartnerSourceCardId(null)}
                className="min-h-10 rounded-md border border-control bg-field px-2.5 text-xs font-extrabold hover:bg-muted"
              >
                전체 보기
              </button>
            </div>
          )}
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
              const replacedCard = activeSlotIdx !== null ? slotCards[activeSlotIdx] : null;
              const replacedCost = replacedCard?.cost ?? 0;
              const budgetLeft = MAX_DECK_COST - usedCost + replacedCost;
              const tooExpensive =
                !inDeck && (filledCount < DECK_SIZE || activeSlotIdx !== null) && card.cost > budgetLeft;
              const cardCharKey = getCardCharacterKey(card);
              const sameCharSlot = placedCharKeys.get(cardCharKey);
              const dupCharBlocked =
                !inDeck && sameCharSlot !== undefined && sameCharSlot !== (activeSlotIdx ?? -1);
              const urBlocked =
                !inDeck &&
                card.rarity === "UR" &&
                urPlacedIdx >= 0 &&
                urPlacedIdx !== (activeSlotIdx ?? -1);
              const isDeckPartner =
                !inDeck &&
                (neededPartnerKeys.has(cardCharKey) ||
                  (card.partnerKeys ?? []).some((pk) => placedCharKeys.has(pk)));

              const badgeText = inDeck
                ? `${slotIdx + 1}번 배치`
                : dupCharBlocked
                  ? "동일 인물 배치됨"
                  : urBlocked
                    ? "UR 1장 제한"
                    : tooExpensive
                      ? "코스트 초과"
                      : isDeckPartner
                        ? "🔗 공명 파트너"
                        : undefined;

              return (
                <AllStarCard
                  key={card.id}
                  card={card}
                  series={series}
                  progress={prog}
                  artUrl={artUrl}
                  selected={inDeck}
                  badgeText={badgeText}
                  className={cn((tooExpensive || dupCharBlocked || urBlocked) && "opacity-60")}
                  onClick={() => toggleOrPlaceCard(card)}
                  onInspect={() => onInspectCard(card)}
                />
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
