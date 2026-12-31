"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Gift, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { celebrate, flashScreen } from "@/lib/celebrate";
import {
  type DeckCard,
  type DeckSeries,
  PREMIUM_PACK_RATE_SUMMARY,
  getDailyPickupSeries,
} from "@/lib/card-battle";
import {
  type DrawnCardResult,
  type PackSource,
  claimAndOpenPack,
  getKstDateString,
  useDeckArena,
} from "@/lib/deck-arena";
import { cue } from "@/lib/play";
import { cn } from "@/lib/utils";
import { AllStarCard } from "./allstar-card";
import { ShardEconomyBanner } from "./shard-guide-dialog";
import styles from "./deck-card.module.css";

interface PackRevealState {
  source: PackSource;
  count: number;
  items: DrawnCardResult[];
  revealed: number[];
}

export function PackShopTab({
  cardMap,
  seriesMap,
  craftableCount,
  onInspectCard,
  onGoDeckBuilder,
  onGoMissions,
  onOpenShardGuide,
  onGoCraftableCodex,
}: {
  cardMap: ReadonlyMap<string, DeckCard>;
  seriesMap: ReadonlyMap<string, DeckSeries>;
  craftableCount: number;
  onInspectCard: (card: DeckCard) => void;
  onGoDeckBuilder: () => void;
  onGoMissions: () => void;
  onOpenShardGuide: () => void;
  onGoCraftableCodex: () => void;
}) {
  const arena = useDeckArena();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [pickupBoost, setPickupBoost] = useState(true);
  const [revealState, setRevealState] = useState<PackRevealState | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      for (const id of timersRef.current) window.clearTimeout(id);
      timersRef.current = [];
    };
  }, []);

  const kstDate = getKstDateString();
  const pickupSeries = useMemo(() => getDailyPickupSeries(arena.series, kstDate), [arena.series, kstDate]);

  const starterReady = !arena.myStats.starterClaimed;
  const checkinClaimed = arena.claimedToday.includes("daily_checkin");
  const play1Claimed = arena.claimedToday.includes("arcade_play_1");
  const play2Claimed = arena.claimedToday.includes("arcade_play_2");

  const play1Unlocked = arena.todayScoreRuns >= 1;
  const play2Unlocked = arena.todayDistinctScoreGames >= 2;

  const stdMultiCount = Math.min(5, arena.myStats.packTickets);
  const premMultiCount = Math.min(5, arena.myStats.premiumTickets);

  const openPack = async (source: PackSource, count = 1) => {
    if (busyKey) return;
    const key = `${source}:${count}`;
    setBusyKey(key);
    cue("count");
    const useBoost = source !== "starter" && pickupBoost;
    const res = await claimAndOpenPack(source, count, useBoost);
    setBusyKey(null);
    if (!res.ok) {
      toast.error(res.msg);
      return;
    }

    const autoFlip = source === "starter" ? res.drawn.map((_, idx) => idx) : [];
    setRevealState({
      source,
      count: res.count,
      items: res.drawn,
      revealed: autoFlip,
    });

    if (source === "starter") {
      cue("win");
      flashScreen("gold");
      timersRef.current.push(window.setTimeout(() => celebrate(stageRef.current, "fireworks"), 80));
      toast.success("스타터 10장을 획득했어요! 이제 5인 대표 덱을 편성해 보세요.");
    } else {
      timersRef.current.push(
        window.setTimeout(() => stageRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 60),
      );
    }
  };

  const flipCardAt = (idx: number) => {
    if (!revealState || revealState.revealed.includes(idx)) return;
    const item = revealState.items[idx];
    const card = item ? cardMap.get(item.cardId) : undefined;
    const nextRevealed = [...revealState.revealed, idx];
    setRevealState({ ...revealState, revealed: nextRevealed });

    if (card?.rarity === "UR" || card?.rarity === "SSR" || item?.isFoil) {
      cue("win");
      flashScreen("gold");
      celebrate(stageRef.current, "fireworks");
    } else {
      cue("tap");
      if (nextRevealed.length === revealState.items.length) {
        celebrate(stageRef.current, "confetti");
      }
    }
  };

  const flipAll = () => {
    if (!revealState) return;
    const allIdx = revealState.items.map((_, i) => i);
    const hasJackpot = revealState.items.some((it) => {
      const r = cardMap.get(it.cardId)?.rarity;
      return it.isFoil || r === "UR" || r === "SSR";
    });
    setRevealState({ ...revealState, revealed: allIdx });
    if (hasJackpot) {
      cue("win");
      flashScreen("gold");
      celebrate(stageRef.current, "fireworks");
    } else {
      cue("tap");
      celebrate(stageRef.current, "confetti");
    }
  };

  const allFlipped = Boolean(revealState && revealState.revealed.length === revealState.items.length);
  const totalShardsGained = revealState
    ? revealState.items.reduce((sum, it) => sum + (it.shardsGained || 0), 0)
    : 0;
  const newCardsCount = revealState ? revealState.items.filter((it) => it.isNew).length : 0;

  return (
    <div className="space-y-4">
      {/* Starter 10-card bundle */}
      {starterReady && (
        <section className="ink-box ceremony-glow flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-primary-soft p-4 sm:p-5">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1 rounded-sm bg-(--arena-gold) px-2 py-0.5 text-xs font-black text-(--arena-gold-ink)">
              🎁 첫 참가 기본 보급
            </span>
            <h2 className="text-base font-black sm:text-lg">올스타 기본 스타터 팩 (총 10장 지급)</h2>
            <p className="text-sm leading-relaxed text-subtle">
              <strong>SR 영웅 1장 + 저코스트 기본 진형</strong>이 포함되어 첫날 바로 15코스트 5인 덱을 짤 수 있어요. (SSR·UR 신화 카드는 실제 팩에서 극악의 확률로 등장합니다!)
            </p>
          </div>
          <Button
            type="button"
            variant="cta"
            className="min-h-12 px-6 text-sm font-black sm:text-base"
            disabled={Boolean(busyKey)}
            onClick={() => openPack("starter")}
          >
            <Gift className="size-4" aria-hidden />
            {busyKey === "starter:1" ? "개봉 중…" : "기본 스타터 10장 개봉"}
          </Button>
        </section>
      )}

      {/* Daily Rotating 3-World Pickup Banner */}
      {pickupSeries.length > 0 && (
        <section
          aria-label="오늘의 픽업 세계관"
          className="ink-box flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card p-3.5 sm:p-4"
        >
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-sm bg-primary px-2 py-0.5 text-xs font-black text-primary-foreground">
                TODAY PICKUP
              </span>
              <h2 className="text-sm font-black text-foreground sm:text-base">오늘의 순환 픽업 세계관 3종</h2>
              <span className="text-xs text-subtle">(30개 세계관 균등 드롭 기반 · KST 매일 변경)</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {pickupSeries.map((s) => (
                <span
                  key={s.id}
                  className="inline-flex items-center gap-1 rounded-lg border border-primary-line bg-primary-soft px-2.5 py-1 text-[0.8125rem] font-extrabold text-foreground sm:text-sm"
                >
                  <span aria-hidden>{s.emblem}</span>
                  <span>{s.name}</span>
                </span>
              ))}
            </div>
          </div>

          <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-control bg-field px-3 py-2 text-sm font-bold text-foreground">
            <Checkbox
              checked={pickupBoost}
              onCheckedChange={(checked) => setPickupBoost(Boolean(checked))}
            />
            <span>픽업 출현율 UP (35% 집중)</span>
          </label>
        </section>
      )}

      {/* Pack Reveal Stage */}
      {revealState && (
        <section
          ref={stageRef}
          aria-label="팩 개봉 무대"
          className="rounded-2xl border-2 border-(--arena-line) p-4 text-(--arena-ink) shadow-lg sm:p-5"
          style={{
            background:
              "radial-gradient(ellipse at 50% 15%, color-mix(in srgb, var(--arena-glow) 34%, transparent), transparent 65%), linear-gradient(160deg, var(--arena-top), var(--arena))",
          }}
        >
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-xs font-extrabold tracking-wider text-(--arena-gold)">
                PACK OPENING{revealState.count > 1 ? ` · ${revealState.count}PACKS` : ""}
              </span>
              <h3 className="text-base font-black sm:text-lg">
                {allFlipped
                  ? `🎉 ${revealState.items.length}장 개봉 완료!`
                  : "카드를 눌러 한 장씩 뒤집어 보세요! (테두리 오라로 등급 예고!)"}
              </h3>
              {allFlipped && (
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <span className="rounded-sm border border-(--arena-line) bg-(--arena-well)/85 px-2 py-0.5 text-xs font-black text-(--arena-ink) tabular-nums">
                    신규 {newCardsCount}장
                  </span>
                  {totalShardsGained > 0 && (
                    <button
                      type="button"
                      onClick={onOpenShardGuide}
                      className="inline-flex min-h-10 items-center gap-1 rounded-md border border-(--arena-gold)/60 bg-(--arena-gold) px-2.5 py-1 text-xs font-black text-(--arena-gold-ink) tabular-nums transition-opacity hover:opacity-90"
                    >
                      🧩 중복 파편 +{totalShardsGained.toLocaleString()}개 적립!
                    </button>
                  )}
                </div>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {!allFlipped ? (
                <Button type="button" variant="default" className="min-h-10 font-bold" onClick={flipAll}>
                  <Sparkles className="size-4" aria-hidden />
                  모두 뒤집기
                </Button>
              ) : (
                <>
                  {Object.keys(arena.myCards).length >= 5 && !arena.myDeck && (
                    <Button type="button" variant="cta" className="min-h-10 font-bold" onClick={onGoDeckBuilder}>
                      ⚔️ 바로 5인 덱 편성하기
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="secondary"
                    className="min-h-10 font-bold"
                    onClick={() => setRevealState(null)}
                  >
                    무대 닫기
                  </Button>
                </>
              )}
            </div>
          </div>

          <div
            className={cn(
              "grid gap-3",
              revealState.items.length > 3
                ? "grid-cols-2 sm:grid-cols-3 md:grid-cols-5"
                : "mx-auto max-w-2xl grid-cols-1 sm:grid-cols-3",
            )}
          >
            {revealState.items.map((drawn, idx) => {
              const isOpen = revealState.revealed.includes(idx);
              const card = cardMap.get(drawn.cardId);
              if (!card) return null;
              const series = seriesMap.get(card.seriesId);
              const artUrl = card.imagePath ? arena.artUrls[card.imagePath] : undefined;

              if (!isOpen) {
                const auraClass =
                  card.rarity === "UR"
                    ? styles.packBackUR
                    : card.rarity === "SSR"
                      ? styles.packBackSSR
                      : card.rarity === "SR"
                        ? styles.packBackSR
                        : undefined;
                const hintLabel =
                  card.rarity === "UR"
                    ? "신화급 오라 감지!"
                    : card.rarity === "SSR"
                      ? "황금빛 기운!"
                      : card.rarity === "SR"
                        ? "강렬한 파동"
                        : drawn.isFoil
                          ? "✨ 반짝이는 카드"
                          : "ALL-STAR PACK";

                return (
                  <button
                    key={`${drawn.cardId}-${idx}`}
                    type="button"
                    onClick={() => flipCardAt(idx)}
                    className={cn(
                      styles.packBack,
                      auraClass,
                      "flex h-full min-h-[260px] flex-col items-center justify-center gap-2 p-4 text-center transition-transform hover:-translate-y-1",
                    )}
                  >
                    <span className="text-4xl" aria-hidden>
                      {card.rarity === "UR" ? "🌈" : card.rarity === "SSR" ? "🌟" : card.rarity === "SR" ? "💠" : "🃏"}
                    </span>
                    <strong className="text-sm font-black text-(--arena-gold)">{hintLabel}</strong>
                    <span className="rounded-full bg-(--arena-well)/80 px-3 py-1 text-xs font-bold text-(--arena-muted)">
                      탭하여 공개 ({idx + 1}/{revealState.items.length})
                    </span>
                  </button>
                );
              }

              const badge = drawn.isNew ? "NEW" : drawn.shardsGained > 0 ? `+${drawn.shardsGained} 파편` : undefined;
              return (
                <div key={`${drawn.cardId}-${idx}`} className={cn(styles.cardReveal, "h-full min-w-0")}>
                  <AllStarCard
                    card={card}
                    series={series}
                    progress={{
                      cardId: card.id,
                      quantity: drawn.quantity,
                      stars: drawn.stars,
                      hasFoil: drawn.isFoil || Boolean(arena.myCards[card.id]?.hasFoil),
                    }}
                    artUrl={artUrl}
                    forceFoil={drawn.isFoil}
                    badgeText={badge}
                    compact={revealState.items.length > 3}
                    onClick={() => onInspectCard(card)}
                  />
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Daily 3-Pack Cap Missions */}
      <section aria-label="오늘의 카드 팩 보급소" className="space-y-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-black md:text-lg">📦 오늘의 무료 팩 보급소 (하루 최대 3팩)</h2>
          <p className="text-xs text-subtle tabular-nums sm:text-[0.8125rem]">
            출현 확률: <strong className="text-danger">UR 신화 0.8%</strong> · <strong className="text-foreground">SSR 2.5%</strong> · SR 10% · R 30% · N 56.7% (✨포일 5%)
          </p>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <MissionPackCard
            emoji="☀️"
            title="일일 출석 보급 팩"
            subtitle="사내 아케이드 접속 시 매일 1팩(3장) 무료 지급"
            claimed={checkinClaimed}
            unlocked={true}
            busy={busyKey === "daily_checkin:1"}
            onClaim={() => openPack("daily_checkin")}
          />

          <MissionPackCard
            emoji="🎯"
            title="오늘의 미니게임 1판 팩"
            subtitle={`스코어 게임(표적·타이밍·주사위) 공식 개인 도전 1판 완료 (${Math.min(1, arena.todayScoreRuns)}/1)`}
            claimed={play1Claimed}
            unlocked={play1Unlocked}
            busy={busyKey === "arcade_play_1:1"}
            onClaim={() => openPack("arcade_play_1")}
            lockedAction={
              <div className="flex flex-wrap gap-1.5">
                <Link
                  href="/games/dice/"
                  prefetch={false}
                  className="inline-flex min-h-10 flex-1 items-center justify-center rounded-lg border border-control bg-field px-2.5 text-sm font-bold hover:bg-muted"
                >
                  🎲 주사위 1판
                </Link>
                <Link
                  href="/games/target/"
                  prefetch={false}
                  className="inline-flex min-h-10 flex-1 items-center justify-center rounded-lg border border-control bg-field px-2.5 text-sm font-bold hover:bg-muted"
                >
                  🎯 표적 터치
                </Link>
              </div>
            }
          />

          <MissionPackCard
            emoji="🔥"
            title="올라운더 2종목 보너스 팩"
            subtitle={`오늘 서로 다른 스코어 미니게임 2종목 플레이 (${Math.min(2, arena.todayDistinctScoreGames)}/2종목)`}
            claimed={play2Claimed}
            unlocked={play2Unlocked}
            busy={busyKey === "arcade_play_2:1"}
            onClaim={() => openPack("arcade_play_2")}
            lockedAction={
              <Link
                href="/games/timing/"
                prefetch={false}
                className="inline-flex min-h-10 w-full items-center justify-center rounded-lg border border-control bg-field px-3 text-sm font-bold hover:bg-muted"
              >
                ⏱️ 다른 종목 도전하러 가기 →
              </Link>
            }
          />
        </div>
      </section>

      {/* Ticket Packs & Multi-Open Strip */}
      <section aria-label="보유 티켓 개봉소" className="ink-box space-y-3 rounded-2xl bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h3 className="text-sm font-black md:text-base">🎫 보유 티켓 · 악세서리 상자</h3>
            <p className="text-sm text-subtle tabular-nums">
              일반 팩 티켓 <strong className="text-foreground">{arena.myStats.packTickets}장</strong> · SR+ 프리미엄 티켓{" "}
              <strong className="text-danger">{arena.myStats.premiumTickets}장</strong> · 악세서리 상자{" "}
              <strong className="text-primary">{arena.myStats.accessoryBoxes}개</strong>
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-10 bg-field font-bold"
            onClick={onGoMissions}
          >
            🎯 출석 · 미션으로 더 받기 →
          </Button>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant={arena.myStats.packTickets > 0 ? "default" : "outline"}
            size="sm"
            className="min-h-10 font-bold"
            disabled={arena.myStats.packTickets < 1 || Boolean(busyKey)}
            onClick={() => openPack("ticket_standard", 1)}
          >
            🎫 일반 1팩 개봉 ({arena.myStats.packTickets})
          </Button>
          {stdMultiCount >= 2 && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="min-h-10 font-black"
              disabled={Boolean(busyKey)}
              onClick={() => openPack("ticket_standard", stdMultiCount)}
            >
              ⚡ 일반 {stdMultiCount}팩 연속 개봉
            </Button>
          )}
          <Button
            type="button"
            variant={arena.myStats.premiumTickets > 0 ? "cta" : "outline"}
            size="sm"
            className="min-h-10 font-black"
            disabled={arena.myStats.premiumTickets < 1 || Boolean(busyKey)}
            onClick={() => openPack("ticket_premium", 1)}
          >
            ✨ SR+ 1팩 개봉 ({arena.myStats.premiumTickets})
          </Button>
          {premMultiCount >= 2 && (
            <Button
              type="button"
              variant="cta"
              size="sm"
              className="min-h-10 font-black"
              disabled={Boolean(busyKey)}
              onClick={() => openPack("ticket_premium", premMultiCount)}
            >
              🌟 SR+ {premMultiCount}팩 연속 개봉
            </Button>
          )}
        </div>

        <p className="rounded-lg border border-border bg-well px-3 py-1.5 text-xs font-bold text-subtle sm:text-[0.8125rem]">
          ✨ <strong className="text-foreground">SR+ 프리미엄 티켓 상향 확률:</strong> {PREMIUM_PACK_RATE_SUMMARY}
        </p>
      </section>

      <ShardEconomyBanner
        shards={arena.myStats.shards}
        craftableCount={craftableCount}
        onOpenGuide={onOpenShardGuide}
        onGoCraftableCodex={onGoCraftableCodex}
      />
    </div>
  );
}

function MissionPackCard({
  emoji,
  title,
  subtitle,
  claimed,
  unlocked,
  busy,
  onClaim,
  lockedAction,
}: {
  emoji: string;
  title: string;
  subtitle: string;
  claimed: boolean;
  unlocked: boolean;
  busy: boolean;
  onClaim: () => void;
  lockedAction?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "ink-box flex flex-col justify-between gap-3 rounded-2xl p-4",
        claimed ? "bg-well opacity-85" : "bg-card",
      )}
    >
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-2xl" aria-hidden>
            {emoji}
          </span>
          {claimed ? (
            <span className="inline-flex items-center gap-1 rounded-sm border border-success-line bg-success-soft px-2 py-0.5 text-xs font-extrabold text-success">
              <CheckCircle2 className="size-3.5" aria-hidden />
              오늘 수령 완료
            </span>
          ) : unlocked ? (
            <span className="rounded-sm bg-accent px-2 py-0.5 text-xs font-black text-accent-foreground">
              개봉 가능!
            </span>
          ) : (
            <span className="rounded-sm bg-secondary px-2 py-0.5 text-xs font-bold text-secondary-foreground">
              미션 진행 중
            </span>
          )}
        </div>
        <h3 className="text-sm font-black md:text-base">{title}</h3>
        <p className="text-sm leading-relaxed text-subtle">{subtitle}</p>
      </div>

      {claimed ? (
        <Button type="button" variant="outline" className="min-h-10 w-full font-bold" disabled>
          내일 다시 열 수 있어요
        </Button>
      ) : unlocked ? (
        <Button
          type="button"
          variant="default"
          className="min-h-10 w-full font-bold"
          disabled={busy}
          onClick={onClaim}
        >
          <Gift className="size-4" aria-hidden />
          {busy ? "팩 개봉 중…" : "3장 팩 개봉하기"}
        </Button>
      ) : (
        lockedAction
      )}
    </div>
  );
}
