"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDownIcon } from "lucide-react";
import { AuthMenu } from "@/components/auth/auth-menu";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeMenu } from "@/components/theme-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/lib/auth";
import { CATEGORY_LABELS, CONTENT, type ContentCategory, type ContentItem } from "@/lib/content";
import { cn } from "@/lib/utils";

const ORDER: ContentCategory[] = ["party", "score", "tool"];

const isActive = (pathname: string, c: ContentItem) => pathname === c.href || pathname.startsWith(c.href + "/");

const tabClass = (active: boolean) =>
  cn(
    "inline-flex max-sm:w-full max-sm:justify-center max-sm:gap-1 max-sm:px-1 max-sm:text-xs min-h-11 items-center gap-1.5 rounded-lg border-2 border-ink px-2 md:px-3 py-1.5 text-sm font-bold transition-transform hover:-translate-y-0.5",
    active
      ? "bg-primary text-primary-foreground shadow-[0_3px_0_var(--color-ink-shadow)]"
      : "bg-card text-foreground data-[state=open]:bg-primary-soft",
  );

export function SiteHeader() {
  const pathname = usePathname();
  const { isLeader } = useAuth();
  const playing = /^\/(games\/|cup(?:\/|$))/.test(pathname);

  return (
    <header className={cn("border-b border-border bg-background/80", playing && "max-md:hidden")}>
      <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-x-4 gap-y-2.5 px-4 py-3 md:px-7 md:py-4">
        <Link
          href="/"
          prefetch={false}
          aria-label="DFLUID ARCADE"
          className="inline-flex min-h-11 shrink-0 items-center rounded-lg px-0.5 transition-transform hover:-translate-y-0.5 focus-visible:outline-offset-4"
        >
          <BrandLogo />
        </Link>
        <div className="contents sm:flex sm:max-w-full sm:items-center sm:gap-2">
          <nav className="order-last w-full min-w-0 py-1 sm:order-none sm:w-auto" aria-label="콘텐츠">
            <ul className="grid grid-cols-3 gap-1 sm:flex sm:gap-2">
              {ORDER.map((cat) => {
                const items = CONTENT.filter((c) => c.category === cat && (!c.leaderOnly || isLeader));
                if (!items.length) return null;
                const current = items.find((c) => isActive(pathname, c));
                if (items.length === 1) {
                  const c = items[0];
                  return (
                    <li key={cat}>
                      <Link
                        href={c.href}
                        prefetch={false}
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
                        <span className="sm:hidden">{cat === "tool" ? "도구" : CATEGORY_LABELS[cat].title}</span>
                        <span className="hidden sm:inline">
                          {current ? `${current.emoji} ${current.title}` : CATEGORY_LABELS[cat].title}
                        </span>
                        <ChevronDownIcon className="size-4" aria-hidden />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="min-w-52">
                        {items.map((c) => (
                          <DropdownMenuItem key={c.slug} asChild className="min-h-10 text-sm font-bold">
                            <Link href={c.href} prefetch={false} aria-current={isActive(pathname, c) ? "page" : undefined}>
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
          <div className="flex items-center gap-1.5">
            <AuthMenu />
            <ThemeMenu />
          </div>
        </div>
      </div>
    </header>
  );
}
