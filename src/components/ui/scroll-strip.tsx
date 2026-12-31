"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { prefersReducedMotion } from "@/lib/random";
import { cn } from "@/lib/utils";

interface ScrollStripProps {
  children: React.ReactNode;
  className?: string;
  scrollerClassName?: string;
  role?: React.AriaRole;
  ariaLabel?: string;
  tone?: "surface" | "arena";
  stepPx?: number;
}

/**
 * Horizontally scrollable strip with dynamic edge fade (`mask-image`) and
 * mouse-accessible left/right navigation buttons whenever content overflows.
 */
export function ScrollStrip({
  children,
  className,
  scrollerClassName,
  role,
  ariaLabel,
  tone = "surface",
  stepPx = 240,
}: ScrollStripProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState({ left: false, right: false });

  const update = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const left = el.scrollLeft > 2;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    setOverflow((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const frame = requestAnimationFrame(update);
    const onScroll = () => update();
    const onResize = () => update();

    el.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);

    const ro = new ResizeObserver(() => update());
    ro.observe(el);
    for (const child of el.children) ro.observe(child);

    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      ro.disconnect();
    };
  }, [update, children]);

  const scrollByDir = (dir: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({
      left: dir * stepPx,
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
  };

  const hasOverflow = overflow.left || overflow.right;
  const maskImage =
    overflow.left && overflow.right
      ? "linear-gradient(to right, transparent 0, black 20px, black calc(100% - 20px), transparent 100%)"
      : overflow.left
        ? "linear-gradient(to right, transparent 0, black 20px, black 100%)"
        : overflow.right
          ? "linear-gradient(to right, black 0, black calc(100% - 20px), transparent 100%)"
          : undefined;

  const btnClass = cn(
    "grid size-10 shrink-0 place-items-center rounded-lg border transition-colors disabled:cursor-not-allowed disabled:opacity-30",
    tone === "arena"
      ? "border-white/25 bg-(--arena-well)/90 text-(--arena-ink) hover:bg-white/15"
      : "border-control bg-field text-foreground hover:bg-muted",
  );

  return (
    <div className={cn("relative flex min-w-0 items-center gap-1.5", className)}>
      {hasOverflow && (
        <button
          type="button"
          onClick={() => scrollByDir(-1)}
          disabled={!overflow.left}
          aria-label="왼쪽으로 스크롤"
          className={btnClass}
        >
          <ChevronLeft className="size-4" aria-hidden />
        </button>
      )}

      <div
        ref={scrollerRef}
        role={role}
        aria-label={ariaLabel}
        style={maskImage ? { maskImage, WebkitMaskImage: maskImage } : undefined}
        className={cn(
          "flex min-w-0 flex-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          scrollerClassName,
        )}
      >
        {children}
      </div>

      {hasOverflow && (
        <button
          type="button"
          onClick={() => scrollByDir(1)}
          disabled={!overflow.right}
          aria-label="오른쪽으로 스크롤"
          className={btnClass}
        >
          <ChevronRight className="size-4" aria-hidden />
        </button>
      )}
    </div>
  );
}
