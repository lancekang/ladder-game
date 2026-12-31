"use client";

import { Puzzle, Sparkles } from "lucide-react";
import { ModalFrame } from "@/components/squad-dialogs";
import { Button } from "@/components/ui/button";
import {
  CRAFT_SHARD_COST,
  DUPLICATE_SHARD_GAIN,
  FOIL_DUPLICATE_SHARD_GAIN,
  PACK_RARITY_RATES,
  PREMIUM_PACK_RATE_SUMMARY,
  type CardRarity,
} from "@/lib/card-battle";
import { cn } from "@/lib/utils";

const RARITY_TAG_CLASS: Record<CardRarity, string> = {
  UR: "border-hot bg-hot text-hot-foreground",
  SSR: "border-warn-line bg-warn-soft text-warn-ink",
  SR: "border-primary-line bg-primary text-primary-foreground",
  R: "border-control bg-info text-info-foreground",
  N: "border-control bg-well text-subtle",
};

const LOOP_STEPS = [
  {
    step: "1단계 · 무료 팩 개봉",
    desc: "매일 출석(1팩) + 스코어 게임 1판(1팩) + 서로 다른 2종목(1팩) = 하루 최대 3팩(9장).",
  },
  {
    step: "2단계 · 중복 자동 파편화 & 성급 돌파",
    desc: "이미 보유한 카드가 또 나오면 자동으로 성급 돌파(★당 스탯 +5%, 최대 ★5 = +20%)되고, 등급별 아케이드 파편이 적립됩니다! (✨홀로그램 중복 시 1.5배!)",
  },
  {
    step: "3단계 · 원하는 카드 확정 영입/돌파",
    desc: "도감에서 카드를 눌러 원하는 캐릭터를 파편으로 확정 영입하거나 ★5까지 돌파할 수 있습니다.",
  },
] as const;

