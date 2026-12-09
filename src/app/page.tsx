import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { CATEGORY_LABELS, CONTENT, type ContentCategory } from "@/lib/content";
import { HostSummary } from "@/components/games/loaders";

const ORDER: ContentCategory[] = ["party", "score", "tool"];

export default function HomePage() {
  return (
    <>
      <section className="mb-8 flex items-center justify-between gap-5">
        <div>
          <div className="text-[10px] font-extrabold tracking-[2px] text-subtle">PARTY · SCORE · OFFICE</div>
          <h1 className="my-2.5 text-[clamp(28px,3.5vw,42px)] font-black tracking-[-2px]">
            오늘은 뭘로 <span className="text-primary">한 판 정할까요?</span>
          </h1>
          <p className="text-sm text-subtle">
            즉석 내기 게임부터 랭킹을 겨루는 스코어 게임, 이달의 오피스 호스트 정하기까지.
          </p>
        </div>
        <div
          aria-hidden
          className="flex size-[65px] shrink-0 rotate-[10deg] flex-col items-center justify-center rounded-[18px] border-2 border-ink bg-accent text-[26px] text-accent-foreground shadow-[4px_4px_0_var(--color-ink-shadow)] md:size-[95px] md:rounded-[26px] md:text-[42px]"
        >
          🎲
          <small className="text-[8px] tracking-[1px] md:text-[10px]">LUCKY</small>
        </div>
      </section>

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
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((c) => (
                <li key={c.slug}>
                  <Link
                    href={c.href}
                    className="ink-box flex h-full flex-col gap-2 rounded-[22px] bg-card p-5 transition-transform hover:-translate-y-1"
                  >
                    <span className="text-4xl" aria-hidden>
                      {c.emoji}
                    </span>
                    <span className="flex items-center gap-2 text-base font-black">
                      {c.title}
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
                <li>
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
