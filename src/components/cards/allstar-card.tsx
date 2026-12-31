"use client";

import { memo, useRef, useState } from "react";
import { ImagePlus, Info, Sparkles, Star, Trash2, Wrench } from "lucide-react";
import { toast } from "sonner";
import { ModalFrame } from "@/components/squad-dialogs";
import { Button } from "@/components/ui/button";
import {
  CLASS_META,
  CLASS_TRIANGLE_SUMMARY,
  CRAFT_SHARD_COST,
  type CardRarity,
  type ClassGroup,
  type DeckCard,
  type DeckSeries,
  FOIL_POWER_BONUS,
  type OwnedCardProgress,
  type PortraitCrop,
  RARITY_ORDER,
  getCardCharacterKey,
  getClassGroup,
  starStatMultiplier,
} from "@/lib/card-battle";
import { craftCardWithShards, removeCardIllustration, uploadCardIllustration } from "@/lib/deck-arena";
import { cue } from "@/lib/play";
import { cn } from "@/lib/utils";
import styles from "./deck-card.module.css";

const RARITY_BADGE: Record<CardRarity, string> = {
  UR: "bg-hot text-hot-foreground border-(--arena-gold) shadow-[0_2px_10px_#000a] ring-1 ring-(--arena-gold)",
  SSR: "bg-(--arena-gold) text-(--arena-gold-ink) border-white/60 shadow-[0_2px_8px_#0008]",
  SR: "bg-primary text-primary-foreground border-white/45 shadow-[0_2px_8px_#0007]",
  R: "bg-info text-info-foreground border-white/35 shadow-[0_2px_6px_#0006]",
  N: "bg-(--arena-well)/90 text-(--arena-muted) border-white/20",
};

const CLASS_GROUP_STYLE: Record<ClassGroup, string> = {
  strike: styles.classPillStrike,
  arcane: styles.classPillArcane,
  guard: styles.classPillGuard,
};

const CLASS_GROUP_META: Record<ClassGroup, { label: string; beats: string }> = {
  strike: { label: "강습", beats: "비술 상대로 +25%" },
  arcane: { label: "비술", beats: "수호 상대로 +25%" },
  guard: { label: "수호", beats: "강습 상대로 +25%" },
};

const CROP_CLASS: Record<PortraitCrop, string> = {
  close: styles.cropClose,
  hero: styles.cropHero,
  upper: styles.cropUpper,
  wide: styles.cropWide,
};

export interface AllStarCardProps {
  card: DeckCard;
  series?: DeckSeries;
  progress?: OwnedCardProgress;
  artUrl?: string;
  compact?: boolean;
  locked?: boolean;
  selected?: boolean;
  badgeText?: string;
  forceFoil?: boolean;
  onClick?: () => void;
  onInspect?: () => void;
  disabled?: boolean;
  className?: string;
}

