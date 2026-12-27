"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { teamRankingEnabled } from "@/lib/supabase-rpc";
import { createTeam, flushTeamScores, joinTeam, leaveTeam, usePendingCount, useTeam } from "@/lib/team";

type Mode = "join" | "create";

/**
 * Team membership for the shared leaderboard: join with a code, create a team,
 * or leave. Hidden when the build has no Supabase configuration.
 */
export function TeamBar() {
  const team = useTeam();
  const pending = usePendingCount();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("join");
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmLeave, setConfirmLeave] = useState(false);

  if (!teamRankingEnabled) return null;

  const submit = async () => {
    if (!value.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const t = mode === "join" ? await joinTeam(value) : await createTeam(value);
      toast.success(
        mode === "join" ? `'${t.name}' 팀에 참여했어요.` : `'${t.name}' 팀을 만들었어요. 코드 ${t.code}를 팀원에게 공유하세요.`,
      );
      setOpen(false);
      setValue("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "잠시 후 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  };

  const copyCode = async () => {
    if (!team) return;
    try {
      await navigator.clipboard.writeText(team.code);
      toast.success(`팀 코드 ${team.code}를 복사했어요.`);
    } catch {
      toast.info(`팀 코드: ${team.code}`);
    }
  };

  const sendNow = async () => {
    const r = await flushTeamScores();
    if (r.busy) toast.info("이미 기록을 보내는 중이에요. 잠시 후 다시 확인해 주세요.");
    else if (r.sent) toast.success(`기록 ${r.sent}건을 팀 랭킹에 올렸어요.`);
    else if (r.dropped) toast.error(`서버가 받지 않는 기록 ${r.dropped}건은 보내지 않고 정리했어요.`);
    else toast.error("아직 서버에 보내지 못했어요. 자동으로 다시 보낼게요.");
  };

  if (team) {
    return (
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border-[1.5px] border-primary-line bg-primary-soft px-3 py-2 text-[13px]">
        <span className="min-w-0">
          👥 <strong>{team.name}</strong> 팀 · 코드 <code className="font-bold tracking-wide">{team.code}</code>
          {pending > 0 && <span className="ml-2 text-xs font-bold text-warn-ink">전송 대기 {pending}건</span>}
        </span>
        <span className="flex flex-wrap gap-1.5">
          {pending > 0 && (
            <Button variant="soft" className="h-8 px-2.5 text-xs" onClick={sendNow}>
              지금 보내기
            </Button>
          )}
          <Button variant="outline" className="h-8 bg-field px-2.5 text-xs" onClick={copyCode}>
            코드 복사
          </Button>
          <Button
            variant="outline"
            className="h-8 bg-field px-2.5 text-xs"
            onBlur={() => setConfirmLeave(false)}
            onClick={() => {
              if (!confirmLeave) return setConfirmLeave(true);
              leaveTeam();
              setConfirmLeave(false);
              toast.info("팀에서 나왔어요. 이 브라우저 기록은 그대로예요.");
            }}
          >
            {confirmLeave ? "한 번 더 누르면 나가기" : "팀 나가기"}
          </Button>
        </span>
      </div>
    );
  }

  return (
    <div className="mb-4 rounded-xl border-[1.5px] border-dashed border-primary-line bg-primary-soft/60 px-3 py-2 text-[13px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>
          👥 <strong>팀 랭킹</strong> <span className="text-subtle">팀 코드로 여러 기기의 기록을 한 랭킹에 모아요.</span>
        </span>
        <Button variant="soft" className="h-8 px-3 text-xs" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {open ? "닫기" : "팀 참여 · 만들기"}
        </Button>
      </div>
      {open && (
        <form
          className="mt-2.5 border-t border-dashed border-primary-line pt-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div role="group" aria-label="팀 참여 방식" className="mb-2 flex gap-1.5">
            {(["join", "create"] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                onClick={() => {
                  setMode(m);
                  setValue("");
                  setError("");
                }}
                className={cn(
                  "min-h-8 rounded-full border-[1.5px] px-3 text-xs font-bold",
                  mode === m ? "border-ink bg-primary text-primary-foreground" : "border-primary-line bg-field text-foreground",
                )}
              >
                {m === "join" ? "코드로 참여" : "새 팀 만들기"}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <Input
              autoFocus
              value={value}
              onChange={(e) => setValue(e.target.value)}
              maxLength={mode === "join" ? 11 : 40}
              placeholder={mode === "join" ? "팀 코드 (예: k7m2q-x9tdp)" : "팀 이름 (예: 3층 개발팀)"}
              aria-label={mode === "join" ? "팀 코드" : "팀 이름"}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              disabled={busy}
              className="h-10 bg-field text-base md:text-sm"
            />
            <Button type="submit" variant="cta" className="h-10 px-4" disabled={busy || !value.trim()}>
              {busy ? "확인 중…" : mode === "join" ? "참여" : "만들기"}
            </Button>
          </div>
          {error && (
            <p role="alert" className="mt-2 text-xs font-bold text-danger">
              {error}
            </p>
          )}
          <p className="mt-2 text-xs text-subtle">
            참여한 뒤 기록한 점수부터 팀 랭킹에 올라가요. 이 브라우저 기록은 따로 그대로 남아요.
          </p>
        </form>
      )}
    </div>
  );
}
