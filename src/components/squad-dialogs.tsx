"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, KeyRound, Lock, Mail, Trash2, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  DEFAULT_ROLE,
  MAX_NAME_LENGTH,
  MAX_PLAYERS,
  MAX_ROLE_LENGTH,
  MAX_SQUAD_DESC_LENGTH,
  MAX_SQUAD_NAME_LENGTH,
  MIN_PLAYERS,
  type Squad,
} from "@/lib/constants";
import type { ActionResult, MemberWithSquad } from "@/lib/roster";
import { DFLUID_DOMAIN, extractDfluidId } from "@/lib/supabase";
import { cn } from "@/lib/utils";

function isOutsideDialog(event: MouseEvent | PointerEvent, dialog: HTMLDialogElement) {
  const rect = dialog.getBoundingClientRect();
  return (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  );
}

/**
 * Shared native modal `<dialog>` frame matching `ConfirmDialog` tokens,
 * `closedby="any"` light dismiss + Safari fallback, and `44x44` close button.
 */
export function ModalFrame({
  open,
  title,
  description,
  onClose,
  wide = false,
  children,
}: {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  wide?: boolean;
  children: React.ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !open) return;

    const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.returnValue = "";
    if (!dialog.open) dialog.showModal();

    const handleClose = () => {
      dialog.returnValue = "";
      onCloseRef.current();
      if (prevFocus?.isConnected) prevFocus.focus({ preventScroll: true });
    };
    dialog.addEventListener("close", handleClose);

    const supportsClosedBy = "closedBy" in HTMLDialogElement.prototype;
    let pressedOutside = false;
    const handlePointerDown = (e: PointerEvent) => {
      pressedOutside = e.target === dialog && isOutsideDialog(e, dialog);
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutside && e.target === dialog && isOutsideDialog(e, dialog)) {
        dialog.close("cancel");
      }
      pressedOutside = false;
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
        "confirm-modal fixed inset-0 m-auto max-h-[90dvh] overflow-y-auto",
        wide ? "w-[min(520px,calc(100vw-24px))]" : "w-[min(420px,calc(100vw-24px))]",
        "rounded-2xl border border-control bg-popover p-0 text-popover-foreground",
        "shadow-[0_24px_64px_-12px_var(--shade)]",
      )}
    >
      <div className="relative px-6 pt-9 pb-6">
        <button
          type="button"
          onClick={() => dialogRef.current?.close("cancel")}
          aria-label="닫기"
          className="absolute top-1.5 right-1.5 grid size-11 place-items-center rounded-full text-subtle hover:bg-muted hover:text-foreground"
        >
          <XIcon className="size-5" strokeWidth={2.2} aria-hidden />
        </button>

        <div className="space-y-1.5 text-center">
          <h2 id={titleId} className="text-lg leading-snug font-black break-words">
            {title}
          </h2>
          {description && (
            <p id={descId} className="text-xs leading-relaxed text-subtle">
              {description}
            </p>
          )}
        </div>

        <div className="mt-5">{children}</div>
      </div>
    </dialog>
  );
}

/* ---------------- Squad Create / Edit Dialog ---------------- */

export function SquadFormDialog({
  open,
  mode,
  canEditName = true,
  initial,
  onSubmit,
  onClose,
}: {
  open: boolean;
  mode: "create" | "edit";
  canEditName?: boolean;
  initial?: Squad | null;
  onSubmit: (data: { name: string; description: string }) => Promise<ActionResult> | ActionResult;
  onClose: () => void;
}) {
  return (
    <ModalFrame
      open={open}
      title={mode === "create" ? "새 스쿼드 만들기" : "스쿼드 정보 수정"}
      description={
        mode === "create"
          ? "스쿼드 이름을 입력하고 멤버를 자유롭게 추가해 보세요."
          : canEditName
            ? "스쿼드 이름과 한 줄 소개를 변경합니다."
            : "담당 스쿼드의 한 줄 소개를 변경합니다. (스쿼드 이름 변경은 마스터 전용)"
      }
      onClose={onClose}
    >
      {open && (
        <SquadFormBody
          mode={mode}
          canEditName={canEditName}
          initialName={initial?.name ?? ""}
          initialDesc={initial?.description ?? ""}
          onSubmit={onSubmit}
          onClose={onClose}
        />
      )}
    </ModalFrame>
  );
}

