"use client";

import { useMemo } from "react";
import { Shield, Swords } from "lucide-react";
import { ModalFrame } from "@/components/squad-dialogs";
import { Button } from "@/components/ui/button";
import {
  CLASS_META,
  type BattleFighter,
  type DeckAccessory,
  type DeckCard,
  type DeckSeries,
  type DeckSlotEntry,
  MAX_FIGHTER_EP,
  type OwnedAccessoryProgress,
  type OwnedCardProgress,
  computeDeckSynergies,
  formatAccessoryBonus,
  getArenaSeasonTier,
  hasClassAdvantage,
} from "@/lib/card-battle";
import { type SavedUserDeck, resolveDeckEntries, resolveEquippedAccessories } from "@/lib/deck-arena";
import { cn } from "@/lib/utils";
import { AllStarCard } from "./allstar-card";
import { classPillToneClass } from "./battle-overlays";

/* ---------------- Pre-Battle Coworker Deck Preview Inspector ---------------- */

export function CoworkerDeckPreviewDialog({
  deck,
  myEntries,
  cardMap,
  seriesMap,
  accessoriesMap,
  cardProgress,
  accessoryProgress,
  artUrls,
  isMe,
  canRanked,
  disabled,
  onClose,
  onChallengeRanked,
  onChallengeFriendly,
}: {
  deck: SavedUserDeck | null;
  myEntries: readonly DeckSlotEntry[];
  cardMap: ReadonlyMap<string, DeckCard>;
  seriesMap: ReadonlyMap<string, DeckSeries>;
  accessoriesMap: ReadonlyMap<string, DeckAccessory>;
  cardProgress: Record<string, OwnedCardProgress> | undefined;
  accessoryProgress: Record<string, OwnedAccessoryProgress> | undefined;
  artUrls: Record<string, string>;
  isMe: boolean;
  canRanked: boolean;
  disabled: boolean;
  onClose: () => void;
  onChallengeRanked: (deck: SavedUserDeck) => void;
  onChallengeFriendly: (deck: SavedUserDeck) => void;
}) {
  const info = useMemo(() => {
    if (!deck) return null;
    const entries = resolveDeckEntries(deck.slotCardIds, cardMap, cardProgress);
    const accs = resolveEquippedAccessories(deck.equippedAccessoryIds ?? [], accessoriesMap, accessoryProgress);
    const synergies = computeDeckSynergies(
      entries.map((e) => e.card),
      seriesMap,
    ).filter((s) => s.tier > 0);
    const tier = getArenaSeasonTier(deck.rating);

    // Quick triangle advantage comparison between my deck and target deck
    let myAdv = 0;
    let enemyAdv = 0;
    for (const me of myEntries) {
      const myCls = me.card.classes[0] ?? "brawler";
      for (const en of entries) {
        const enCls = en.card.classes[0] ?? "brawler";
        if (hasClassAdvantage(myCls, enCls)) myAdv += 1;
        if (hasClassAdvantage(enCls, myCls)) enemyAdv += 1;
      }
    }
    return { entries, accs, synergies, tier, myAdv, enemyAdv };
  }, [deck, myEntries, cardMap, seriesMap, accessoriesMap, cardProgress, accessoryProgress]);

  if (!deck || !info) {
    return (
      <ModalFrame open={false} title="" onClose={onClose}>
        {null}
      </ModalFrame>
    );
  }

  return (
    <ModalFrame
      open={Boolean(deck)}
      wide
      title={`${deck.displayName} · ${deck.deckName}`}
      description={`${info.tier.emoji} ${info.tier.label} (${deck.rating} RP) · ${deck.totalCost}코스트 · 전투력 ${deck.powerScore.toLocaleString()}`}
      onClose={onClose}
    >
      <div className="space-y-4">
        {/* Record & Triangle Matchup Summary */}
        <div className="grid grid-cols-2 gap-2.5 text-[0.8125rem] sm:text-sm">
          <div className="rounded-xl border border-border bg-well p-3 tabular-nums">
            <span className="block text-xs font-bold text-subtle">전적 (공격 / 방어)</span>
            <strong className="mt-0.5 block font-black text-foreground">
              {deck.wins}승 {deck.losses}패 · 방어 {deck.defenseWins}승 {deck.defenseLosses}패
            </strong>
          </div>
          <div className="rounded-xl border border-primary-line bg-primary-soft p-3 tabular-nums">
            <span className="block text-xs font-bold text-subtle">내 덱과 클래스 상성</span>
            <strong className="mt-0.5 block font-black text-foreground">
              {info.myAdv > info.enemyAdv
                ? `유리 (${info.myAdv} vs ${info.enemyAdv})`
                : info.myAdv < info.enemyAdv
                  ? `주의 (${info.myAdv} vs ${info.enemyAdv})`
                  : `호각 (${info.myAdv} vs ${info.enemyAdv})`}
            </strong>
          </div>
        </div>

        {/* 5-Card Formation Grid */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {info.entries.map((entry, idx) => (
            <div key={`${entry.card.id}-${idx}`} className="space-y-1">
              <span className="block text-center text-xs font-black text-subtle">
                {idx + 1}번 · {idx <= 1 ? "전열" : idx === 2 ? "중열" : "후열"}
              </span>
              <AllStarCard
                card={entry.card}
                series={seriesMap.get(entry.card.seriesId)}
                progress={{
                  cardId: entry.card.id,
                  quantity: entry.stars,
                  stars: entry.stars,
                  hasFoil: entry.hasFoil,
                }}
                artUrl={entry.card.imagePath ? artUrls[entry.card.imagePath] : undefined}
                compact
              />
            </div>
          ))}
        </div>

        {/* Active Synergies & Accessories */}
        <div className="space-y-2 rounded-xl border border-border bg-field p-3 text-[0.8125rem] sm:text-sm">
          <div>
            <strong className="text-foreground">발동 시너지 ({info.synergies.length}개)</strong>
            {info.synergies.length === 0 ? (
              <p className="mt-1 text-subtle">발동 중인 시너지가 없어요.</p>
            ) : (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {info.synergies.map((syn) => (
                  <span
                    key={`${syn.kind}-${syn.key}`}
                    className="inline-flex items-center gap-1 rounded-md border border-control bg-well px-2 py-0.5 text-xs font-bold text-foreground"
                  >
                    <span aria-hidden>{syn.emblem}</span>
                    <span>{syn.label}</span>
                    <span className="text-primary tabular-nums">T{syn.tier}</span>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-border pt-2">
            <strong className="text-foreground">장착 악세서리 ({info.accs.length}/2)</strong>
            {info.accs.length === 0 ? (
              <p className="mt-1 text-subtle">장착된 악세서리가 없어요.</p>
            ) : (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {info.accs.map((eq) => (
                  <span
                    key={eq.accessory.id}
                    className="inline-flex items-center gap-1 rounded-md border border-primary-line bg-primary-soft px-2 py-0.5 text-xs font-bold text-foreground"
                  >
                    <span aria-hidden>{eq.accessory.emblem}</span>
                    <span>
                      {eq.accessory.name} ★{eq.stars} ({formatAccessoryBonus(eq.accessory, eq.stars)})
                    </span>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap gap-2">
          {!isMe && (
            <>
              <Button
                type="button"
                variant="cta"
                className="min-h-11 flex-1 font-black"
                disabled={disabled || !canRanked}
                onClick={() => {
                  onClose();
                  onChallengeRanked(deck);
                }}
              >
                <Swords className="size-4" aria-hidden />
                공식 도전
              </Button>
              <Button
                type="button"
                variant="outline"
                className="min-h-11 flex-1 bg-field font-bold"
                disabled={disabled}
                onClick={() => {
                  onClose();
                  onChallengeFriendly(deck);
                }}
              >
                <Shield className="size-4" aria-hidden />
                친선 모의전
              </Button>
            </>
          )}
          <Button type="button" variant="secondary" className="min-h-11 flex-1 font-bold" onClick={onClose}>
            닫기
          </Button>
        </div>
      </div>
    </ModalFrame>
  );
}

/* ---------------- In-Battle Live Fighter Inspector ---------------- */

export function FighterInspectDialog({
  fighter,
  series,
  artUrl,
  onClose,
}: {
  fighter: BattleFighter | null;
  series?: DeckSeries;
  artUrl?: string;
  onClose: () => void;
}) {
  if (!fighter) {
    return (
      <ModalFrame open={false} title="" onClose={onClose}>
        {null}
      </ModalFrame>
    );
  }

  const statuses: string[] = [];
  if (fighter.tauntTurns > 0) statuses.push("🛡️ 도발 중 (단일 공격 유도)");
  if (fighter.vulnerableTurns > 0) statuses.push(`💔 취약 ${fighter.vulnerableTurns}턴 (받는 피해 +25%)`);
  if (fighter.silencedTurns > 0) statuses.push(`🔇 스킬 봉인 ${fighter.silencedTurns}턴`);
  if (fighter.barriers > 0) statuses.push(`♾️ 절대 배리어 ${fighter.barriers}회`);
  if (fighter.counterStanceTurns > 0) statuses.push(`🪞 확정 반격태세 ${fighter.counterStanceTurns}턴`);
  if (fighter.awakened) statuses.push("🔥 각성 상태");
  if (!fighter.alive) statuses.push("💀 전투불능");

  return (
    <ModalFrame
      open={Boolean(fighter)}
      wide
      title={`${fighter.name} (${fighter.side === "attacker" ? "아군" : "상대"} #${fighter.slot + 1})`}
      description={`${series ? `${series.emblem} ${series.name} · ` : ""}${fighter.title}`}
      onClose={onClose}
    >
      <div className="space-y-3.5 text-sm">
        <div className="flex items-center gap-3 rounded-2xl border border-border bg-well p-3">
          <div className="relative size-16 shrink-0 overflow-hidden rounded-xl border border-control bg-(--arena-well)">
            {artUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={artUrl} alt="" referrerPolicy="no-referrer" className="size-full object-cover object-[50%_15%]" />
            ) : (
              <div className="grid size-full place-items-center text-3xl">
                <span aria-hidden>{fighter.emblem}</span>
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-sm bg-primary px-1.5 py-0.5 text-xs font-black text-primary-foreground">
                {fighter.rarity} ★{fighter.stars}
              </span>
              {fighter.classes.map((cls) => (
                <span
                  key={cls}
                  className={cn(
                    "inline-flex items-center gap-0.5 rounded-sm px-1.5 py-0.5 text-xs font-black",
                    classPillToneClass(cls),
                  )}
                >
                  {CLASS_META[cls].emoji} {CLASS_META[cls].label}
                </span>
              ))}
            </div>
            <div className="font-bold text-foreground tabular-nums">
              HP {fighter.hp}/{fighter.maxHp}
              {fighter.shield > 0 ? ` · 보호막 ${fighter.shield}` : ""} · EP {fighter.ep}/{MAX_FIGHTER_EP}
            </div>
            <div className="text-xs text-subtle tabular-nums">
              누적 피해량: {fighter.totalDamageDealt.toLocaleString()}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
          <StatBox label="공격력 (ATK)" value={fighter.atk.toLocaleString()} />
          <StatBox label="속도 (SPD)" value={fighter.spd.toLocaleString()} />
          <StatBox label="치명타율" value={`${Math.round(fighter.critChance * 100)}%`} />
          <StatBox label="치명타 피해" value={`${Math.round(fighter.critMult * 100)}%`} />
          <StatBox label="회피율" value={`${Math.round(fighter.dodgeChance * 100)}%`} />
          <StatBox label="피해감소" value={`${Math.round(fighter.dmgReduction * 100)}%`} />
        </div>

        <div className="space-y-1.5 rounded-xl border border-border bg-field p-3">
          <strong className="block text-foreground">🌟 고유 필살기 · {fighter.skillName}</strong>
          <p className="leading-relaxed text-subtle">{fighter.skillDesc}</p>
        </div>

        {statuses.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {statuses.map((st) => (
              <span
                key={st}
                className="rounded-md border border-control bg-secondary px-2 py-1 text-xs font-extrabold text-secondary-foreground"
              >
                {st}
              </span>
            ))}
          </div>
        )}

        <Button type="button" variant="secondary" className="min-h-11 w-full font-bold" onClick={onClose}>
          닫기
        </Button>
      </div>
    </ModalFrame>
  );
}

function StatBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-well p-2">
      <span className="block text-xs font-bold text-subtle">{label}</span>
      <strong className="mt-0.5 block text-sm font-black text-foreground">{value}</strong>
    </div>
  );
}
