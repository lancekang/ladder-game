"use client";

import { ChevronDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export interface FilterDropdownOption<T extends string = string> {
  value: T;
  label: string;
  badge?: string;
}

/**
 * Compact dropdown filter built on Radix `DropdownMenu` (`modal={false}` to prevent scroll-lock shift).
 * Keeps multi-facet filter bars (30 worlds, rarity, class, cost, sort) in a single responsive row.
 */
export function CardFilterDropdown<T extends string>({
  label,
  value,
  defaultValue,
  options,
  onChange,
  className,
  contentClassName,
}: {
  label: string;
  value: T;
  defaultValue?: T;
  options: readonly FilterDropdownOption<T>[];
  onChange: (next: T) => void;
  className?: string;
  contentClassName?: string;
}) {
  const baseValue = defaultValue ?? options[0]?.value;
  const isFiltered = baseValue !== undefined && value !== baseValue;
  const current = options.find((o) => o.value === value) ?? options[0];

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        className={cn(
          "inline-flex min-h-10 w-full min-w-0 items-center justify-between gap-1.5 rounded-lg border px-3 py-1.5 text-[0.8125rem] font-bold whitespace-nowrap transition-colors sm:w-auto sm:text-sm",
          isFiltered
            ? "border-primary bg-primary-soft text-foreground"
            : "border-control bg-field text-foreground hover:bg-muted data-[state=open]:bg-muted",
          className,
        )}
      >
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <span className="shrink-0 text-xs font-extrabold text-subtle">{label}</span>
          <span className="truncate font-extrabold text-foreground">{current?.label ?? "선택"}</span>
          {current?.badge && (
            <span className="shrink-0 text-xs font-bold text-subtle tabular-nums">{current.badge}</span>
          )}
        </span>
        <ChevronDown className="size-4 shrink-0 text-subtle" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className={cn("min-w-52 border border-control p-1", contentClassName)}
        style={{
          width: "auto",
          maxHeight: "min(20rem, var(--radix-dropdown-menu-content-available-height, 20rem))",
        }}
      >
        <DropdownMenuLabel className="px-2.5 py-1.5 text-xs font-extrabold text-subtle">
          {label} 선택
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup value={value} onValueChange={(v) => onChange(v as T)}>
          {options.map((opt) => (
            <DropdownMenuRadioItem
              key={opt.value}
              value={opt.value}
              className="min-h-10 cursor-pointer justify-between gap-3 py-1.5 pr-8 pl-2.5 text-sm font-bold"
            >
              <span className="truncate">{opt.label}</span>
              {opt.badge && (
                <span className="ml-auto shrink-0 text-xs font-bold opacity-75 tabular-nums">{opt.badge}</span>
              )}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