function SquadFormBody({
  mode,
  canEditName,
  initialName,
  initialDesc,
  onSubmit,
  onClose,
}: {
  mode: "create" | "edit";
  canEditName: boolean;
  initialName: string;
  initialDesc: string;
  onSubmit: (data: { name: string; description: string }) => Promise<ActionResult> | ActionResult;
  onClose: () => void;
}) {
  const nameId = useId();
  const descId = useId();
  const errId = useId();
  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(initialDesc);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const res = await onSubmit({ name, description });
    setBusy(false);
    if (!res.ok) {
      setError(res.msg);
      inputRef.current?.focus();
      return;
    }
    onClose();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor={nameId} className="block text-xs font-extrabold text-foreground">
          스쿼드 이름 <span aria-hidden className="text-danger">*</span>
        </label>
        <Input
          ref={inputRef}
          id={nameId}
          name="squadName"
          autoFocus={canEditName}
          required
          disabled={busy || !canEditName}
          maxLength={MAX_SQUAD_NAME_LENGTH}
          value={name}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errId : undefined}
          placeholder="예: 디자인 스쿼드"
          autoComplete="off"
          onChange={(e) => {
            setName(e.target.value);
            if (error) setError("");
          }}
          className="h-11 bg-field text-base md:text-sm"
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor={descId} className="block text-xs font-extrabold text-foreground">
          한 줄 소개 (선택)
        </label>
        <Input
          id={descId}
          name="squadDesc"
          autoFocus={!canEditName}
          disabled={busy}
          maxLength={MAX_SQUAD_DESC_LENGTH}
          value={description}
          placeholder="예: 우리 팀을 소개해보세요."
          autoComplete="off"
          onChange={(e) => setDescription(e.target.value)}
          className="h-11 bg-field text-base md:text-sm"
        />
      </div>

      {error && (
        <p id={errId} role="alert" className="rounded-lg border border-danger-line bg-danger-soft px-3 py-2 text-xs font-bold text-danger">
          {error}
        </p>
      )}

      <div className="grid grid-cols-2 gap-2.5 pt-2">
        <Button type="button" variant="secondary" className="min-h-11 w-full font-bold" disabled={busy} onClick={onClose}>
          취소
        </Button>
        <Button type="submit" variant="default" className="min-h-11 w-full font-bold" disabled={busy}>
          {busy ? "저장 중…" : mode === "create" ? "만들기" : "저장"}
        </Button>
      </div>
    </form>
  );
}

/* ---------------- Member Create / Edit Dialog ---------------- */

export function MemberFormDialog({
  open,
  mode,
  squads,
  defaultSquadId,
  canMoveSquad = false,
  initial,
  onSubmit,
  onClose,
}: {
  open: boolean;
  mode: "create" | "edit";
  squads: Squad[];
  defaultSquadId: string;
  /** True only for Master: Squad Leaders cannot move members across squads. */
  canMoveSquad?: boolean;
  initial?: MemberWithSquad | null;
  onSubmit: (data: {
    squadId: string;
    name: string;
    email: string;
    role: string;
    isLead: boolean;
  }) => Promise<ActionResult> | ActionResult;
  onClose: () => void;
}) {
  return (
    <ModalFrame
      open={open}
      title={mode === "create" ? "멤버 추가" : "멤버 정보 수정"}
      description={
        mode === "edit"
          ? "사내 이메일 아이디를 연결하면 해당 멤버가 로그인할 때 스쿼드와 공식 랭킹이 자동 연동됩니다."
          : "이름은 전체 스쿼드에서 중복되지 않게 입력해 주세요."
      }
      onClose={onClose}
    >
      {open && (
        <MemberFormBody
          mode={mode}
          squads={squads}
          canMoveSquad={canMoveSquad}
          initialSquadId={initial?.squadId ?? defaultSquadId}
          initialName={initial?.name ?? ""}
          initialEmailId={initial?.email ? extractDfluidId(initial.email) : ""}
          initialRole={initial ? (initial.role ?? "") : DEFAULT_ROLE}
          initialLead={Boolean(initial?.isLead)}
          onSubmit={onSubmit}
          onClose={onClose}
        />
      )}
    </ModalFrame>
  );
}

