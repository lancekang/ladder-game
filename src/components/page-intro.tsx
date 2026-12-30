import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { HostDock, RankingDock } from "@/components/games/loaders";
import { contentBySlug } from "@/lib/content";
import type { ScoreGame } from "@/lib/scores";

/** Title row, collapsible host schedule, and (for score games) collapsible official ranking dock. */
export function PageIntro({ slug }: { slug: string }) {
  const item = contentBySlug(slug);
  return (
    <>
      <div className="mb-2 flex min-h-11 min-w-0 items-center gap-2 pr-[142px] md:mb-3 md:pr-[440px]">
        <Link
          href="/"
          prefetch={false}
          aria-label="홈으로"
          className="grid size-11 shrink-0 place-items-center rounded-lg border border-control bg-card md:hidden"
        >
          <ArrowLeft size={20} />
        </Link>
        <div className="min-w-0">
          <h1 className="text-base font-black tracking-tight md:text-2xl">
            {item.emoji} {item.title}
          </h1>
          <p className="hidden truncate text-sm text-subtle lg:block">{item.summary}</p>
        </div>
      </div>
      <HostDock />
      {item.ranked && <RankingDock game={slug as ScoreGame} />}
    </>
  );
}
