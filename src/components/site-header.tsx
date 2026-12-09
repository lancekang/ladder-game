"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { CONTENT } from "@/lib/content";

export function SiteHeader() {
  const pathname = usePathname();
  return (
    <header className="border-b border-[#e5dfd1] bg-background/80 backdrop-blur">
      <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-3 px-4 py-4 md:px-7">
        <Link href="/" className="text-[22px] font-black tracking-tight">
          🎲 한 칸의 운
        </Link>
        <span className="hidden text-xs text-[#82798b] md:inline">친구들과 함께 · 작은 운의 놀이터</span>
      </div>
      <nav aria-label="콘텐츠" className="mx-auto max-w-[1240px] overflow-x-auto px-4 pb-3 md:px-7">
        <ul className="flex gap-2">
          {CONTENT.map((c) => {
            const active = pathname === c.href || pathname.startsWith(c.href + "/");
            return (
              <li key={c.slug} className="shrink-0">
                <Link
                  href={c.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-block rounded-xl border-2 border-ink px-3.5 py-2 text-sm font-bold text-[#534762] transition-transform hover:-translate-y-0.5",
                    active ? "bg-lime shadow-[0_3px_0_var(--color-ink)]" : "bg-paper",
                  )}
                >
                  {c.emoji} {c.title}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </header>
  );
}
