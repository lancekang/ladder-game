"use client";

import { useMemo, useRef, useState } from "react";
import { FlaskConical, Minus, Plus, RotateCcw, Shield, Sparkles, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { askConfirm } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import {
  type CardRarity,
  type DeckCard,
  type DeckSeries,
  RARITY_ORDER,
  SYNTHESIS_RECIPES,
  SYNTHESIS_RECIPE_BY_SOURCE,
  type SynthesisSourceRarity,
  calcSynthesisFoilChance,
} from "@/lib/card-battle";
import { celebrate, flashScreen } from "@/lib/celebrate";
import {
  type SynthesisResult,
  batchSynthesizeSurplusCards,
  synthesizeDeckCards,
  useDeckArena,
} from "@/lib/deck-arena";
import { cue } from "@/lib/play";
import { cn } from "@/lib/utils";
import { AllStarCard } from "./allstar-card";
import { CardFilterDropdown } from "./card-filter-dropdown";
import styles from "./deck-card.module.css";

const RARITY_BADGE_STYLE: Record<CardRarity, string> = {
  UR: "border-hot bg-hot text-hot-foreground",
  SSR: "border-warn-line bg-warn-soft text-warn-ink",
  SR: "border-primary-line bg-primary text-primary-foreground",
  R: "border-control bg-info text-info-foreground",
  N: "border-control bg-well text-subtle",
};

export function CardSynthesisTab({
  cardMap,
  seriesMap,
  onInspectCard,
  onGoPackShop,
}: {
  cardMap: ReadonlyMap<string, DeckCard>;
  seriesMap: ReadonlyMap<string, DeckSeries>;
  onInspectCard: (card: DeckCard) => void;
  onGoPackShop: () => void;
}) {
  const arena = useDeckArena();
  const [sourceRarity, setSourceRarity] = useState<SynthesisSourceRarity>("N");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [seriesFilter, setSeriesFilter] = useState<string>("all");
  const [surplusOnly, setSurplusOnly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lastResult, setLastResult] = useState<SynthesisResult | null>(null);
  const [batchResults, setBatchResults] = useState<SynthesisResult[]>([]);
  const stageRef = useRef<HTMLDivElement>(null);

  const recipe = SYNTHESIS_RECIPE_BY_SOURCE[sourceRarity];

  // Protect any card currently equipped in the representative deck or any saved tactical preset
  const protectedIds = useMemo(() => {
    const set = new Set<string>();
    for (const id of arena.myDeck?.slotCardIds ?? []) set.add(id);
    for (const preset of arena.myPresets) {
      for (const id of preset.slotCardIds) set.add(id);
    }
    return set;
  }, [arena.myDeck, arena.myPresets]);

  // Count selected occurrences per cardId
  const selectedCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const id of selectedIds) {
      m.set(id, (m.get(id) ?? 0) + 1);
    }
    return m;
  }, [selectedIds]);

  // Owned candidates for the active source rarity
  const candidates = useMemo(() => {
    return arena.cards
      .filter((c) => c.rarity === sourceRarity && Boolean(arena.myCards[c.id]))
      .map((card) => {
        const prog = arena.myCards[card.id]!;
        const isProtected = protectedIds.has(card.id);
        const maxUsable = Math.max(0, prog.quantity - (isProtected ? 1 : 0));
        const surplusCount = Math.max(0, prog.quantity - 1);
        const usedCount = selectedCounts.get(card.id) ?? 0;
        return { card, prog, isProtected, maxUsable, surplusCount, usedCount };
      })
      .sort(
        (a, b) =>
          b.surplusCount - a.surplusCount ||
          b.maxUsable - a.maxUsable ||
          a.card.seriesId.localeCompare(b.card.seriesId) ||
          RARITY_ORDER[a.card.rarity] - RARITY_ORDER[b.card.rarity],
      );
  }, [arena.cards, arena.myCards, sourceRarity, protectedIds, selectedCounts]);

  // Per-world usable material counts (for resonance synthesis hunting!)
  const worldUsableMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of candidates) {
      if (item.maxUsable <= 0) continue;
      map.set(item.card.seriesId, (map.get(item.card.seriesId) ?? 0) + item.maxUsable);
    }
    return map;
  }, [candidates]);

  const filteredCandidates = useMemo(() => {
    return candidates.filter((it) => {
      if (seriesFilter !== "all" && it.card.seriesId !== seriesFilter) return false;
      if (surplusOnly && it.surplusCount <= 0) return false;
      return true;
    });
  }, [candidates, seriesFilter, surplusOnly]);

  const surplusPoolCount = useMemo(() => {
    const scope = seriesFilter !== "all" ? filteredCandidates : candidates;
    return scope.reduce((sum, item) => sum + item.surplusCount, 0);
  }, [seriesFilter, filteredCandidates, candidates]);

  const maxAutoBatches = Math.min(10, Math.floor(surplusPoolCount / recipe.requiredCount));

  // Summary counts per recipe tab
  const recipeStats = useMemo(() => {
    const out: Record<SynthesisSourceRarity, { surplus: number; totalUsable: number }> = {
      N: { surplus: 0, totalUsable: 0 },
      R: { surplus: 0, totalUsable: 0 },
      SR: { surplus: 0, totalUsable: 0 },
      SSR: { surplus: 0, totalUsable: 0 },
    };
    for (const c of arena.cards) {
      if (c.rarity === "UR") continue;
      const prog = arena.myCards[c.id];
      if (!prog) continue;
      const keep = protectedIds.has(c.id) ? 1 : 0;
      out[c.rarity].surplus += Math.max(0, prog.quantity - 1);
      out[c.rarity].totalUsable += Math.max(0, prog.quantity - keep);
    }
    return out;
  }, [arena.cards, arena.myCards, protectedIds]);

  // Check if all selected materials share the exact same world (resonance synthesis!)
  const selectedSeriesSet = useMemo(() => {
    const set = new Set<string>();
    for (const id of selectedIds) {
      const c = cardMap.get(id);
      if (c) set.add(c.seriesId);
    }
    return set;
  }, [selectedIds, cardMap]);

  const resonanceSeries =
    selectedIds.length === recipe.requiredCount && selectedSeriesSet.size === 1
      ? seriesMap.get([...selectedSeriesSet][0]) ?? null
      : null;

  const foilMaterialCount = useMemo(() => {
    let cnt = 0;
    for (const id of selectedCounts.keys()) {
      if (arena.myCards[id]?.hasFoil) cnt += 1;
    }
    return cnt;
  }, [selectedCounts, arena.myCards]);

  const foilChancePct = Math.round(calcSynthesisFoilChance(foilMaterialCount) * 100);

  const handleSelectRecipe = (next: SynthesisSourceRarity) => {
    if (next === sourceRarity) return;
    cue("tap");
    setSourceRarity(next);
    setSelectedIds([]);
  };

  const addOne = (cardId: string) => {
    if (selectedIds.length >= recipe.requiredCount) {
      toast.info(`${recipe.sourceRarity} 합성은 최대 ${recipe.requiredCount}장까지 넣을 수 있어요.`);
      return;
    }
    const item = candidates.find((c) => c.card.id === cardId);
    if (!item) return;
    if (item.usedCount >= item.maxUsable) {
      toast.info(
        item.isProtected
          ? "덱·프리셋에 편성된 카드는 최소 1장이 보호되어 여분만 넣을 수 있어요."
          : "보유 수량을 초과해 넣을 수 없어요.",
      );
      return;
    }
    cue("tap");
    setSelectedIds((prev) => [...prev, cardId]);
  };

  const removeOne = (cardId: string) => {
    const idx = selectedIds.lastIndexOf(cardId);
    if (idx < 0) return;
    cue("tap");
    setSelectedIds((prev) => prev.filter((_, i) => i !== idx));
  };

  const autoFill = (includeSingleOwned: boolean) => {
    const pool = filteredCandidates.length > 0 && seriesFilter !== "all" ? filteredCandidates : candidates;
    const picked: string[] = [];
    const remainingBudget = recipe.requiredCount;

    // Pass 1: surplus copies (quantity >= 2)
    for (const item of pool) {
      let avail = item.surplusCount;
      while (avail > 0 && picked.length < remainingBudget) {
        picked.push(item.card.id);
        avail -= 1;
      }
      if (picked.length >= remainingBudget) break;
    }

    // Pass 2 (optional): non-protected 1-copy owned cards
    if (includeSingleOwned && picked.length < remainingBudget) {
      const usedSoFar = new Map<string, number>();
      for (const id of picked) usedSoFar.set(id, (usedSoFar.get(id) ?? 0) + 1);
      for (const item of pool) {
        let left = item.maxUsable - (usedSoFar.get(item.card.id) ?? 0);
        while (left > 0 && picked.length < remainingBudget) {
          picked.push(item.card.id);
          left -= 1;
        }
        if (picked.length >= remainingBudget) break;
      }
    }

    cue("tap");
    setSelectedIds(picked);
    if (picked.length < remainingBudget) {
      toast.info(
        includeSingleOwned
          ? `합성 가능한 ${recipe.sourceRarity} 카드가 ${picked.length}/${remainingBudget}장뿐이에요.`
          : `여분(2장+) 중복 카드가 ${picked.length}/${remainingBudget}장뿐이에요. 필요하면 [미편성 포함 자동 채우기]를 눌러 보세요.`,
      );
    }
  };

  const handleSynthesize = async () => {
    if (busy || selectedIds.length !== recipe.requiredCount) return;

    // Warn via native app modal if any card will drop from owned -> 0 copies
    const losingCards: string[] = [];
    for (const [cardId, useCnt] of selectedCounts.entries()) {
      const prog = arena.myCards[cardId];
      if (prog && prog.quantity - useCnt <= 0) {
        losingCards.push(cardMap.get(cardId)?.name ?? cardId);
      }
    }

    if (losingCards.length > 0) {
      const ok = await askConfirm({
        title: "마지막 1장 카드가 소모됩니다",
        description: `아래 카드를 합성 재료로 쓰면 보유 수량이 0장이 되어 도감 보유 목록에서 빠집니다:\n${losingCards.join(", ")}\n\n계속해서 ${recipe.targetRarity} 카드로 합성할까요?`,
        confirmLabel: "소모하고 합성",
        cancelLabel: "취소",
        tone: "danger",
      });
      if (!ok) return;
    }

    setBusy(true);
    cue("count");
    const res = await synthesizeDeckCards(sourceRarity, selectedIds);
    setBusy(false);

    if (!res.ok) {
      toast.error(res.msg);
      return;
    }

    setSelectedIds([]);
    setBatchResults([]);
    setLastResult(res.result);
    const outCard = cardMap.get(res.result.drawn.cardId);

    if (res.result.targetRarity === "UR" || res.result.targetRarity === "SSR" || res.result.drawn.isFoil) {
      cue("win");
      flashScreen("gold");
      window.setTimeout(() => celebrate(stageRef.current, "fireworks"), 80);
    } else {
      cue("win");
      window.setTimeout(() => celebrate(stageRef.current, "confetti"), 60);
    }

    toast.success(
      `⚗️ 합성 성공! [${res.result.targetRarity}] ${outCard?.name ?? "신규 카드"}${res.result.drawn.isFoil ? " (✨홀로그램!)" : ""} 획득!`,
    );
  };

  const handleBatchSynthesize = async () => {
    if (busy || maxAutoBatches < 2) return;
    const scopeSeries = seriesFilter !== "all" ? seriesMap.get(seriesFilter) : null;
    const ok = await askConfirm({
      title: `여분 ${recipe.sourceRarity} 카드 연속 합성 (×${maxAutoBatches}회)`,
      description: `${scopeSeries ? `${scopeSeries.emblem} ${scopeSeries.name} ` : ""}여분(2장+) ${recipe.sourceRarity} 카드 ${maxAutoBatches * recipe.requiredCount}장을 소모해 ${recipe.targetRarity} 카드 ${maxAutoBatches}장으로 한 번에 합성합니다.\n\n• 동일 세계관 여분부터 자동 묶어 100% 공명을 우선 적용합니다.\n• 모든 보유 카드는 최소 1장씩 안전하게 유지됩니다.`,
      confirmLabel: `${maxAutoBatches}회 연속 합성`,
      cancelLabel: "취소",
      tone: "default",
    });
    if (!ok) return;

    setBusy(true);
    cue("count");
    const res = await batchSynthesizeSurplusCards(
      sourceRarity,
      seriesFilter !== "all" ? seriesFilter : null,
      maxAutoBatches,
    );
    setBusy(false);
    if (!res.ok) {
      toast.error(res.msg);
      return;
    }

    setSelectedIds([]);
    setBatchResults(res.summary.results);
    setLastResult(res.summary.results[res.summary.results.length - 1] ?? null);
    const hasJackpot = res.summary.results.some(
      (r) => r.targetRarity === "UR" || r.targetRarity === "SSR" || r.drawn.isFoil,
    );
    cue("win");
    if (hasJackpot) flashScreen("gold");
    window.setTimeout(() => celebrate(stageRef.current, hasJackpot ? "fireworks" : "confetti"), 80);
    const foilHits = res.summary.results.filter((r) => r.drawn.isFoil).length;
    const resHits = res.summary.results.filter((r) => Boolean(r.resonanceSeriesId)).length;
    toast.success(
      `⚡ 연속 합성 ${res.summary.batchCount}회 완료! (${recipe.targetRarity} ${res.summary.batchCount}장 · 공명 ${resHits}회${foilHits > 0 ? ` · ✨포일 ${foilHits}장` : ""})`,
    );
  };

  const resultCard = lastResult ? (cardMap.get(lastResult.drawn.cardId) ?? null) : null;

  return (
    <div className="space-y-4">
      {/* Recipe Selector Bar (3 → 4 → 5 → 6 escalating count!) */}
      <section className="ink-box space-y-3 rounded-2xl bg-card p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-base font-black md:text-lg">⚗️ 카드 승급 합성소</h2>
            <p className="text-sm text-subtle">
              하위 등급 카드를 모아 상위 등급 카드로 승급하세요!{" "}
              <strong>같은 세계관 재료로 가득 채우면 해당 세계관 상위 카드가 100% 확정</strong>됩니다.
            </p>
          </div>
          <span className="rounded-sm bg-secondary px-2.5 py-1 text-xs font-black text-secondary-foreground">
            등급별 필요 장수: 3 → 4 → 5 → 6장
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="합성 등급 레시피">
          {SYNTHESIS_RECIPES.map((rec) => {
            const active = rec.sourceRarity === sourceRarity;
            const st = recipeStats[rec.sourceRarity];
            const readyBatches = Math.floor(st.surplus / rec.requiredCount);
            return (
              <button
                key={rec.sourceRarity}
                type="button"
                aria-pressed={active}
                onClick={() => handleSelectRecipe(rec.sourceRarity)}
                className={cn(
                  "flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border-[1.5px] p-2.5 text-center transition-colors",
                  active
                    ? "border-ink bg-primary-soft text-foreground shadow-sm"
                    : "border-control bg-field text-foreground hover:bg-muted",
                )}
              >
                <div className="flex items-center gap-1 text-[0.8125rem] font-black sm:text-sm">
                  <span className={cn("rounded-sm border px-1.5 py-0.5 text-xs leading-none", RARITY_BADGE_STYLE[rec.sourceRarity])}>
                    {rec.sourceRarity}
                  </span>
                  <span className="tabular-nums">×{rec.requiredCount}장</span>
                  <span aria-hidden>→</span>
                  <span className={cn("rounded-sm border px-1.5 py-0.5 text-xs leading-none", RARITY_BADGE_STYLE[rec.targetRarity])}>
                    {rec.targetRarity}
                  </span>
                </div>
                <span className="text-xs font-bold text-subtle tabular-nums">
                  여분 {st.surplus}장 · 가능 {readyBatches}회
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Synthesis Altar / Result Stage */}
      <section
        ref={stageRef}
        aria-label="카드 합성 제단"
        className="rounded-2xl border-2 border-(--arena-line) p-4 text-(--arena-ink) shadow-lg sm:p-5"
        style={{
          background:
            "radial-gradient(ellipse at 50% 18%, color-mix(in srgb, var(--arena-glow) 34%, transparent), transparent 68%), linear-gradient(160deg, var(--arena-top), var(--arena))",
        }}
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-sm bg-(--arena-gold) px-2 py-0.5 text-xs font-black text-(--arena-gold-ink) tabular-nums">
                {recipe.sourceRarity} ×{recipe.requiredCount} ▶ {recipe.targetRarity} 1장
              </span>
              {resonanceSeries ? (
                <span className="rounded-sm border border-(--arena-gold) bg-(--arena-well)/90 px-2 py-0.5 text-xs font-black text-(--arena-gold)">
                  {resonanceSeries.emblem} {resonanceSeries.name} 확정 공명!
                </span>
              ) : (
                <span className="rounded-sm border border-white/20 bg-(--arena-well)/75 px-2 py-0.5 text-xs font-bold text-(--arena-muted)">
                  {selectedIds.length === recipe.requiredCount
                    ? "🌐 혼합 세계관 (전체 풀 랜덤)"
                    : `재료 ${selectedIds.length}/${recipe.requiredCount}장 투입 중`}
                </span>
              )}
            </div>
            <p className="text-[0.8125rem] font-semibold text-(--arena-muted) tabular-nums sm:text-sm">
              ✨ 홀로그램(FOIL) 출현율 <strong className="text-(--arena-gold)">{foilChancePct}%</strong>
              {foilMaterialCount > 0 ? ` (포일 재료 ${foilMaterialCount}종 × +4% 반영)` : " (기본 8% · 포일 재료당 +4%, 최대 32%)"}
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="min-h-10 font-bold"
              disabled={busy}
              onClick={() => autoFill(false)}
            >
              <Wand2 className="size-3.5" aria-hidden />
              여분(2장+) 채우기
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-10 border-white/30 bg-(--arena-well)/80 font-bold text-(--arena-ink) hover:bg-(--arena-well)"
              disabled={busy}
              onClick={() => autoFill(true)}
            >
              미편성 포함 채우기
            </Button>
            {selectedIds.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-10 border-white/30 bg-(--arena-well)/80 font-bold text-(--arena-ink) hover:bg-(--arena-well)"
                disabled={busy}
                onClick={() => setSelectedIds([])}
              >
                <RotateCcw className="size-3.5" aria-hidden />
                비우기
              </Button>
            )}
          </div>
        </div>

        {/* Material Slots Grid (3..6 slots) */}
        <div
          className={cn(
            "grid gap-2.5",
            recipe.requiredCount <= 3
              ? "mx-auto max-w-xl grid-cols-3"
              : recipe.requiredCount === 4
                ? "mx-auto max-w-3xl grid-cols-2 sm:grid-cols-4"
                : recipe.requiredCount === 5
                  ? "grid-cols-2 sm:grid-cols-3 md:grid-cols-5"
                  : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-6",
          )}
        >
          {Array.from({ length: recipe.requiredCount }).map((_, idx) => {
            const cardId = selectedIds[idx];
            const card = cardId ? cardMap.get(cardId) : undefined;
            if (!card) {
              return (
                <div
                  key={`empty-${idx}`}
                  className="grid aspect-[3/4] place-items-center rounded-xl border-2 border-dashed border-white/25 bg-(--arena-well)/50 p-2 text-center"
                >
                  <div className="space-y-1">
                    <FlaskConical className="mx-auto size-6 text-(--arena-muted)" aria-hidden />
                    <span className="block text-xs font-bold text-(--arena-muted) tabular-nums">
                      슬롯 {idx + 1}
                    </span>
                  </div>
                </div>
              );
            }
            const series = seriesMap.get(card.seriesId);
            const artUrl = card.imagePath ? arena.artUrls[card.imagePath] : undefined;
            return (
              <div key={`${cardId}-${idx}`} className="relative h-full min-w-0">
                <AllStarCard
                  card={card}
                  series={series}
                  progress={arena.myCards[cardId]}
                  artUrl={artUrl}
                  compact
                  badgeText="제외"
                  onClick={() => {
                    setSelectedIds((prev) => prev.filter((_, i) => i !== idx));
                    cue("tap");
                  }}
                />
              </div>
            );
          })}
        </div>

        {/* Execute Synthesis CTA */}
        <div className="mt-4 flex flex-col items-center justify-center gap-2 sm:flex-row sm:flex-wrap">
          <Button
            type="button"
            variant="cta"
            className="min-h-12 w-full px-8 text-sm font-black sm:w-auto sm:text-base"
            disabled={busy || selectedIds.length !== recipe.requiredCount}
            onClick={() => void handleSynthesize()}
          >
            <Sparkles className="size-4" aria-hidden />
            {busy
              ? "합성 진행 중…"
              : `${recipe.sourceRarity} ${selectedIds.length}/${recipe.requiredCount}장 ▶ ${recipe.targetRarity} 합성하기`}
          </Button>
          {maxAutoBatches >= 2 && (
            <Button
              type="button"
              variant="secondary"
              className="min-h-12 w-full px-6 text-sm font-black sm:w-auto"
              disabled={busy}
              onClick={() => void handleBatchSynthesize()}
            >
              ⚡ 여분 연속 합성 (×{maxAutoBatches}회)
            </Button>
          )}
        </div>

        {/* Batch Synthesis Results Showcase */}
        {batchResults.length > 1 ? (
          <div className="mt-4 space-y-3 rounded-xl border-2 border-(--arena-gold) bg-(--arena-well)/90 p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-sm bg-(--arena-gold) px-2 py-0.5 text-xs font-black text-(--arena-gold-ink) tabular-nums">
                  ⚡ 연속 합성 {batchResults.length}회 완료
                </span>
                <span className="text-xs font-bold text-(--arena-muted) tabular-nums">
                  공명 {batchResults.filter((r) => Boolean(r.resonanceSeriesId)).length}회 · ✨포일{" "}
                  {batchResults.filter((r) => r.drawn.isFoil).length}장
                </span>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="min-h-10 border-white/30 bg-transparent font-bold text-(--arena-ink)"
                onClick={() => {
                  setBatchResults([]);
                  setLastResult(null);
                }}
              >
                결과 닫기
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5">
              {batchResults.map((br, idx) => {
                const bc = cardMap.get(br.drawn.cardId);
                if (!bc) return null;
                return (
                  <div key={`${bc.id}-${idx}`} className={cn(styles.cardReveal, "h-full min-w-0")}>
                    <AllStarCard
                      card={bc}
                      series={seriesMap.get(bc.seriesId)}
                      progress={{
                        cardId: bc.id,
                        quantity: br.drawn.quantity,
                        stars: br.drawn.stars,
                        hasFoil: br.drawn.isFoil || Boolean(arena.myCards[bc.id]?.hasFoil),
                      }}
                      artUrl={bc.imagePath ? arena.artUrls[bc.imagePath] : undefined}
                      forceFoil={br.drawn.isFoil}
                      compact
                      badgeText={br.drawn.isNew ? "NEW!" : br.resonanceSeriesId ? "공명" : undefined}
                      onClick={() => onInspectCard(bc)}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          lastResult && resultCard && (
          <div className="mt-4 rounded-xl border-2 border-(--arena-gold) bg-(--arena-well)/90 p-3.5 sm:p-4">
            <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
              <div className={cn(styles.cardReveal, "w-40 shrink-0 sm:w-44")}>
                <AllStarCard
                  card={resultCard}
                  series={seriesMap.get(resultCard.seriesId)}
                  progress={{
                    cardId: resultCard.id,
                    quantity: lastResult.drawn.quantity,
                    stars: lastResult.drawn.stars,
                    hasFoil: lastResult.drawn.isFoil || Boolean(arena.myCards[resultCard.id]?.hasFoil),
                  }}
                  artUrl={resultCard.imagePath ? arena.artUrls[resultCard.imagePath] : undefined}
                  forceFoil={lastResult.drawn.isFoil}
                  badgeText={
                    lastResult.drawn.isNew
                      ? "NEW!"
                      : lastResult.drawn.shardsGained > 0
                        ? `+${lastResult.drawn.shardsGained} 파편`
                        : "승급!"
                  }
                  onClick={() => onInspectCard(resultCard)}
                />
              </div>
              <div className="min-w-0 flex-1 space-y-1.5 text-center sm:text-left">
                <div className="flex flex-wrap items-center justify-center gap-1.5 sm:justify-start">
                  <span className="rounded-sm bg-(--arena-gold) px-2 py-0.5 text-xs font-black text-(--arena-gold-ink)">
                    🎉 합성 획득 결과
                  </span>
                  {lastResult.resonanceSeriesId && seriesMap.get(lastResult.resonanceSeriesId) && (
                    <span className="rounded-sm border border-white/25 bg-white/10 px-2 py-0.5 text-xs font-bold text-(--arena-ink)">
                      {seriesMap.get(lastResult.resonanceSeriesId)!.emblem}{" "}
                      {seriesMap.get(lastResult.resonanceSeriesId)!.name} 공명 확정
                    </span>
                  )}
                </div>
                <h3 className="text-lg font-black text-white">
                  [{resultCard.rarity}] {resultCard.name}
                  {lastResult.drawn.isFoil ? " ✨홀로그램" : ""}
                </h3>
                <p className="text-sm font-semibold text-(--arena-muted)">{resultCard.title}</p>
                <p className="text-sm leading-relaxed text-(--arena-ink)/90">{resultCard.skillDesc}</p>
                <div className="flex flex-wrap justify-center gap-2 pt-2 sm:justify-start">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="min-h-10 font-bold"
                    onClick={() => onInspectCard(resultCard)}
                  >
                    상세 · 변신 계보 보기
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="min-h-10 border-white/30 bg-transparent font-bold text-(--arena-ink)"
                    onClick={() => setLastResult(null)}
                  >
                    결과 닫기
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )
        )}
      </section>

      {/* Material Picker */}
      <section aria-label="합성 재료 카드 선택" className="space-y-3">
        <div className="ink-box flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card p-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-black md:text-base">
              재료 선택 · 보유 {recipe.sourceRarity} 등급 ({filteredCandidates.length}종)
            </h3>
            <span className="inline-flex items-center gap-1 rounded-lg border border-border bg-well px-2.5 py-1 text-xs font-bold text-subtle">
              <Shield className="size-3.5 text-primary" aria-hidden />
              덱·프리셋 편성 카드 1장 자동 보호
            </span>
          </div>

          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
            <CardFilterDropdown
              label="세계관"
              value={seriesFilter}
              defaultValue="all"
              contentClassName="min-w-64"
              options={[
                { value: "all", label: "🌐 전체 세계관" },
                ...arena.series
                  .filter((s) => (worldUsableMap.get(s.id) ?? 0) > 0 || seriesFilter === s.id)
                  .map((s) => {
                    const cnt = worldUsableMap.get(s.id) ?? 0;
                    return {
                      value: s.id,
                      label: `${s.emblem} ${s.name}`,
                      badge: `${cnt}장${cnt >= recipe.requiredCount ? " · 공명" : ""}`,
                    };
                  }),
              ]}
              onChange={(v) => setSeriesFilter(v)}
            />
            <CardFilterDropdown
              label="조건"
              value={surplusOnly ? "surplus" : "all"}
              defaultValue="all"
              options={[
                { value: "all", label: "전체 보유" },
                { value: "surplus", label: "여분(2장+)만" },
              ]}
              onChange={(v) => setSurplusOnly(v === "surplus")}
            />
            {(seriesFilter !== "all" || surplusOnly) && (
              <Button
                type="button"
                variant="outline"
                className="col-span-2 min-h-10 bg-field px-3 text-[0.8125rem] font-bold sm:col-span-1 sm:text-sm"
                onClick={() => {
                  setSeriesFilter("all");
                  setSurplusOnly(false);
                }}
              >
                ↺ 초기화
              </Button>
            )}
          </div>
        </div>

        {filteredCandidates.length === 0 ? (
          <div className="ink-box space-y-3 rounded-2xl bg-card p-8 text-center text-sm text-subtle">
            <p>
              {surplusOnly
                ? `여분(2장+)으로 보유한 ${recipe.sourceRarity} 카드가 아직 없어요.`
                : `보유한 ${recipe.sourceRarity} 등급 카드가 없어요. 팩을 열어 카드를 모아 보세요!`}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {surplusOnly && (
                <Button type="button" variant="outline" className="min-h-10 bg-field font-bold" onClick={() => setSurplusOnly(false)}>
                  전체 보유 카드 보기
                </Button>
              )}
              <Button type="button" variant="cta" className="min-h-10 font-bold" onClick={onGoPackShop}>
                🎁 팩 개봉소 가기
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {filteredCandidates.map(({ card, prog, isProtected, maxUsable, usedCount }) => {
              const remainingUsable = maxUsable - usedCount;
              const disabledAdd = remainingUsable <= 0 || selectedIds.length >= recipe.requiredCount;
              const badge =
                usedCount > 0
                  ? `${usedCount}장 투입`
                  : isProtected && maxUsable === 0
                    ? "덱 보호됨"
                    : isProtected
                      ? `보호 · 여분 ${maxUsable}장`
                      : `보유 ${prog.quantity}장`;
              return (
                <div key={card.id} className="relative h-full min-w-0">
                  <AllStarCard
                    card={card}
                    series={seriesMap.get(card.seriesId)}
                    progress={prog}
                    artUrl={card.imagePath ? arena.artUrls[card.imagePath] : undefined}
                    selected={usedCount > 0}
                    badgeText={badge}
                    className={cn(maxUsable === 0 && "opacity-60")}
                    onClick={() => (usedCount > 0 && remainingUsable <= 0 ? removeOne(card.id) : addOne(card.id))}
                    onInspect={() => onInspectCard(card)}
                  />
                  {usedCount > 0 && (
                    <div className="absolute inset-x-1.5 bottom-1.5 z-20 flex items-center justify-between gap-1 rounded-lg border border-white/25 bg-(--arena-well)/95 p-1 shadow-lg">
                      <button
                        type="button"
                        onClick={() => removeOne(card.id)}
                        aria-label={`${card.name} 1장 제외`}
                        className="grid size-10 shrink-0 place-items-center rounded-md border border-white/25 bg-(--arena-top) text-(--arena-ink) hover:brightness-110"
                      >
                        <Minus className="size-4" />
                      </button>
                      <span className="min-w-0 truncate text-center text-xs font-black text-(--arena-gold) tabular-nums">
                        {usedCount}/{maxUsable}장
                      </span>
                      <button
                        type="button"
                        disabled={disabledAdd}
                        onClick={() => addOne(card.id)}
                        aria-label={`${card.name} 1장 투입`}
                        className="grid size-10 shrink-0 place-items-center rounded-md border border-primary bg-primary text-primary-foreground disabled:opacity-35"
                      >
                        <Plus className="size-4" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
