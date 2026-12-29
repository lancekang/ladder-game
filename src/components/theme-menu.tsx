"use client";

import { PaletteIcon } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { THEMES, type ThemeId } from "@/lib/theme";
import { setTheme, useTheme } from "@/lib/theme-store";

function Swatch({ colors }: { colors: readonly string[] }) {
  return (
    <span className="flex shrink-0 overflow-hidden rounded-full border-[1.5px] border-ink" aria-hidden>
      {colors.map((c) => (
        <span key={c} className="size-3.5" style={{ background: c }} />
      ))}
    </span>
  );
}

/** Header control for switching between the color themes. */
export function ThemeMenu({compact = false}: {compact?: boolean}) {
  const theme = useTheme();
  const current = THEMES.find((t) => t.id === theme) ?? THEMES[0];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`테마 바꾸기 (현재 ${current.label})`}
        className={compact ? "grid size-11 place-items-center rounded-lg border border-control bg-card" : "inline-flex min-h-10 items-center gap-2 rounded-lg border-2 border-ink bg-card px-2.5 text-sm font-bold text-foreground transition-transform hover:-translate-y-0.5 data-[state=open]:bg-primary-soft"}
      >
        <PaletteIcon className="size-4" aria-hidden />
        {!compact && <Swatch colors={current.swatch} />}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-64">
        <DropdownMenuLabel className="text-xs text-subtle">테마</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={theme} onValueChange={(v) => setTheme(v as ThemeId)}>
          {THEMES.map((t) => (
            <DropdownMenuRadioItem key={t.id} value={t.id} className="min-h-12 gap-2.5 py-2">
              <Swatch colors={t.swatch} />
              <span className="flex flex-col">
                <span className="text-sm font-bold">{t.label}</span>
                <span className="text-xs opacity-80">{t.description}</span>
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
