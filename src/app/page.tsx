import {HomeTools} from "@/components/play-tools";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { CATEGORY_LABELS, CONTENT, type ContentCategory } from "@/lib/content";
import { HostSummary, RecommendedGame } from "@/components/games/loaders";

const ORDER: ContentCategory[] = ["party", "score", "tool"];

export default function HomePage() {
  return (
    <>
      <section className="liquid-hero ink-box mb-5 flex items-center justify-between gap-2 rounded-[24px] bg-primary-soft p-3 sm:px-6 sm:py-5">
        <div className="liquid-art" aria-hidden>
          <i />
          <i />
          <i />
        </div>
        <div className="min-w-0">
          <p className="mb-1 hidden text-xs font-extrabold tracking-widest text-subtle sm:block">한 기기 · 함께 한 판</p>
          <h1 className="text-[clamp(17px,5vw,24px)] leading-tight font-black tracking-tight md:text-3xl">
            호스트 당번은 <span className="block min-[530px]:inline">누가 될까요?</span>
          </h1>
        </div>
        <RecommendedGame />
      </section>

      <HomeTools/>
      {ORDER.map((cat) => {
        const items = CONTENT.filter((c) => c.category === cat);
        if (!items.length) return null;
        return (
          <section key={cat} className="mb-9" aria-labelledby={`cat-${cat}`}>
            <div className="mb-3.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 id={`cat-${cat}`} className="text-lg font-black">
                {CATEGORY_LABELS[cat].title}
              </h2>
              <p className="text-xs text-subtle">{CATEGORY_LABELS[cat].description}</p>
            </div>
            <ul className="game-list flex flex-wrap justify-start">
              {items.map((c) => (
                <li key={c.slug} className={cat === "tool" ? "office-item" : "min-w-0"}>
                  <Link
                    href={c.href}
                    className="ink-box flex h-full flex-col items-center text-center gap-2 rounded-[22px] bg-card p-3 md:p-5 active:scale-[0.98] transition-transform hover:-translate-y-1"
                  >
                    <span className="game-orb" aria-hidden>
                      {c.emoji}
                    </span>
                    <span className="flex flex-wrap justify-center items-center gap-1 text-sm md:text-base font-black">
                      {c.title}
                      {["croc", "reaction"].includes(c.slug) && <Badge className="text-[10px]">신규</Badge>}
                      {c.ranked && (
                        <Badge variant="secondary" className="text-[10px]">
                          랭킹
                        </Badge>
                      )}
                    </span>
                    <span className="text-[13px] leading-relaxed text-subtle">{c.summary}</span>
                  </Link>
                </li>
              ))}
              {cat === "tool" && (
                <li className="office-item">
                  <HostSummary />
                </li>
              )}
            </ul>
          </section>
        );
      })}
    </>
  );
}