function MemberFormBody({
  mode,
  squads,
  canMoveSquad,
  initialSquadId,
  initialName,
  initialEmailId,
  initialRole,
  initialLead,
  onSubmit,
  onClose,
}: {
  mode: "create" | "edit";
  squads: Squad[];
  canMoveSquad: boolean;
  initialSquadId: string;
  initialName: string;
  initialEmailId: string;
  initialRole: string;
  initialLead: boolean;
  onSubmit: (data: {
    squadId: string;
    name: string;
    email: string;
    role: string;
    isLead: boolean;
  }) => Promise<ActionResult> | ActionResult;
  onClose: () => void;
}) {
  const squadFieldId = useId();
  const nameId = useId();
  const emailId = useId();
  const roleId = useId();
  const leadId = useId();
  const errId = useId();
  const [squadId, setSquadId] = useState(initialSquadId);
  const [name, setName] = useState(initialName);
  const [mailId, setMailId] = useState(initialEmailId);
  const [role, setRole] = useState(initialRole);
  const [isLead, setIsLead] = useState(initialLead);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const nameRef = useRef<HTMLInputElement>(null);

  const lockedSquad = squads.find((s) => s.id === squadId);
  const allowSelectSquad = mode === "create" ? squads.length > 1 : canMoveSquad && squads.length > 1;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const trimmedMail = extractDfluidId(mailId);
    const email = trimmedMail ? `${trimmedMail}@${DFLUID_DOMAIN}` : "";
    const res = await onSubmit({ squadId, name, email, role, isLead });
    setBusy(false);
    if (!res.ok) {
      setError(res.msg);
      nameRef.current?.focus();
      return;
    }
    onClose();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {!allowSelectSquad ? (
        <div className="space-y-1.5">
          <span className="block text-xs font-extrabold text-foreground">소속 스쿼드</span>
          <div className="flex min-h-10 items-center justify-between gap-2 rounded-lg border border-control bg-well px-3 py-2 text-xs font-bold text-foreground">
            <span>{lockedSquad?.name ?? "담당 스쿼드"}</span>
            {mode === "edit" && !canMoveSquad && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-subtle">
                <Lock className="size-3" aria-hidden />
                스쿼드 이동은 마스터 전용
              </span>
            )}
          </div>
        </div>
      ) : squads.length <= 5 ? (
        <fieldset className="space-y-1.5" disabled={busy}>
          <legend className="text-xs font-extrabold text-foreground">소속 스쿼드</legend>
          <div className="flex flex-wrap gap-1.5">
            {squads.map((s) => {
              const checked = squadId === s.id;
              const radioId = `${squadFieldId}-${s.id}`;
              return (
                <label
                  key={s.id}
                  htmlFor={radioId}
                  className={cn(
                    "inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border-[1.5px] px-3 text-xs font-extrabold transition-colors has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring",
                    checked
                      ? "border-ink bg-primary text-primary-foreground shadow-[0_2px_0_var(--color-ink-shadow)]"
                      : "border-control bg-field text-foreground hover:bg-muted",
                  )}
                >
                  <input
                    id={radioId}
                    type="radio"
                    name="squadId"
                    value={s.id}
                    checked={checked}
                    onChange={() => {
                      setSquadId(s.id);
                      if (error) setError("");
                    }}
                    className="sr-only"
                  />
                  {checked && <Check className="size-3.5 shrink-0" strokeWidth={2.8} aria-hidden />}
                  <span>{s.name}</span>
                  <span className={cn("tabular-nums", checked ? "opacity-90" : "text-subtle")}>
                    {s.members.length}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      ) : (
        <div className="space-y-1.5">
          <label htmlFor={squadFieldId} className="block text-xs font-extrabold text-foreground">
            소속 스쿼드
          </label>
          <div className="relative">
            <select
              id={squadFieldId}
              name="squadId"
              disabled={busy}
              value={squadId}
              onChange={(e) => {
                setSquadId(e.target.value);
                if (error) setError("");
              }}
              style={{ appearance: "none", WebkitAppearance: "none" }}
              className="h-11 w-full rounded-lg border border-control bg-field py-2.5 pr-10 pl-3 text-base leading-normal font-bold text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
            >
              {squads.map((s) => (
                <option key={s.id} value={s.id} className="bg-popover text-popover-foreground">
                  {s.name} ({s.members.length}명)
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-subtle"
              aria-hidden
            />
          </div>
        </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor={nameId} className="block text-xs font-extrabold text-foreground">
          이름 <span aria-hidden className="text-danger">*</span>
        </label>
        <Input
          ref={nameRef}
          id={nameId}
          name="memberName"
          autoFocus
          required
          disabled={busy}
          maxLength={MAX_NAME_LENGTH}
          value={name}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errId : undefined}
          placeholder="예: 홍길동"
          autoComplete="off"
          onChange={(e) => {
            setName(e.target.value);
            if (error) setError("");
          }}
          className="h-11 bg-field text-base md:text-sm"
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor={emailId} className="block text-xs font-extrabold text-foreground">
          사내 메일 연결 (선택 · 공식 랭킹 스쿼드 연동용)
        </label>
        <div className="flex items-center gap-1.5">
          <div className="relative min-w-0 flex-1">
            <Mail className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" aria-hidden />
            <Input
              id={emailId}
              name="memberEmailId"
              disabled={busy}
              value={mailId}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="메일 아이디 (예: hong)"
              onChange={(e) => {
                setMailId(e.target.value);
                if (error) setError("");
              }}
              className="h-11 bg-field pl-9 text-base md:text-sm"
            />
          </div>
          <span className="inline-flex h-11 shrink-0 items-center rounded-lg border border-control bg-well px-2.5 text-xs font-extrabold text-foreground">
            @{DFLUID_DOMAIN}
          </span>
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor={roleId} className="block text-xs font-extrabold text-foreground">
          직무 / 역할 (선택)
        </label>
        <Input
          id={roleId}
          name="memberRole"
          disabled={busy}
          maxLength={MAX_ROLE_LENGTH}
          value={role}
          placeholder={`예: ${DEFAULT_ROLE}`}
          autoComplete="off"
          onChange={(e) => setRole(e.target.value)}
          className="h-11 bg-field text-base md:text-sm"
        />
      </div>

      <label
        htmlFor={leadId}
        className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-well px-3 text-sm font-bold text-foreground"
      >
        <Checkbox id={leadId} disabled={busy} checked={isLead} onCheckedChange={(v) => setIsLead(v === true)} />
        <span>조직장 배지 표시</span>
      </label>

      {error && (
        <p id={errId} role="alert" className="rounded-lg border border-danger-line bg-danger-soft px-3 py-2 text-xs font-bold text-danger">
          {error}
        </p>
      )}

      <div className="grid grid-cols-2 gap-2.5 pt-2">
        <Button type="button" variant="secondary" className="min-h-11 w-full font-bold" disabled={busy} onClick={onClose}>
          취소
        </Button>
        <Button type="submit" variant="default" className="min-h-11 w-full font-bold" disabled={busy}>
          {busy ? "저장 중…" : mode === "create" ? "추가" : "저장"}
        </Button>
      </div>
    </form>
  );
}

/* ---------------- Master-Only Squad Leaders Permission Dialog ---------------- */

export function SquadLeadersDialog({
  open,
  squad,
  onGrant,
  onRevoke,
  onClose,
}: {
  open: boolean;
  squad: Squad | null;
  onGrant: (squadId: string, idOrEmail: string) => Promise<ActionResult>;
  onRevoke: (squadId: string, email: string) => Promise<ActionResult>;
  onClose: () => void;
}) {
  return (
    <ModalFrame
      open={open}
      title={squad ? `'${squad.name}' 리더 권한 관리` : "리더 권한 관리"}
      description="지정된 리더는 이 스쿼드의 멤버 추가·수정·삭제만 할 수 있어요. 가입 전인 이메일도 미리 지정할 수 있습니다."
      onClose={onClose}
    >
      {open && squad && (
        <SquadLeadersBody
          squad={squad}
          onGrant={onGrant}
          onRevoke={onRevoke}
          onClose={onClose}
        />
      )}
    </ModalFrame>
  );
}

function SquadLeadersBody({
  squad,
  onGrant,
  onRevoke,
  onClose,
}: {
  squad: Squad;
  onGrant: (squadId: string, idOrEmail: string) => Promise<ActionResult>;
  onRevoke: (squadId: string, email: string) => Promise<ActionResult>;
  onClose: () => void;
}) {
  const inputId = useId();
  const errId = useId();
  const [mailId, setMailId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const leaders = squad.leaderEmails ?? [];
  const memberCandidates = squad.members.filter(
    (m): m is typeof m & { email: string } => Boolean(m.email) && !leaders.includes(m.email!),
  );

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mailId.trim() || busy) return;
    setBusy(true);
    setError("");
    const res = await onGrant(squad.id, extractDfluidId(mailId));
    setBusy(false);
    if (!res.ok) {
      setError(res.msg);
      return;
    }
    setMailId("");
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="mb-2 text-xs font-extrabold text-foreground">
          현재 지정된 리더 ({leaders.length}명)
        </h2>
        {leaders.length === 0 ? (
          <p className="rounded-lg bg-well px-3 py-3.5 text-center text-xs text-subtle">
            아직 지정된 스쿼드 리더가 없어요.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {leaders.map((email) => {
              const linkedMember = squad.members.find((m) => m.email === email);
              return (
                <li
                  key={email}
                  className="flex min-h-11 items-center justify-between gap-2 rounded-lg border border-primary-line bg-field px-3 py-1.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-foreground">
                      <KeyRound className="size-3.5 shrink-0 text-primary" aria-hidden />
                      <span className="truncate">{email}</span>
                    </div>
                    {linkedMember && (
                      <p className="text-[11px] text-subtle">{linkedMember.name}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`${email} 리더 권한 해제`}
                    title="리더 권한 해제"
                    onClick={async () => {
                      setBusy(true);
                      setError("");
                      const res = await onRevoke(squad.id, email);
                      setBusy(false);
                      if (!res.ok) setError(res.msg);
                    }}
                    className="grid size-10 shrink-0 place-items-center rounded-lg border border-control bg-card text-subtle hover:border-danger-line hover:bg-danger-soft hover:text-danger disabled:opacity-45"
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {memberCandidates.length > 0 && (
        <div className="space-y-1.5">
          <span className="block text-xs font-extrabold text-subtle">소속 멤버 빠른 지정</span>
          <div className="flex flex-wrap gap-1.5">
            {memberCandidates.map((m) => (
              <Button
                key={m.id}
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError("");
                  const res = await onGrant(squad.id, m.email);
                  setBusy(false);
                  if (!res.ok) setError(res.msg);
                }}
                className="min-h-9 bg-field text-xs font-bold"
              >
                + {m.name} ({extractDfluidId(m.email)})
              </Button>
            ))}
          </div>
        </div>
      )}

      <form onSubmit={handleAdd} className="space-y-2 border-t border-border pt-3">
        <label htmlFor={inputId} className="block text-xs font-extrabold text-foreground">
          사내 메일로 리더 권한 부여
        </label>
        <div className="flex items-center gap-1.5">
          <Input
            id={inputId}
            value={mailId}
            disabled={busy}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errId : undefined}
            placeholder="아이디 입력"
            onChange={(e) => {
              setMailId(e.target.value);
              if (error) setError("");
            }}
            className="h-11 min-w-0 flex-1 bg-field text-base md:text-sm"
          />
          <span className="inline-flex h-11 shrink-0 items-center rounded-lg border border-control bg-well px-2.5 text-xs font-extrabold">
            @{DFLUID_DOMAIN}
          </span>
          <Button type="submit" variant="default" className="min-h-11 shrink-0 px-3.5 font-bold" disabled={busy || !mailId.trim()}>
            부여
          </Button>
        </div>
      </form>

      {error && (
        <p id={errId} role="alert" className="rounded-lg border border-danger-line bg-danger-soft px-3 py-2 text-xs font-bold text-danger">
          {error}
        </p>
      )}

      <Button type="button" variant="secondary" className="min-h-11 w-full font-bold" onClick={onClose}>
        닫기
      </Button>
    </div>
  );
}

/* ---------------- Cross-Squad Mixed Lineup Dialog ---------------- */

export function MixedLineupDialog({
  open,
  squads,
  initialSelected,
  onSubmit,
  onClose,
}: {
  open: boolean;
  squads: Squad[];
  initialSelected: string[];
  onSubmit: (names: string[]) => ActionResult;
  onClose: () => void;
}) {
  return (
    <ModalFrame
      open={open}
      wide
      title="스쿼드 섞어 뽑기"
      description={`여러 스쿼드에서 ${MIN_PLAYERS}~${MAX_PLAYERS}명을 골라 이 브라우저의 게임 참가자로 바로 적용해요.`}
      onClose={onClose}
    >
      {open && (
        <MixedLineupBody
          squads={squads}
          initialSelected={initialSelected}
          onSubmit={onSubmit}
          onClose={onClose}
        />
      )}
    </ModalFrame>
  );
}

function MixedLineupBody({
  squads,
  initialSelected,
  onSubmit,
  onClose,
}: {
  squads: Squad[];
  initialSelected: string[];
  onSubmit: (names: string[]) => ActionResult;
  onClose: () => void;
}) {
  const [selected, setSelected] = useState<string[]>(() => initialSelected.slice(0, MAX_PLAYERS));
  const [error, setError] = useState("");
  const errId = useId();

  const toggle = (name: string) => {
    setError("");
    setSelected((prev) => {
      if (prev.includes(name)) return prev.filter((n) => n !== name);
      if (prev.length >= MAX_PLAYERS) {
        setError(`게임 참가자는 최대 ${MAX_PLAYERS}명까지 고를 수 있어요.`);
        return prev;
      }
      return [...prev, name];
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onSubmit(selected);
    if (!res.ok) {
      setError(res.msg);
      return;
    }
    onClose();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex items-center justify-between rounded-lg bg-well px-3 py-2 text-xs font-bold">
        <span className="tabular-nums text-foreground">
          선택됨 {selected.length} / {MAX_PLAYERS}명
        </span>
        <button
          type="button"
          onClick={() => {
            setSelected([]);
            setError("");
          }}
          className="min-h-10 rounded-md px-2.5 text-subtle hover:bg-muted hover:text-foreground"
        >
          전체 해제
        </button>
      </div>

      <div className="max-h-[46dvh] space-y-3 overflow-y-auto pr-1">
        {squads.map((squad) => (
          <fieldset key={squad.id} className="rounded-lg border border-border bg-field p-3">
            <legend className="px-1.5 text-xs font-black text-foreground">
              {squad.name} ({squad.members.length}명)
            </legend>
            {squad.members.length === 0 ? (
              <p className="text-xs text-subtle">등록된 멤버가 없어요.</p>
            ) : (
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {squad.members.map((m) => {
                  const checked = selected.includes(m.name);
                  const id = `mix-${m.id}`;
                  return (
                    <label
                      key={m.id}
                      htmlFor={id}
                      className={cn(
                        "flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border px-2.5 text-xs font-bold transition-colors",
                        checked
                          ? "border-primary bg-muted text-foreground"
                          : "border-control bg-card text-foreground hover:bg-well",
                      )}
                    >
                      <Checkbox id={id} checked={checked} onCheckedChange={() => toggle(m.name)} />
                      <span className="min-w-0 truncate">{m.name}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </fieldset>
        ))}
      </div>

      {error && (
        <p id={errId} role="alert" className="rounded-lg border border-danger-line bg-danger-soft px-3 py-2 text-xs font-bold text-danger">
          {error}
        </p>
      )}

      <div className="grid grid-cols-2 gap-2.5 pt-1">
        <Button type="button" variant="secondary" className="min-h-11 w-full font-bold" onClick={onClose}>
          취소
        </Button>
        <Button type="submit" variant="default" className="min-h-11 w-full font-bold">
          조합 적용 ({selected.length}명)
        </Button>
      </div>
    </form>
  );
}