export function ShardGuideDialog({
  open,
  shards,
  craftableCount,
  onClose,
  onGoPackShop,
  onGoCraftableCodex,
}: {
  open: boolean;
  shards: number;
  craftableCount: number;
  onClose: () => void;
  onGoPackShop: () => void;
  onGoCraftableCodex: () => void;
}) {
  return (
    <ModalFrame
      open={open}
      wide
      title="🧩 아케이드 파편 & 천장 가이드"
      description="중복 카드는 자동으로 파편이 되어 원하는 캐릭터를 확정 영입하거나 ★5까지 돌파할 수 있어요."
      onClose={onClose}
    >
      <div className="space-y-4">
        {/* 1. Top Summary Card */}
        <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-primary-line bg-primary-soft p-3.5">
          <div className="space-y-0.5">
            <span className="block text-xs font-bold text-subtle">현재 보유 파편</span>
            <strong className="text-base font-black text-foreground tabular-nums">
              🧩 {shards.toLocaleString()}개
            </strong>
          </div>
          <div className="space-y-0.5 border-l border-border pl-3">
            <span className="block text-xs font-bold text-subtle">지금 제작 · 돌파 가능</span>
            <strong className="text-base font-black text-primary tabular-nums">
              {craftableCount.toLocaleString()}종
            </strong>
          </div>
        </div>

        {/* 2. 3-Step Loop */}
        <div className="space-y-2">
          <h2 className="text-[0.8125rem] font-extrabold tracking-wide text-subtle sm:text-sm">파편 순환 3단계</h2>
          <ol className="space-y-2">
            {LOOP_STEPS.map((item) => (
              <li
                key={item.step}
                className="rounded-xl border border-border bg-well p-3 text-[0.8125rem] leading-relaxed sm:text-sm"
              >
                <strong className="block font-black text-foreground">{item.step}</strong>
                <p className="mt-0.5 text-subtle">{item.desc}</p>
              </li>
            ))}
          </ol>
        </div>

        {/* 3. Rarity Rates, Duplicate Shards & Craft Cost Table */}
        <div className="space-y-2">
          <h2 className="text-[0.8125rem] font-extrabold tracking-wide text-subtle sm:text-sm">
            등급별 출현 확률 · 중복 파편 · 확정 제작 비용
          </h2>
          <div className="overflow-x-auto rounded-xl border border-border bg-field">
            <table className="w-full border-collapse text-left text-[0.8125rem] tabular-nums sm:text-sm">
              <thead>
                <tr className="border-b border-border bg-well text-xs font-extrabold text-subtle sm:text-[0.8125rem]">
                  <th scope="col" className="px-2.5 py-2">
                    등급
                  </th>
                  <th scope="col" className="px-2.5 py-2 text-right">
                    확률
                  </th>
                  <th scope="col" className="px-2.5 py-2 text-right">
                    중복 보상
                  </th>
                  <th scope="col" className="px-2.5 py-2 text-right">
                    ✨포일 중복
                  </th>
                  <th scope="col" className="px-2.5 py-2 text-right">
                    확정 제작
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {PACK_RARITY_RATES.map((row) => {
                  const canAfford = shards >= CRAFT_SHARD_COST[row.rarity];
                  return (
                    <tr key={row.rarity} className="hover:bg-muted/60">
                      <td className="px-2.5 py-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={cn(
                              "inline-block min-w-9 rounded-sm border px-1.5 py-0.5 text-center text-xs leading-none font-black",
                              RARITY_TAG_CLASS[row.rarity],
                            )}
                          >
                            {row.rarity}
                          </span>
                          <span className="font-bold text-foreground">{row.label}</span>
                        </div>
                      </td>
                      <td className="px-2.5 py-2 text-right font-bold text-subtle">{row.rateLabel}</td>
                      <td className="px-2.5 py-2 text-right font-bold text-foreground">
                        +{DUPLICATE_SHARD_GAIN[row.rarity].toLocaleString()}
                      </td>
                      <td className="px-2.5 py-2 text-right font-black text-primary">
                        +{FOIL_DUPLICATE_SHARD_GAIN[row.rarity].toLocaleString()}
                      </td>
                      <td
                        className={cn(
                          "px-2.5 py-2 text-right font-black",
                          canAfford ? "text-success" : "text-foreground",
                        )}
                      >
                        {CRAFT_SHARD_COST[row.rarity].toLocaleString()}개
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* 4. Pity / Ceiling & Pickup / Premium Ticket Quick Note */}
        <div className="space-y-2 rounded-xl border border-warn-line bg-warn-soft p-3 text-[0.8125rem] leading-relaxed text-warn-ink sm:text-sm">
          <div className="flex items-start gap-2">
            <Sparkles className="mt-0.5 size-4 shrink-0" aria-hidden />
            <p>
              <strong>UR(0.8%) · SSR(2.5%)</strong> 카드는 출현 확률이 낮지만, 매일 무료 팩과 픽업 세계관(35% 집중)으로 파편을 모으면
              운에 기대지 않고도 원하는 최애 캐릭터를 반드시 확정 영입할 수 있어요!
            </p>
          </div>
          <p className="border-t border-warn-line/50 pt-1.5 text-xs font-bold sm:text-[0.8125rem]">
            ✨ SR+ 프리미엄 티켓 확률: {PREMIUM_PACK_RATE_SUMMARY}
          </p>
          <p className="border-t border-warn-line/50 pt-1.5 text-xs font-bold sm:text-[0.8125rem]">
            ⚗️ 카드 합성 승급: N 3장 → R · R 4장 → SR · SR 5장 → SSR · SSR 6장 → UR (동일 세계관 재료 투입 시 해당 세계관 100% 확정!)
          </p>
        </div>

        {/* 5. Bottom CTA Buttons */}
        <div className="flex flex-col gap-2 pt-1 sm:flex-row">
          <Button
            type="button"
            variant="cta"
            className="min-h-11 flex-1 font-black"
            onClick={() => {
              onClose();
              onGoPackShop();
            }}
          >
            <span aria-hidden>🎁</span> 무료 팩 열러 가기
          </Button>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 flex-1 bg-field font-bold tabular-nums"
            onClick={() => {
              onClose();
              onGoCraftableCodex();
            }}
          >
            <span aria-hidden>📖</span> 제작 가능 카드 보기 ({craftableCount.toLocaleString()}종)
          </Button>
        </div>
      </div>
    </ModalFrame>
  );
}

export function ShardEconomyBanner({
  shards,
  craftableCount,
  onOpenGuide,
  onGoCraftableCodex,
}: {
  shards: number;
  craftableCount: number;
  onOpenGuide: () => void;
  onGoCraftableCodex: () => void;
}) {
  return (
    <section
      aria-label="아케이드 파편 경제 안내"
      className="ink-box flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card p-3.5 sm:p-4"
    >
      <div className="flex min-w-[220px] flex-1 items-start gap-2.5">
        <div className="grid size-10 shrink-0 place-items-center rounded-xl border border-primary-line bg-secondary text-secondary-foreground">
          <Puzzle className="size-5" aria-hidden />
        </div>
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-black text-foreground">중복 카드 = 자동 파편 적립 (✨홀로그램 1.5배)</h3>
            <span className="rounded-sm bg-secondary px-2 py-0.5 text-xs font-black text-secondary-foreground tabular-nums">
              보유 🧩 {shards.toLocaleString()}개
            </span>
          </div>
          <p className="text-sm leading-relaxed text-subtle">
            이미 보유한 카드는 자동 성급 돌파와 함께 파편으로 적립되어 도감에서 원하는 캐릭터를 확정 제작할 수 있어요.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" className="min-h-10 bg-field text-[0.8125rem] font-bold sm:text-sm" onClick={onOpenGuide}>
          <span aria-hidden>🧩</span> 파편 가이드 보기
        </Button>
        <Button
          type="button"
          variant={craftableCount > 0 ? "default" : "secondary"}
          className="min-h-10 text-[0.8125rem] font-bold tabular-nums sm:text-sm"
          onClick={onGoCraftableCodex}
        >
          <span aria-hidden>📖</span> 제작 가능 ({craftableCount.toLocaleString()}종)
        </Button>
      </div>
    </section>
  );
}
