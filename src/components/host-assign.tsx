"use client";

import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Hint } from "@/components/game-layout";
import { revealHostDock } from "@/lib/host-dock";
import type { ActionResult } from "@/lib/roster";

/**
 * Footer row on each game: "assign this result to the host schedule".
 * On success the host dock at the top of the page opens and scrolls into view.
 */
export function HostAssignBar({ hint, label, onAssign }: { hint: string; label: string; onAssign: () => ActionResult }) {
  return (
    <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5">
      <Hint className="m-0">{hint}</Hint>
      <Button
        variant="soft"
        className="h-9 px-3"
        onClick={() => {
          const r = onAssign();
          if (!r.ok) {
            toast.error(r.msg);
            return;
          }
          toast.success(r.msg);
          revealHostDock();
        }}
      >
        🏢 {label}
      </Button>
    </div>
  );
}