export const AllStarCard = memo(function AllStarCard({
  card,
  series,
  progress,
  artUrl,
  compact = false,
  locked = false,
  selected = false,
  badgeText,
  forceFoil = false,
  onClick,
  onInspect,
  disabled = false,
  className,
}: AllStarCardProps) {
  // Store the exact URL that failed so changing `artUrl` resets cleanly without an effect.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const stars = progress?.stars ?? 1;
  const isFoil = forceFoil || Boolean(progress?.hasFoil);
  const mult = starStatMultiplier(stars);
  const hp = Math.round(card.baseHp * mult);
  const atk = Math.round(card.baseAtk * mult);
  const spd = Math.round(card.baseSpd * mult);
  const hue = card.auraHue ?? series?.accentHue ?? 255;
  const showPortrait = Boolean(artUrl) && failedUrl !== artUrl;
  const cropClass = card.portraitCrop ? CROP_CLASS[card.portraitCrop] : undefined;

  const content = (
    <>
      {(isFoil || card.rarity === "UR" || card.rarity === "SSR") && (
        <div
          className={cn(styles.foilSheen, !isFoil && (card.rarity === "UR" ? "opacity-75" : "opacity-40"))}
          aria-hidden
        />
      )}

      {/* Full-Bleed Portrait Stage with Floating Top HUD & Bottom Nameplate */}
      <div
        className={cn(
          styles.fullArtStage,
          compact ? "aspect-[3/3.45]" : "aspect-[3/3.8]",
        )}
      >
        {showPortrait ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={artUrl}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setFailedUrl(artUrl ?? null)}
            className={cn(styles.portraitImg, cropClass)}
          />
        ) : (
          <div className="absolute inset-0 grid place-items-center pb-6">
            <div className={cn(styles.emblemOrb, compact ? "size-14 text-2xl" : "size-20 text-4xl")}>
              <span aria-hidden>{card.emblem}</span>
            </div>
          </div>
        )}

        {card.formTag && <div className={styles.formAuraRing} aria-hidden />}

        <div className={styles.portraitVignette} aria-hidden />

        {/* Floating Top Bar: Cost Gem + Rarity/Foil/Status Badges */}
        <div className={cn("absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-1", compact ? "p-1.5" : "p-2.5")}>
          <span
            className={cn(
              styles.costGem,
              "inline-grid shrink-0 place-items-center rounded-full border border-white/55 font-black text-(--arena-gold) tabular-nums",
              compact ? "size-7 text-sm" : "size-8 text-base",
            )}
            title={`코스트 ${card.cost}`}
          >
            {card.cost}
          </span>

          <div className="flex min-w-0 items-center justify-end gap-1">
            {badgeText && (
              <span
                className="shrink-0 whitespace-nowrap rounded-sm bg-hot px-1.5 py-0.5 text-xs leading-none font-black text-hot-foreground shadow"
              >
                {badgeText}
              </span>
            )}
            {isFoil && (
              <span
                className="inline-flex shrink-0 items-center whitespace-nowrap rounded-sm border border-(--arena-gold)/80 bg-(--arena-well)/90 px-1 py-0.5 text-xs leading-none font-black text-(--arena-gold) shadow"
                title="홀로그램 포일"
              >
                ✨FOIL
              </span>
            )}
            <span
              className={cn(
                "shrink-0 whitespace-nowrap rounded-sm border px-1.5 py-0.5 text-xs leading-none font-black tracking-wider",
                RARITY_BADGE[card.rarity],
              )}
            >
              {card.rarity}
            </span>
          </div>
        </div>

        {/* Floating Bottom Overlay over Vignette: Form Tag + Series + Character Name + Title */}
        <div className={cn("absolute inset-x-0 bottom-0 z-10", compact ? "px-2 pb-1.5" : "px-2.5 pb-2")}>
          {card.formTag && (
            <div className="mb-1 flex items-center gap-1">
              <span
                className={cn(
                  styles.formTagChip,
                  "inline-flex max-w-full items-center gap-0.5 truncate rounded-sm px-1.5 py-0.5 text-xs leading-none font-black",
                )}
              >
                <span aria-hidden>{card.skillKey === "fusion_resonance" ? "🔗" : "✦"}</span>
                <span className="truncate">{card.formTag}</span>
              </span>
            </div>
          )}
          {series && (
            <div className="mb-1 flex items-center justify-between gap-1">
              <span
                className="min-w-0 truncate rounded-sm border border-white/15 bg-(--arena-well)/92 px-1.5 py-0.5 text-xs leading-none font-extrabold text-(--arena-ink)"
              >
                {series.emblem} {series.name}
              </span>
              {progress && (
                <span
                  className="shrink-0 whitespace-nowrap rounded-sm bg-(--arena-well)/85 px-1.5 py-0.5 text-xs leading-none font-black text-(--arena-gold) tabular-nums"
                >
                  {"★".repeat(Math.min(3, stars))}
                  {stars > 3 ? `+${stars - 3}` : ""}
                </span>
              )}
            </div>
          )}

          <strong
            className={cn(
              "block truncate leading-tight font-black tracking-tight text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]",
              compact ? "text-sm sm:text-[0.9375rem]" : "text-base sm:text-[1.0625rem]",
            )}
          >
            {card.name}
          </strong>
          {!compact && (
            <p className="mt-0.5 truncate text-[0.8125rem] leading-tight font-semibold text-(--arena-muted) drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
              {card.title}
            </p>
          )}
        </div>
      </div>

      {/* Card Footer Strip */}
      <div
        className={cn(
          "relative z-10 mt-auto flex flex-col gap-1.5 bg-(--arena-well)",
          compact ? "px-2 py-1.5" : "px-2.5 py-2",
        )}
      >
        <div className="flex min-h-6 min-w-0 items-center gap-1 whitespace-nowrap">
          {card.classes.map((cls, clsIdx) => {
            const meta = CLASS_META[cls];
            if (!meta) return null;
            const group = getClassGroup(cls);
            return (
              <span
                key={cls}
                title={`${meta.label} (${CLASS_GROUP_META[group].label} · ${CLASS_GROUP_META[group].beats})`}
                className={cn(
                  "inline-flex items-center gap-0.5 rounded-sm px-1.5 py-1 text-xs font-extrabold leading-none whitespace-nowrap",
                  clsIdx === 0 ? "shrink-0" : "min-w-0 overflow-hidden",
                  CLASS_GROUP_STYLE[group],
                )}
              >
                <span aria-hidden className="shrink-0">{meta.emoji}</span>
                <span className="truncate">{meta.label}</span>
              </span>
            );
          })}
        </div>

        {!compact && (
          <div className="min-h-5 truncate text-[0.8125rem] leading-snug font-bold text-(--arena-gold)" title={card.skillName}>
            ⚡ {card.skillName}
          </div>
        )}

        <div
          className={cn(
            "grid grid-cols-3 gap-1 rounded-md border border-white/10 bg-black/30 px-1.5 py-1 text-center tabular-nums",
            compact ? "text-[0.8125rem]" : "text-[0.8125rem] sm:text-sm",
          )}
        >
          <div>
            <span className="block text-xs leading-tight font-bold text-(--arena-muted)">HP</span>
            <strong className="leading-tight font-black text-(--arena-ink)">{hp}</strong>
          </div>
          <div>
            <span className="block text-xs leading-tight font-bold text-(--arena-muted)">ATK</span>
            <strong className="leading-tight font-black text-(--arena-gold)">{atk}</strong>
          </div>
          <div>
            <span className="block text-xs leading-tight font-bold text-(--arena-muted)">SPD</span>
            <strong className="leading-tight font-black text-(--arena-ink)">{spd}</strong>
          </div>
        </div>
      </div>
    </>
  );

  const frameClass = cn(
    styles.cardFrame,
    card.rarity === "UR" && styles.rarityUR,
    card.rarity === "SSR" && styles.raritySSR,
    card.rarity === "SR" && styles.raritySR,
    locked && styles.cardLocked,
    onClick && styles.cardInteractive,
    selected && "ring-3 ring-(--ring) ring-offset-2 ring-offset-background",
    "flex h-full w-full min-w-0 flex-col text-left",
    !onInspect && className,
  );

  const styleVars = { "--card-hue": hue } as React.CSSProperties;

  if (onClick && onInspect) {
    return (
      <div className={cn("relative flex h-full w-full min-w-0 flex-col", className)}>
        <button
          type="button"
          disabled={disabled}
          onClick={onClick}
          style={styleVars}
          aria-pressed={selected || undefined}
          className={cn(frameClass, "flex-1")}
        >
          {content}
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onInspect();
          }}
          aria-label={`${card.name} 스킬 및 상세 보기`}
          title="스킬 · 상세 보기"
          className={cn(
            "absolute z-20 grid place-items-center rounded-full border border-white/35 bg-(--arena-well)/88 text-(--arena-ink) shadow-md transition-colors hover:border-(--arena-gold) hover:bg-(--arena-top) hover:text-(--arena-gold)",
            compact ? "top-10 left-1.5 size-9" : "top-12 left-2.5 size-10",
          )}
        >
          <Info className="size-4" aria-hidden />
        </button>
      </div>
    );
  }

  if (onClick) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        style={styleVars}
        aria-pressed={selected || undefined}
        className={frameClass}
      >
        {content}
      </button>
    );
  }

  return (
    <article style={styleVars} className={frameClass}>
      {content}
    </article>
  );
});

