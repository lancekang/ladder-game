"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AlertTriangleIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface ConfirmOptions {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "default";
}

type PendingRequest = ConfirmOptions & {
  resolve: (accepted: boolean) => void;
};

let openHandler: ((req: PendingRequest) => void) | null = null;
let fallbackResolver: ((accepted: boolean) => void) | null = null;

/**
 * Opens the app-wide modal confirmation dialog and resolves with `true` when
 * the user confirms or `false` when cancelled / dismissed (Esc or backdrop click).
 */
export function askConfirm(options: ConfirmOptions): Promise<boolean> {
  if (fallbackResolver) {
    fallbackResolver(false);
    fallbackResolver = null;
  }
  if (!openHandler) {
    return Promise.resolve(false);
  }
  return new Promise<boolean>((resolve) => {
    fallbackResolver = resolve;
    openHandler?.({
      ...options,
      resolve: (accepted) => {
        if (fallbackResolver === resolve) fallbackResolver = null;
        resolve(accepted);
      },
    });
  });
}

function isOutsideDialog(event: PointerEvent, dialog: HTMLDialogElement) {
  const rect = dialog.getBoundingClientRect();
  return (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  );
}

/**
 * Native modal `<dialog>` confirmation UI aligned with the design system tokens.
 * Uses `closedby="any"` with a pointerdown/pointerup fallback for browsers
 * without `closedBy` support, and relies on native focus containment and Esc.
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "확인",
  cancelLabel = "취소",
  tone = "danger",
  onResolve,
}: ConfirmOptions & {
  open: boolean;
  onResolve: (accepted: boolean) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const resolvedRef = useRef(false);
  const onResolveRef = useRef(onResolve);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    onResolveRef.current = onResolve;
  });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !open) return;

    resolvedRef.current = false;
    dialog.returnValue = "";
    if (!dialog.open) dialog.showModal();

    const finish = (accepted: boolean) => {
      if (resolvedRef.current) return;
      resolvedRef.current = true;
      dialog.returnValue = "";
      onResolveRef.current(accepted);
    };

    const handleClose = () => {
      const accepted = dialog.returnValue === "confirm";
      dialog.returnValue = "";
      finish(accepted);
    };

    dialog.addEventListener("close", handleClose);

    // Fallback light-dismiss only where <dialog closedby> is unsupported (e.g. Safari).
    const supportsClosedBy = "closedBy" in HTMLDialogElement.prototype;
    let pressedOutside = false;
    const handlePointerDown = (e: PointerEvent) => {
      pressedOutside = isOutsideDialog(e, dialog);
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutsideDialog(e, dialog)) dialog.close("cancel");
    };
    if (!supportsClosedBy) {
      dialog.addEventListener("pointerdown", handlePointerDown);
      dialog.addEventListener("pointerup", handlePointerUp);
    }

    return () => {
      dialog.removeEventListener("close", handleClose);
      if (!supportsClosedBy) {
        dialog.removeEventListener("pointerdown", handlePointerDown);
        dialog.removeEventListener("pointerup", handlePointerUp);
      }
      if (dialog.open) dialog.close("cancel");
    };
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      className={cn(
        "confirm-modal fixed inset-0 m-auto w-[min(400px,calc(100vw-24px))] max-h-[90dvh] overflow-y-auto",
        "rounded-2xl border border-control bg-popover p-0 text-popover-foreground",
        "shadow-[0_24px_64px_-12px_var(--shade)]",
      )}
    >
      <form method="dialog" className="relative p-5 pt-6">
        <button
          type="submit"
          value="cancel"
          aria-label="닫기"
          className="absolute top-1.5 right-1.5 grid size-11 place-items-center rounded-full text-subtle hover:bg-muted hover:text-foreground"
        >
          <XIcon className="size-5" strokeWidth={2.2} aria-hidden />
        </button>

        <div className="flex flex-col items-center gap-3 text-center">
          <span
            aria-hidden
            className={cn(
              "grid size-11 place-items-center rounded-xl border",
              tone === "danger"
                ? "border-danger-line bg-danger-soft text-danger"
                : "border-primary-line bg-primary-soft text-primary",
            )}
          >
            <AlertTriangleIcon className="size-5" />
          </span>
          <div className="min-w-0 space-y-1.5">
            <h1 id={titleId} className="text-base leading-snug font-black break-words">
              {title}
            </h1>
            {description && (
              <p id={descId} className="text-sm leading-relaxed text-subtle">
                {description}
              </p>
            )}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <Button
            type="submit"
            value="cancel"
            variant="secondary"
            autoFocus={tone === "danger"}
            className="min-h-11 w-full px-4 font-bold"
          >
            {cancelLabel}
          </Button>
          <Button
            type="submit"
            value="confirm"
            variant="default"
            autoFocus={tone !== "danger"}
            className={cn(
              "min-h-11 w-full px-4 font-bold",
              tone === "danger" &&
                "bg-destructive text-white hover:bg-destructive/90 dark:text-background",
            )}
          >
            {confirmLabel}
          </Button>
        </div>
      </form>
    </dialog>
  );
}

/** Mounted once in RootLayout to serve all `askConfirm()` requests. */
export function ConfirmHost() {
  const [request, setRequest] = useState<PendingRequest | null>(null);

  useEffect(() => {
    openHandler = (next) => {
      setRequest((prev) => {
        prev?.resolve(false);
        return next;
      });
    };
    return () => {
      openHandler = null;
      if (fallbackResolver) {
        fallbackResolver(false);
        fallbackResolver = null;
      }
    };
  }, []);

  const handleResolve = (accepted: boolean) => {
    const active = request;
    setRequest(null);
    active?.resolve(accepted);
  };

  return (
    <ConfirmDialog
      open={Boolean(request)}
      title={request?.title ?? ""}
      description={request?.description}
      confirmLabel={request?.confirmLabel}
      cancelLabel={request?.cancelLabel}
      tone={request?.tone}
      onResolve={handleResolve}
    />
  );
}
