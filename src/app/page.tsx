import Link from "next/link";
import { HomeRankingWidget, RecommendedGame } from "@/components/games/loaders";
import { OfficeToolsCards } from "@/components/office-tools-cards";
import { HomeTools } from "@/components/play-tools";
import { Badge } from "@/components/ui/badge";
import { CATEGORY_LABELS, CONTENT, type ContentCategory } from "@/lib/content";

const shortRules: Record<string, string> = {
  ladder: "당첨 · 커피내기 · 순서 뽑기",
  race: "동물을 골라 경주하기",
  bomb: "숨은 폭탄 피하기",
  croc: "물리기 직전에 손 떼기",
  reaction: "초록불에 빠르게 탭",
  target: "25초 동안 별 터치",
  timing: "목표 시간에 멈추기",
  dice: "두 눈의 합계로 승부",
  cards: "100장 수집 · 5:5 덱 배틀",
  rankings: "종합 GP · 스쿼드 대항전",
  squads: "스쿼드·멤버 관리",
};

const ORDER: ContentCategory[] = ["party", "score", "tool"];

export default function HomePage() {
  return (
    <>
      <section className="liquid-hero ink-box mb-3 flex items-center justify-between gap-2 rounded-2xl bg-primary-soft p-3 sm:px-6 sm:py-5">
        <div className="liquid-art" aria-hidden>
          <i />
          <i />
          <i />
        </div>
        <div className="min-w-0">
          <p className="mb-1 hidden text-xs font-extrabold tracking-widest text-subtle sm:block">한 기기 · 함께 한 판</p>
          <h1 className="text-[clamp(17px,5vw,24px)] leading-tight font-black tracking-tight md:text-3xl">
            오늘은 <span className="block min-[530px]:inline">뭐 할까요?</span>
          </h1>
        </div>
        <RecommendedGame />
      </section>

      <HomeTools />
      <HomeRankingWidget />

      {ORDER.map((cat) => {
        const items = CONTENT.filter((c) => c.category === cat);
        if (!items.length) return null;
        return (
          <section key={cat} className="mb-6" aria-labelledby={`cat-${cat}`}>
            <div className="mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 id={`cat-${cat}`} className="text-lg font-black">
                {CATEGORY_LABELS[cat].title}
              </h2>
              <p className="text-xs text-subtle">{CATEGORY_LABELS[cat].description}</p>
            </div>
            {cat === "tool" ? (
              <OfficeToolsCards />
            ) : (
              <ul className="game-list flex flex-wrap justify-start">
                {items.map((c) => (
                  <li key={c.slug} className="min-w-0">
                    <Link
                      href={c.href}
                      prefetch={false}
                      className="ink-box flex h-full flex-col items-center gap-2 rounded-2xl bg-card p-3 text-center transition-transform active:scale-[0.98] md:p-5"
                    >
                      <span className="game-orb" aria-hidden>
                        {c.emoji}
                      </span>
                      <span className="flex flex-wrap items-center justify-center gap-1 text-sm font-black md:text-base">
                        {c.title}
                        {["croc", "reaction"].includes(c.slug) && <Badge className="text-[10px]">신규</Badge>}
                        {c.ranked && (
                          <Badge variant="secondary" className="text-[10px]">
                            공식 랭킹
                          </Badge>
                        )}
                      </span>
                      <span className="text-xs text-subtle sm:hidden">{shortRules[c.slug]}</span>
                      <span className="game-description text-[13px] leading-relaxed text-subtle">{c.summary}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </>
  );
}
