"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Hint } from "@/components/game-layout";
import type { ActionResult } from "@/lib/roster";

/**
 * Footer row on each game: "assign this result to the host schedule".
 * The schedule lives on /host, so the result is reported with a toast that
 * links there instead of scrolling to an on-page card.
 */
export function HostAssignBar({ hint, label, onAssign }: { hint: string; label: string; onAssign: () => ActionResult }) {
  const router = useRouter();
  return (
    <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5">
      <Hint className="m-0">{hint}</Hint>
      <Button
        variant="pop"
        className="h-9 px-3"
        onClick={() => {
          const r = onAssign();
          if (r.ok) toast.success(r.msg, { action: { label: "당번표 보기", onClick: () => router.push("/host") } });
          else toast.error(r.msg);
        }}
      >
        🏢 {label}
      </Button>
    </div>
  );
}
