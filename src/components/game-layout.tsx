import { cn } from "@/lib/utils";

/** Two-column game screen: setup panel on the left, play area on the right. */
export function GameLayout({ panel, children }: { panel: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="grid gap-[22px] md:grid-cols-[280px_minmax(0,1fr)]">
      {panel}
      {children}
    </div>
  );
}

export function Panel({ className, ...props }: React.ComponentProps<"section">) {
  return <section className={cn("ink-box rounded-[22px] bg-paper p-[18px] md:p-[22px]", className)} {...props} />;
}

export function Stage({ className, ...props }: React.ComponentProps<"section">) {
  return (
    <section className={cn("ink-box relative min-w-0 rounded-[22px] bg-paper-2 p-4 md:p-[23px]", className)} {...props} />
  );
}

export function StepLabel({ children }: { children: React.ReactNode }) {
  return <div className="mb-2 text-[11px] font-extrabold tracking-[1px] text-[#93849b]">{children}</div>;
}

export function PanelTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-0 text-xl font-bold md:mb-5">{children}</h2>;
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
    <span className="rounded-full bg-lime px-[15px] py-2.5 text-xs font-black tracking-[2px] tabular-nums">{children}</span>
  );
}

export function StatusLine({ text, error = false, className }: { text: string; error?: boolean; className?: string }) {
  return (
    <p
      role="status"
      aria-live="polite"
      className={cn(
        "mt-[18px] min-h-[26px] rounded-[10px] px-[15px] py-3 text-[13px]",
        error ? "bg-rose text-danger" : "bg-[#f1ecf8] text-[#766387]",
        className,
      )}
    >
      {text}
    </p>
  );
}

export function Hint({ className, ...props }: React.ComponentProps<"p">) {
  return <p className={cn("my-2.5 text-xs leading-relaxed text-hint", className)} {...props} />;
}

export function FieldLabel({ className, ...props }: React.ComponentProps<"label">) {
  return <label className={cn("mt-5 mb-2 block text-sm font-bold text-[#534762]", className)} {...props} />;
}

export function HudGrid({ items }: { items: { label: string; value: React.ReactNode }[] }) {
  return (
    <div className="my-4 grid grid-cols-3 gap-2.5">
      {items.map((it) => (
        <div key={it.label} className="rounded-xl border-[1.5px] border-[#dfd5ec] bg-lavender px-3 py-2.5 text-center">
          <small className="block text-[11px] font-bold text-muted-foreground">{it.label}</small>
          <strong className="mt-0.5 block text-[17px] text-text tabular-nums sm:text-xl">{it.value}</strong>
        </div>
      ))}
    </div>
  );
}

/** Loading placeholder shown while a client-only game bundle mounts. */
export function GameSkeleton() {
  return (
    <div className="grid gap-[22px] md:grid-cols-[280px_minmax(0,1fr)]" aria-busy="true">
      <div className="ink-box h-64 animate-pulse rounded-[22px] bg-paper" />
      <div className="ink-box h-96 animate-pulse rounded-[22px] bg-paper-2" />
    </div>
  );
}
