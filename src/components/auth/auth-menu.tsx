"use client";

import { useId, useRef, useState } from "react";
import Link from "next/link";
import { KeyRound, LogIn, LogOut, Mail, ShieldCheck, Swords, Trophy, UserCheck, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { ModalFrame } from "@/components/squad-dialogs";
import {
  closeAuthDialog,
  openAuthDialog,
  requestEmailOtp,
  signOutUser,
  updateMyProfileName,
  useAuth,
  useAuthDialog,
  verifyEmailOtp,
} from "@/lib/auth";
import { MAX_NAME_LENGTH } from "@/lib/constants";
import { DFLUID_DOMAIN, extractDfluidId } from "@/lib/supabase";
import { cn } from "@/lib/utils";

/**
 * Header account button + dropdown (profile, role badge, display name edit if unlinked, sign out).
 */
export function AuthMenu({ compact = false }: { compact?: boolean }) {
  const { status, profile, supabaseEnabled, isAuthenticated, isMaster, isLeader } = useAuth();
  const [renameOpen, setRenameOpen] = useState(false);

  if (!supabaseEnabled) return null;

  if (status === "loading") {
    return (
      <span
        aria-hidden
        className={cn(
          "inline-block animate-pulse rounded-lg border border-control bg-card",
          compact ? "size-11" : "h-11 w-20",
        )}
      />
    );
  }

  if (!isAuthenticated || !profile) {
    return (
      <button
        type="button"
        onClick={() => openAuthDialog()}
        aria-label={compact ? "사내 메일 로그인" : undefined}
        title={`@${DFLUID_DOMAIN} 사내 메일 로그인`}
        className={cn(
          "inline-flex items-center justify-center gap-1.5 rounded-lg border-2 border-ink bg-card font-bold text-foreground transition-transform hover:-translate-y-0.5",
          compact
            ? "size-11 shrink-0"
            : "min-h-11 px-3 py-1.5 text-xs sm:text-sm shadow-[0_3px_0_var(--color-ink-shadow)]",
        )}
      >
        <LogIn className="size-4 shrink-0 text-primary" aria-hidden />
        {!compact && <span>로그인</span>}
      </button>
    );
  }

  const roleBadge = isMaster ? "마스터" : isLeader ? "리더" : null;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`${profile.displayName} 계정 메뉴`}
          className={cn(
            "inline-flex items-center justify-center gap-1.5 rounded-lg border-2 border-ink bg-card font-bold text-foreground transition-transform hover:-translate-y-0.5 data-[state=open]:bg-primary-soft",
            compact ? "size-11 shrink-0" : "min-h-11 px-2.5 py-1.5 text-xs sm:px-3 sm:text-sm",
          )}
        >
          <UserCheck className="size-4 shrink-0 text-primary" aria-hidden />
          {!compact && (
            <>
              <span className="max-w-24 truncate font-extrabold">{profile.displayName}</span>
              {roleBadge && (
                <span className="rounded-sm border border-primary-line bg-secondary px-1.5 py-0.5 text-[10px] leading-none font-black text-secondary-foreground">
                  {roleBadge}
                </span>
              )}
            </>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-60">
          <div className="px-2.5 py-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <strong className="text-sm font-black text-foreground">{profile.displayName}</strong>
              {isMaster && (
                <span className="rounded-sm border border-warn-line bg-warn-soft px-1.5 py-0.5 text-[10px] font-black text-warn-ink">
                  마스터
                </span>
              )}
              {!isMaster && isLeader && (
                <span className="rounded-sm border border-primary-line bg-secondary px-1.5 py-0.5 text-[10px] font-black text-secondary-foreground">
                  스쿼드 리더
                </span>
              )}
            </div>
            <p className="mt-0.5 truncate text-xs text-subtle">{profile.email}</p>
            <p className="mt-1 text-[11px] font-bold text-primary-ink">
              {profile.squadName ? `소속: ${profile.squadName}` : "아직 스쿼드 멤버에 이메일이 연결되지 않았어요"}
            </p>
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild className="min-h-10 text-sm font-bold">
            <Link href="/cards/" prefetch={false}>
              <Swords className="size-4 text-primary" aria-hidden />
              올스타 덱 아레나
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild className="min-h-10 text-sm font-bold">
            <Link href="/rankings/" prefetch={false}>
              <Trophy className="size-4 text-primary" aria-hidden />
              공식 랭킹 · 내 전적
            </Link>
          </DropdownMenuItem>
          {isLeader && (
            <DropdownMenuItem asChild className="min-h-10 text-sm font-bold">
              <Link href="/squads/" prefetch={false}>
                <Users className="size-4 text-primary" aria-hidden />
                {isMaster ? "스쿼드 · 리더 권한 관리" : "담당 스쿼드 멤버 관리"}
              </Link>
            </DropdownMenuItem>
          )}
          {!profile.memberId && (
            <DropdownMenuItem
              className="min-h-10 text-sm font-bold"
              onSelect={() => setRenameOpen(true)}
            >
              <ShieldCheck className="size-4 text-primary" aria-hidden />
              표시 이름 설정
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="min-h-10 text-sm font-bold text-danger focus:text-danger"
            onSelect={async () => {
              await signOutUser();
              toast.info("로그아웃했어요.");
            }}
          >
            <LogOut className="size-4" aria-hidden />
            로그아웃
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <DisplayNameDialog
        open={renameOpen}
        initialName={profile.displayName}
        onClose={() => setRenameOpen(false)}
      />
    </>
  );
}

function DisplayNameDialog({
  open,
  initialName,
  onClose,
}: {
  open: boolean;
  initialName: string;
  onClose: () => void;
}) {
  return (
    <ModalFrame
      open={open}
      title="표시 이름 설정"
      description="공식 랭킹에 표시될 이름이에요. 추후 리더가 스쿼드 멤버에 이메일을 연결하면 스쿼드 실명으로 자동 연동됩니다."
      onClose={onClose}
    >
      {open && <DisplayNameBody initialName={initialName} onClose={onClose} />}
    </ModalFrame>
  );
}

function DisplayNameBody({
  initialName,
  onClose,
}: {
  initialName: string;
  onClose: () => void;
}) {
  const inputId = useId();
  const errId = useId();
  const [name, setName] = useState(initialName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const res = await updateMyProfileName(name);
    setBusy(false);
    if (!res.ok) {
      setError(res.msg);
      return;
    }
    toast.success(res.msg);
    onClose();
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor={inputId} className="block text-xs font-extrabold text-foreground">
          이름 <span aria-hidden className="text-danger">*</span>
        </label>
        <Input
          id={inputId}
          autoFocus
          required
          maxLength={MAX_NAME_LENGTH}
          value={name}
          disabled={busy}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errId : undefined}
          placeholder="예: 홍길동"
          onChange={(e) => {
            setName(e.target.value);
            if (error) setError("");
          }}
          className="h-11 bg-field text-base md:text-sm"
        />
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
        <Button type="submit" variant="default" className="min-h-11 w-full font-bold" disabled={busy || !name.trim()}>
          {busy ? "저장 중…" : "저장"}
        </Button>
      </div>
    </form>
  );
}

/**
 * Global @dfluid.kr 6-digit Mailplug OTP sign-in dialog mounted once in RootLayout.
 */
export function AuthDialogHost() {
  const { open, reason } = useAuthDialog();
  return (
    <ModalFrame
      open={open}
      title="사내 메일 로그인"
      description={reason ?? `@${DFLUID_DOMAIN} 메일플러그 계정으로 6자리 인증코드를 받아 로그인합니다.`}
      onClose={closeAuthDialog}
    >
      {open && <OtpLoginBody onSuccess={closeAuthDialog} />}
    </ModalFrame>
  );
}

function OtpLoginBody({ onSuccess }: { onSuccess: () => void }) {
  const idInputId = useId();
  const idHintId = useId();
  const otpInputId = useId();
  const otpHintId = useId();
  const errId = useId();

  const [step, setStep] = useState<"email" | "otp">("email");
  const [accountId, setAccountId] = useState("");
  const [sentEmail, setSentEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const otpRef = useRef<HTMLInputElement>(null);

  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const cleanId = extractDfluidId(accountId);
    const res = await requestEmailOtp(cleanId);
    setBusy(false);
    if (!res.ok) {
      setError(res.msg);
      return;
    }
    setSentEmail(res.email);
    setCode("");
    setStep("otp");
    toast.success(res.msg);
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const res = await verifyEmailOtp(sentEmail, code);
    setBusy(false);
    if (!res.ok) {
      setError(res.msg);
      otpRef.current?.focus();
      return;
    }
    toast.success(res.msg);
    onSuccess();
  };

  if (step === "email") {
    return (
      <form onSubmit={handleRequestCode} method="POST" className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor={idInputId} className="block text-xs font-extrabold text-foreground">
            사내 메일 아이디
          </label>
          <p id={idHintId} className="text-xs leading-relaxed text-subtle">
            메일플러그 아이디 앞자리만 입력하면 6자리 로그인 코드를 보내드려요.
          </p>
          <div className="flex items-center gap-1.5">
            <div className="relative min-w-0 flex-1">
              <Mail className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" aria-hidden />
              <Input
                id={idInputId}
                name="emailId"
                type="text"
                autoFocus
                required
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                disabled={busy}
                value={accountId}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? `${idHintId} ${errId}` : idHintId}
                placeholder="아이디 입력"
                onChange={(e) => {
                  setAccountId(e.target.value);
                  if (error) setError("");
                }}
                className="h-11 bg-field pl-9 text-base font-bold md:text-sm"
              />
            </div>
            <span className="inline-flex h-11 shrink-0 items-center rounded-lg border border-control bg-well px-3 text-sm font-extrabold text-foreground">
              @{DFLUID_DOMAIN}
            </span>
          </div>
        </div>

        {error && (
          <p id={errId} role="alert" className="rounded-lg border border-danger-line bg-danger-soft px-3 py-2 text-xs font-bold text-danger">
            {error}
          </p>
        )}

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <Button type="button" variant="secondary" className="min-h-11 w-full font-bold" onClick={closeAuthDialog}>
            닫기
          </Button>
          <Button type="submit" variant="default" className="min-h-11 w-full font-bold" disabled={busy || !accountId.trim()}>
            {busy ? "발송 중…" : "인증코드 받기"}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={handleVerifyCode} method="POST" className="space-y-4">
      <div className="rounded-lg border border-primary-line bg-well px-3 py-2 text-xs">
        <span className="text-subtle">발송된 메일: </span>
        <strong className="font-extrabold text-foreground">{sentEmail}</strong>
      </div>

      <div className="space-y-1.5">
        <label htmlFor={otpInputId} className="block text-xs font-extrabold text-foreground">
          6자리 인증코드
        </label>
        {/* Hint placed above input so mobile keyboards and autofill popovers never cover it */}
        <p id={otpHintId} className="text-xs leading-relaxed text-subtle">
          메일플러그로 도착한 숫자 6자리 코드를 입력해 주세요. 한 번 로그인하면 이 브라우저에 계속 유지돼요.
        </p>
        <div className="relative">
          <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-subtle" aria-hidden />
          <input
            ref={otpRef}
            id={otpInputId}
            name="otp"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            maxLength={6}
            autoFocus
            required
            disabled={busy}
            value={code}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${otpHintId} ${errId}` : otpHintId}
            placeholder="000000"
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, "").slice(0, 6);
              setCode(digits);
              if (error) setError("");
            }}
            className="h-12 w-full rounded-lg border border-control bg-field pr-4 pl-10 text-center font-mono text-xl font-black tracking-[0.35em] text-foreground tabular-nums focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
          />
        </div>
      </div>

      {error && (
        <p id={errId} role="alert" className="rounded-lg border border-danger-line bg-danger-soft px-3 py-2 text-xs font-bold text-danger">
          {error}
        </p>
      )}

      <div className="flex items-center justify-between text-xs">
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setStep("email");
            setError("");
          }}
          className="min-h-10 rounded-md px-2 font-bold text-subtle underline underline-offset-4 hover:text-foreground"
        >
          ← 아이디 다시 입력
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            const res = await requestEmailOtp(sentEmail);
            setBusy(false);
            if (res.ok) toast.success("인증코드를 다시 보냈어요.");
            else setError(res.msg);
          }}
          className="min-h-10 rounded-md px-2 font-bold text-primary-ink underline underline-offset-4 hover:text-foreground"
        >
          코드 재전송
        </button>
      </div>

      <Button
        type="submit"
        variant="default"
        className="min-h-11 w-full font-bold"
        disabled={busy || code.length !== 6}
      >
        {busy ? "확인 중…" : "로그인 완료"}
      </Button>
    </form>
  );
}