/* ---------------- Card Detail & Master Art Upload Modal ---------------- */

export function CardDetailDialog({
  card,
  series,
  progress,
  artUrl,
  shards,
  isMaster,
  allCards,
  ownedMap,
  onClose,
  onInspectSibling,
  onPickForDeck,
  inDeck,
}: {
  card: DeckCard | null;
  series?: DeckSeries;
  progress?: OwnedCardProgress;
  artUrl?: string;
  shards: number;
  isMaster: boolean;
  allCards?: readonly DeckCard[];
  ownedMap?: Readonly<Record<string, OwnedCardProgress>>;
  onClose: () => void;
  onInspectSibling?: (cardId: string) => void;
  onPickForDeck?: (card: DeckCard) => void;
  inDeck?: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  if (!card) {
    return <ModalFrame open={false} title="" onClose={onClose}>{null}</ModalFrame>;
  }

  const owned = Boolean(progress);
  const stars = progress?.stars ?? 1;
  const starBonusPct = (stars - 1) * 5;
  const craftCost = CRAFT_SHARD_COST[card.rarity];
  const canCraft = shards >= craftCost && stars < 5;
  const hasCustomStorageArt = Boolean(card.imagePath && !/^https?:\/\//i.test(card.imagePath));

  const handleCraft = async () => {
    if (busy) return;
    setBusy(true);
    const res = await craftCardWithShards(card.id);
    setBusy(false);
    if (!res.ok) {
      toast.error(res.msg);
      return;
    }
    cue("win");
    toast.success(owned ? `${card.name} 카드가 ★${res.stars}로 승급했어요! (스탯 +${(res.stars - 1) * 5}%)` : `${card.name} 카드를 도감에 영입했어요!`);
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || busy) return;
    setBusy(true);
    const res = await uploadCardIllustration(card, file);
    setBusy(false);
    if (res.ok) toast.success(res.msg);
    else toast.error(res.msg);
  };

  const handleRemoveArt = async () => {
    if (busy) return;
    setBusy(true);
    const res = await removeCardIllustration(card);
    setBusy(false);
    if (res.ok) toast.success(res.msg);
    else toast.error(res.msg);
  };

  return (
    <ModalFrame
      open={Boolean(card)}
      wide
      title={`${card.name} · ${card.rarity}`}
      description={`${series ? `${series.emblem} ${series.name} · ` : ""}${card.title}`}
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="mx-auto max-w-[248px]">
          <AllStarCard card={card} series={series} progress={progress} artUrl={artUrl} locked={!owned} />
        </div>

        <div className="space-y-2.5 rounded-2xl border border-border bg-well p-3.5 text-sm leading-relaxed">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-black text-foreground">⚡ 고유 필살기 · {card.skillName}</span>
            <span className="rounded-sm bg-secondary px-2 py-0.5 text-xs font-extrabold text-secondary-foreground tabular-nums">
              {card.cost}코스트
            </span>
          </div>
          <p className="text-foreground">{card.skillDesc}</p>

          {series && (
            <div className="border-t border-border pt-2 text-[0.8125rem] text-subtle sm:text-sm">
              <strong className="text-foreground">
                {series.emblem} [{series.synergyName}] 세계관 시너지:
              </strong>{" "}
              {series.synergyDesc}
            </div>
          )}

          {allCards && (() => {
            const myCharKey = getCardCharacterKey(card);
            const siblings = allCards
              .filter((c) => getCardCharacterKey(c) === myCharKey)
              .sort((a, b) => a.cost - b.cost || RARITY_ORDER[b.rarity] - RARITY_ORDER[a.rarity]);
            if (siblings.length <= 1) return null;
            return (
              <div className="space-y-1.5 border-t border-border pt-2 text-[0.8125rem] sm:text-sm">
                <strong className="block text-foreground">
                  ✦ 변신 · 형태 계보 ({siblings.length}종 · 한 덱에 1종 선택 출전)
                </strong>
                <div className="flex flex-wrap gap-1.5">
                  {siblings.map((sib) => {
                    const isSelf = sib.id === card.id;
                    const sibOwned = Boolean(ownedMap?.[sib.id]);
                    return (
                      <button
                        key={sib.id}
                        type="button"
                        disabled={isSelf}
                        onClick={() => onInspectSibling?.(sib.id)}
                        className={cn(
                          "inline-flex min-h-10 items-center gap-1 rounded-lg border px-2.5 text-xs font-bold transition-colors sm:text-[0.8125rem]",
                          isSelf
                            ? "border-primary bg-primary-soft text-foreground"
                            : "border-control bg-field text-foreground hover:bg-muted",
                        )}
                      >
                        <span className="rounded-sm bg-secondary px-1.5 py-0.5 text-xs font-black text-secondary-foreground">
                          {sib.rarity}·{sib.cost}코
                        </span>
                        <span>{sib.formTag || sib.name}</span>
                        {!sibOwned && <span className="text-xs text-subtle">(미보유)</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {allCards && (card.partnerKeys?.length ?? 0) > 0 && (() => {
            const pKeySet = new Set(card.partnerKeys);
            const partnerNames = [
              ...new Set(
                allCards
                  .filter((c) => pKeySet.has(getCardCharacterKey(c)))
                  .map((c) => getCardCharacterKey(c).split(":")[1] || c.name),
              ),
            ];
            if (partnerNames.length === 0) return null;
            return (
              <div className="space-y-1 border-t border-border pt-2 text-[0.8125rem] sm:text-sm">
                <strong className="block text-foreground">
                  🔗 합체 · 유대 공명 파트너: {partnerNames.join(" · ")}
                </strong>
                <p className="text-subtle">
                  파트너와 함께 편성 시 <strong>1명: 공·속 +12%, EP +25 (전투력 +75)</strong> ·{" "}
                  <strong>2명+: 공·속 +24%, EP +45, 보호막 20% (전투력 +160)</strong>
                </p>
              </div>
            );
          })()}

          <div className="space-y-2 border-t border-border pt-2 text-[0.8125rem] text-subtle sm:text-sm">
            <div className="space-y-1.5">
              {card.classes.map((cls) => {
                const meta = CLASS_META[cls];
                if (!meta) return null;
                const group = getClassGroup(cls);
                const groupMeta = CLASS_GROUP_META[group];
                return (
                  <div key={cls} className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={cn(
                          "inline-flex shrink-0 items-center gap-1 rounded-sm px-1.5 py-0.5 text-xs leading-none font-extrabold whitespace-nowrap",
                          CLASS_GROUP_STYLE[group],
                        )}
                      >
                        <span aria-hidden>{meta.emoji}</span>
                        <span>{meta.label}</span>
                      </span>
                      <span className="font-bold text-foreground">
                        {groupMeta.label} · {groupMeta.beats}
                      </span>
                    </div>
                    <p className="text-subtle">{meta.summary}</p>
                  </div>
                );
              })}
            </div>

            <div className="rounded-md border border-border bg-field px-2.5 py-1.5 text-xs font-semibold text-foreground sm:text-[0.8125rem]">
              <span className="mr-1 font-extrabold text-subtle">속성 상성:</span>
              <span>{CLASS_TRIANGLE_SUMMARY}</span>
            </div>
          </div>
        </div>

        {/* Progression & Shard Crafting */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-primary-line bg-primary-soft p-3 text-sm">
          <div>
            <div className="font-extrabold text-foreground">
              {owned ? (
                <span className="inline-flex items-center gap-1">
                  <Star className="size-3.5 fill-current text-warn-ink" aria-hidden />
                  보유 중 · ★{stars} (스탯 +{starBonusPct}% · {progress!.quantity}장
                  {progress!.hasFoil ? ` · ✨ 포일 전투력 +${FOIL_POWER_BONUS}` : ""})
                </span>
              ) : (
                "미보유 캐릭터 (★승급당 스탯 +5%, 최대 +20%)"
              )}
            </div>
            <p className="mt-0.5 text-xs text-subtle tabular-nums sm:text-[0.8125rem]">
              보유 파편: <strong>{shards.toLocaleString()}</strong> / 제작·돌파 비용: <strong>{craftCost}</strong>
            </p>
          </div>

          <Button
            type="button"
            size="sm"
            variant={canCraft ? "default" : "outline"}
            className="min-h-10 font-bold"
            disabled={busy || !canCraft}
            onClick={handleCraft}
          >
            <Wrench className="size-3.5" aria-hidden />
            {stars >= 5 ? "최대 성급(★5)" : owned ? `★${stars + 1} 돌파 (${craftCost})` : `확정 영입 (${craftCost})`}
          </Button>
        </div>

        {/* Master-only Custom Art Override */}
        {isMaster && (
          <div className="rounded-2xl border border-dashed border-control bg-field p-3 text-sm">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 font-extrabold text-foreground">
                <Sparkles className="size-3.5 text-primary" aria-hidden />
                마스터 전용 커스텀 일러스트 업로드
              </span>
              <span className="text-xs text-subtle">
                {hasCustomStorageArt ? "커스텀 업로드 적용됨" : card.imagePath ? "공식 초상화 적용됨" : "기본 심볼"}
              </span>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/webp,image/png,image/jpeg,image/avif"
              className="hidden"
              onChange={handleUpload}
            />
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-10 flex-1 bg-card font-bold"
                disabled={busy}
                onClick={() => fileRef.current?.click()}
              >
                <ImagePlus className="size-4" aria-hidden />
                커스텀 이미지로 교체
              </Button>
              {hasCustomStorageArt && (
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  className="min-h-10 px-3 font-bold"
                  disabled={busy}
                  onClick={handleRemoveArt}
                >
                  <Trash2 className="size-4" aria-hidden />
                  초기화
                </Button>
              )}
            </div>
          </div>
        )}

        <div className="flex gap-2">
          {owned && onPickForDeck && (
            <Button
              type="button"
              variant="default"
              className="min-h-11 flex-1 font-bold"
              onClick={() => {
                onPickForDeck(card);
                onClose();
              }}
            >
              {inDeck ? "덱에서 빼기" : "내 덱에 배치하기"}
            </Button>
          )}
          <Button type="button" variant="secondary" className="min-h-11 flex-1 font-bold" onClick={onClose}>
            닫기
          </Button>
        </div>
      </div>
    </ModalFrame>
  );
}
