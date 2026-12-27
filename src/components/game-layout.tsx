"use client";

import { useId, useState } from "react";
import { ChevronDownIcon } from "lucide-react";
import {usePathname} from "next/navigation";
import {useMatch} from "@/lib/play";
import {GameTools} from "./play-tools";
import { cn } from "@/lib/utils";

/** Two-column game screen: setup panel on the left, play area on the right. */
export function GameLayout({ panel, children }: { panel: React.ReactNode; children: React.ReactNode }) {
  const game=usePathname().split("/").filter(Boolean).at(-1)??"";
  const match=useMatch();
  if(match)return <div className="cup-stage">{children}</div>;
  return (
    <GameTools game={game}><div className="play-grid grid gap-4 md:grid-cols-[280px_minmax(0,1fr)] md:gap-[22px]">
      {panel}
      {children}
    </div></GameTools>
  );
}

/**
 * Setup panel. On desktop it is always open; on mobile it collapses to a
 * one-line summary so the play area is visible without scrolling.
 */
export function Panel({
  step,
  title,
  summary,
  defaultOpen = false,
  action,
  children,
}: {
  /** Primary button (start / new round): stays visible even while collapsed. */
  action?: React.ReactNode;
  step: string;
  title: string;
  /** Shown in place of the content while collapsed on mobile. */
  summary: React.ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const contentId = useId();
  return (
    <section className="ink-box rounded-[22px] bg-card p-4 md:p-[22px]">
      {/* Mobile header: tap to expand / collapse */}
      <button
        type="button"
        aria-expanded={open}
        aria-controls={contentId}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-11 w-full items-center justify-between gap-3 text-left md:hidden"
      >
        <span className="min-w-0">
          <span className="block text-base font-bold">{title}</span>
          {!open && <span className="mt-0.5 block text-xs text-subtle">{summary}</span>}
        </span>
        <span className="flex shrink-0 items-center gap-1 rounded-full border-[1.5px] border-ink bg-field px-3 py-1.5 text-xs font-bold">
          {open ? "접기" : "설정"}
          <ChevronDownIcon className={cn("size-4 transition-transform", open && "rotate-180")} />
        </span>
      </button>
      {/* Desktop header */}
      <div className="hidden md:block">
        <StepLabel>{step}</StepLabel>
        <h2 className="mb-5 text-xl font-bold">{title}</h2>
      </div>
      <div id={contentId} className={cn(open ? "mt-3 block" : "hidden", "md:mt-0 md:block")}>
        {children}
      </div>
      {action && <div className="mt-3">{action}</div>}
    </section>
  );
}

export function Stage({ className, ...props }: React.ComponentProps<"section">) {
  return (
    <section className={cn("ink-box relative min-w-0 rounded-[22px] bg-stage p-4 md:p-[23px]", className)} {...props} />
  );
}

export function StepLabel({ children }: { children: React.ReactNode }) {
  return <div className="mb-2 text-[11px] font-extrabold tracking-[1px] text-subtle">{children}</div>;
}

export function StageHeader({ step, title, aside }: { step: string; title: string; aside?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <StepLabel>{step}</StepLabel>
        <h2 className="text-base font-bold md:text-lg">{title}</h2>
      </div>
      {aside}
    </div>
  );
}

export function PhaseBadge({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-full bg-secondary text-secondary-foreground px-[15px] py-2.5 text-xs font-black tracking-[2px] tabular-nums">{children}</span>
  );
}

export function StatusLine({ text, error = false, className }: { text: string; error?: boolean; className?: string }) {
  return (
    <p
      role="status"
      aria-live="polite"
      className={cn(
        "mt-[18px] min-h-[26px] rounded-[10px] px-[15px] py-3 text-[13px]",
        error ? "bg-danger-soft text-danger" : "bg-primary-soft text-subtle",
        className,
      )}
    >
      {text}
    </p>
  );
}

export function Hint({ className, ...props }: React.ComponentProps<"p">) {
  return <p className={cn("my-2.5 text-xs leading-relaxed text-subtle", className)} {...props} />;
}

export function FieldLabel({ className, ...props }: React.ComponentProps<"label">) {
  return <label className={cn("mt-5 mb-2 block text-sm font-bold text-foreground", className)} {...props} />;
}

export function HudGrid({ items }: { items: { label: string; value: React.ReactNode }[] }) {
  return (
    <div className="my-4 grid grid-cols-3 gap-2.5">
      {items.map((it) => (
        <div key={it.label} className="rounded-xl border-[1.5px] border-primary-line bg-primary-soft px-2 py-2.5 text-center sm:px-3">
          <small className="block text-[11px] font-bold text-muted-foreground">{it.label}</small>
          <strong className="mt-0.5 block text-[17px] text-foreground tabular-nums sm:text-xl">{it.value}</strong>
        </div>
      ))}
    </div>
  );
}

/** Centered dim overlay placed directly over a game board so start / replay stay in the player's gaze. */
export function StageOverlay({
  title,
  description,
  children,
  className,
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 rounded-[inherit] bg-stage/85 p-4 text-center backdrop-blur-[2px]",
        className,
      )}
    >
      {title && <h3 className="text-lg font-black text-foreground sm:text-2xl">{title}</h3>}
      {description && <p className="max-w-md text-xs leading-relaxed font-semibold text-subtle sm:text-sm">{description}</p>}
      <div className="flex flex-wrap items-center justify-center gap-2">{children}</div>
    </div>
  );
}

/** Loading placeholder shown while a client-only game bundle mounts. */
export function GameSkeleton() {
  return (
    <div className="grid gap-4 md:grid-cols-[280px_minmax(0,1fr)] md:gap-[22px]" aria-busy="true">
      <div className="ink-box h-16 animate-pulse rounded-[22px] bg-card md:h-64" />
      <div className="ink-box h-96 animate-pulse rounded-[22px] bg-stage" />
    </div>
  );
}
