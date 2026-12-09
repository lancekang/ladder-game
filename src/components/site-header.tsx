"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDownIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { CATEGORY_LABELS, CONTENT, type ContentCategory, type ContentItem } from "@/lib/content";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ThemeMenu } from "@/components/theme-menu";

const ORDER: ContentCategory[] = ["party", "score", "tool"];

const isActive = (pathname: string, c: ContentItem) => pathname === c.href || pathname.startsWith(c.href + "/");

const tabClass = (active: boolean) =>
  cn(
    "inline-flex min-h-10 items-center gap-1.5 rounded-xl border-2 border-ink px-3 py-1.5 text-sm font-bold transition-transform hover:-translate-y-0.5",
    active
      ? "bg-primary text-primary-foreground shadow-[0_3px_0_var(--color-ink-shadow)]"
      : "bg-card text-foreground data-[state=open]:bg-primary-soft",
  );

/**
 * Header navigation grouped by category so it scales as content is added:
 * a category with one item is a plain link, otherwise a dropdown.
 */
export function SiteHeader() {
  const pathname = usePathname();
  return (
    <header className="border-b border-border bg-background/80 backdrop-blur">
      <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-x-4 gap-y-2.5 px-4 py-3 md:px-7 md:py-4">
        <Link href="/" className="text-[22px] font-black tracking-tight">
          🎲 한 칸의 운
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <nav aria-label="콘텐츠">
            <ul className="flex flex-wrap gap-2">
              {ORDER.map((cat) => {
                const items = CONTENT.filter((c) => c.category === cat);
                if (!items.length) return null;
                const current = items.find((c) => isActive(pathname, c));
                if (items.length === 1) {
                  const c = items[0];
                  return (
                    <li key={cat}>
                      <Link
                        href={c.href}
                        aria-current={current ? "page" : undefined}
                        className={tabClass(Boolean(current))}
                      >
                        {c.emoji} {c.title.replace("오피스 호스트 ", "")}
                      </Link>
                    </li>
                  );
                }
                return (
                  <li key={cat}>
                    <DropdownMenu>
                      <DropdownMenuTrigger className={tabClass(Boolean(current))}>
                        {current ? `${current.emoji} ${current.title}` : CATEGORY_LABELS[cat].title}
                        <ChevronDownIcon className="size-4" aria-hidden />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="min-w-52">
                        {items.map((c) => (
                          <DropdownMenuItem key={c.slug} asChild className="min-h-10 text-sm font-bold">
                            <Link href={c.href} aria-current={isActive(pathname, c) ? "page" : undefined}>
                              <span aria-hidden>{c.emoji}</span>
                              {c.title}
                              {isActive(pathname, c) && <span className="ml-auto text-xs text-subtle">현재</span>}
                            </Link>
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </li>
                );
              })}
            </ul>
          </nav>
          <ThemeMenu />
        </div>
      </div>
    </header>
  );
}
