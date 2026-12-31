"use client";

import { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import { ChevronDownIcon } from "lucide-react";
import {copyText, useMatch} from "@/lib/play";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Two-column game screen: setup panel on the left, play area on the right. */
export function GameLayout({
  panel,
  cupOptions,
  children,
}: {
  panel: React.ReactNode;
  /** Options that also apply in the mini-olympics, where the setup panel is hidden. */
  cupOptions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const match=useMatch();
  if(match)return <div className="cup-stage h-full">
    {cupOptions && <details className="play-details">
      <summary>경기 설정 · 첫 도전 전까지 변경 가능</summary>
      <div className="mt-2 rounded-lg bg-card p-3">
        <p className="text-sm text-subtle">모든 참가자에게 같은 설정이 적용돼요.</p>
        {cupOptions}
      </div>
    </details>}
    {children}
  </div>;
  return (
    <div className="play-grid grid">
      {panel}
      {children}
    </div>
  );
}

/** Keep the setup summary visible above the board on small screens. */
export function Panel({
  step,
  title,
  summary,
  defaultOpen = false,
  onReset,
  resetDisabled = false,
  children,
}: {
  /** Puts this game's options back to their defaults (never the roster or the records). */
  onReset?: () => void;
  resetDisabled?: boolean;
  step: string;
  title: string;
  /** Shown in place of the content while collapsed on mobile. */
  summary: React.ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const contentId = useId();
  const reset = onReset && (
    <Button variant="outline" className="min-h-10 bg-field px-2.5 text-xs font-bold" disabled={resetDisabled} onClick={onReset}>
      ↺ 옵션 초기화
    </Button>
  );
  return (
    <section className="ink-box min-w-0 rounded-2xl bg-card px-3 py-1.5 md:p-4">
      {/* Mobile header: tap to expand / collapse */}
      <button
        type="button"
        aria-expanded={open}
        aria-controls={contentId}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-11 w-full items-center justify-between gap-3 text-left md:hidden"
      >
        <span className="min-w-0 text-sm font-bold [overflow-wrap:anywhere]">
          {open ? title : summary}
        </span>
        <span className="flex shrink-0 items-center gap-1 rounded-lg border-[1.5px] border-ink bg-field px-3 py-1.5 text-xs font-bold">
          {open ? "접기" : "설정"}
          <ChevronDownIcon className={cn("size-4 transition-transform", open && "rotate-180")} />
        </span>
      </button>
      {/* Desktop header */}
      <div className="hidden md:block">
        <div className="flex min-h-9 items-center justify-between gap-2">
          <StepLabel className="mb-0">{step}</StepLabel>
          {reset}
        </div>
        <h2 className="mt-1 mb-4 text-lg font-bold">{title}</h2>
      </div>
      <div id={contentId} className={cn(open ? "mt-3 block" : "hidden", "md:mt-0 md:block")}>
        {reset && <div className="mb-3 flex justify-end md:hidden">{reset}</div>}
        {children}
      </div>
    </section>
  );
}

export function Stage({ className, ...props }: React.ComponentProps<"section">) {
  return (
    <section className={cn("ink-box relative flex min-w-0 flex-col rounded-2xl bg-stage p-4", className)} {...props} />
  );
}

export function StepLabel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("mb-2 text-[11px] font-extrabold tracking-[1px] text-subtle", className)}>{children}</div>;
}

export function StageHeader({ step, title, aside }: { step?: string; title: string; aside?: React.ReactNode }) {
  return (
    <div className="flex min-h-9 flex-wrap items-center justify-between gap-3 [overflow-wrap:anywhere]">
      <div>
        {step && <StepLabel>{step}</StepLabel>}
        <h2 className="text-base font-bold md:text-lg">{title}</h2>
      </div>
      {aside}
    </div>
  );
}

export function PhaseBadge({ children }: { children: React.ReactNode }) {
  const labels: Record<string, string> = { READY: "준비", PLAYING: "진행 중", "BOOM!": "폭발", "CLEAR!": "성공", RUNNING: "도전 중", "GO!": "시작", FINISH: "완료", "PERFECT!": "초정밀", "DOUBLE!": "더블", RETRY: "재도전" };
  return (
    <span className="rounded-sm bg-secondary text-secondary-foreground px-3 py-1.5 text-xs font-black tabular-nums">{typeof children === "string" ? labels[children] ?? children : children}</span>
  );
}

export function StatusLine({ text, error = false, className }: { text: string; error?: boolean; className?: string }) {
  return (
    <p
      role="status"
      aria-live="polite"
      className={cn(
        "mt-4 rounded-lg px-3.5 py-3 text-[13px]",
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
    <div className="my-4 grid grid-cols-3 gap-2 [overflow-wrap:anywhere]">
      {items.map((it) => (
        <div key={it.label} className="rounded-lg border border-primary-line bg-primary-soft px-2 py-2.5 text-center sm:px-3">
          <small className="block text-[11px] font-bold text-muted-foreground">{it.label}</small>
          <strong className="mt-0.5 block text-[17px] text-foreground tabular-nums sm:text-xl">{it.value}</strong>
        </div>
      ))}
    </div>
  );
}

/** Message card centered over a game board. It holds text only: actions live in the ActionBar. */
export function StageOverlay({
  title,
  description,
  copy,
  className,
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  /** Result text offered through a "결과 복사" button. */
  copy?: string;
  className?: string;
}) {
  return (
    <div className={cn("absolute inset-0 z-20 grid grid-rows-[minmax(0,1fr)] place-items-center rounded-[inherit] bg-background/40 p-3 text-center", className)}>
      <div
        role="status"
        aria-live="polite"
        className="flex min-w-0 max-h-full max-w-md flex-col items-center gap-2.5 overflow-y-auto rounded-2xl border border-control bg-popover px-5 py-4 text-popover-foreground shadow-lg"
      >
        {title && <h3 className="text-lg font-black sm:text-2xl">{title}</h3>}
        {description && <div className="text-xs leading-relaxed font-semibold text-subtle sm:text-sm">{description}</div>}
        {copy && <CopyResult text={copy} />}
      </div>
    </div>
  );
}

export function CopyResult({
  text,
  tone = "default",
  className,
}: {
  text: string;
  tone?: "default" | "arena";
  className?: string;
}) {
  return (
    <button
      type="button"
      className={cn(
        "min-h-10 px-3 text-xs font-bold underline underline-offset-4",
        tone === "arena" ? "text-(--arena-ink)" : "text-foreground",
        className,
      )}
      onClick={() => copyText(text)}
    >
      결과 복사
    </button>
  );
}

type BarButton = Omit<React.ComponentProps<"button">, "children"> & { label: React.ReactNode; hint?: boolean };
export const ACTION_GUARD_MS = 350;
/** Keeps the handoff guard alive across a change of game component. */
export const HandoffLock = createContext(false);

/**
 * The one place for a game's actions: a full-width glass strip along the bottom of the screen with
 * equally wide buttons (start over · main · secondary) in the middle.
 */
export function ActionBar({
  main,
  left,
  right,
  tone = "accent",
  lockKey,
  immediate = false,
  guardMount = false,
}: {
  main: BarButton;
  left: BarButton;
  right?: BarButton;
  tone?: "accent" | "hot";
  /** When this changes, presses are ignored briefly so a double tap cannot trigger the next action. */
  lockKey: string;
  /** Time-sensitive input (e.g. stop) must work on the very first frame. */
  immediate?: boolean;
  /** Replacing an existing bar after a press, e.g. a freshly drawn race. */
  guardMount?: boolean;
}) {
  const match = useMatch();
  const next = match?.next;
  const state = next ? "next:" + next.label : lockKey;
  const pressed = useRef<{button: Element; state: string} | null>(null);
  const [ready, setReady] = useState(guardMount ? null : state);
  const handoff = useContext(HandoffLock);
  const locked = (handoff || ready !== state) && (!immediate || Boolean(next));
  useEffect(() => {
    if (state === ready) return;
    const id = window.setTimeout(() => setReady(state), ACTION_GUARD_MS);
    return () => window.clearTimeout(id);
  }, [state, ready]);
  function remember(target: EventTarget) {
    const button = target instanceof Element && target.closest("button");
    pressed.current = button ? { button, state } : null;
  }

  const mainButton: BarButton = next ? { label: next.label, onClick: next.go } : main;
  // The mini-olympics always shows two buttons; the first one borrows the secondary action while it is usable.
  const leftButton: BarButton = !match
    ? left
    : !next && right && !right.disabled
      ? right
      : { label: "↺ 이 도전 다시", disabled: !next, onClick: next?.redo };
  const rightButton = match ? undefined : right;
  const slot = (button: BarButton, variant: "soft" | "cta", tint = "") => {
    const { label, className, hint, ...props } = button;
    if (hint) return <span role="status" className="bar-hint grid h-full min-w-0 flex-1 place-items-center text-center text-sm font-bold">{label}</span>;
    return (
      <Button
        type="button"
        variant={variant}
        className={cn("h-full min-w-0 flex-1 px-2 text-[13px] leading-tight font-bold whitespace-normal sm:text-base", tint, className)}
        {...props}
        aria-disabled={locked || props.disabled || undefined}
      >
        {label}
      </Button>
    );
  };
  return (
    <div
      className="action-bar"
      role="group"
      aria-label="게임 조작"
      onPointerDownCapture={(e) => {
        if (!e.isPrimary || locked) {
          pressed.current = null;
          e.stopPropagation();
        } else remember(e.target);
      }}
      onPointerCancelCapture={() => { pressed.current = null; }}
      onKeyDownCapture={(e) => {
        if (e.key !== " " && e.key !== "Enter") return;
        if (locked || e.repeat) {
          e.preventDefault();
          e.stopPropagation();
        } else remember(e.target);
      }}
      onClickCapture={(e) => {
        const start = pressed.current;
        pressed.current = null;
        const samePress = start && start.state === state && start.button.contains(e.target as Node);
        // Assistive technology can issue a click without a pointer or key press.
        if (locked || (e.detail > 0 && !samePress)) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
    >
      {slot(leftButton, "soft")}
      {slot(mainButton, "cta", !next && tone === "hot" ? "bar-hot" : "")}
      {rightButton && slot(rightButton, "soft")}
    </div>
  );
}

/** Scrolls only when part of the board is hidden; the action bar keeps its place on screen. */
export function showBoard(el: HTMLElement | null) {
  el?.scrollIntoView({ block: "nearest" });
}

/** Loading placeholder shown while a client-only game bundle mounts. */
export function GameSkeleton() {
  return (
    <div className="play-grid grid" aria-busy="true">
      <div className="ink-box h-16 animate-pulse rounded-2xl bg-card md:h-64" />
      <div className="ink-box h-96 animate-pulse rounded-2xl bg-stage" />
    </div>
  );
}
