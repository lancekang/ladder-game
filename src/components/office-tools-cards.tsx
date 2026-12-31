"use client";

import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/lib/auth";
import { CONTENT } from "@/lib/content";

const shortToolRules: Record<string, string> = {
  cards: "1,100장 수집 · 5:5 덱 배틀",
  rankings: "종합 GP · 스쿼드 대항전",
  squads: "담당 스쿼드·멤버 관리",
};

/**
 * Renders the Office Arena & Tools cards on the Home hub, showing `squads` only to Leaders and Master.
 */
export function OfficeToolsCards() {
  const { isLeader } = useAuth();
  const items = CONTENT.filter((c) => c.category === "tool" && (!c.leaderOnly || isLeader));

  return (
    <ul className="game-list flex flex-wrap justify-start">
      {items.map((c) => (
        <li key={c.slug} className="office-item">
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
              {c.slug === "cards" && <Badge className="text-[10px]">신규</Badge>}
            </span>
            <span className="text-xs text-subtle sm:hidden">{shortToolRules[c.slug]}</span>
            <span className="game-description text-[13px] leading-relaxed text-subtle">{c.summary}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
