"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { askConfirm } from "@/components/confirm-dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth";
import { shortSquadLabel, useSquads } from "@/lib/roster";
import {
  DOW_KO,
  HOST_WINDOW,
  clearHostMonth,hostMapStore,monthKey,
  dateStr,
  hostScheduleText,
  resetHostDays,
  setHostAway,
  setHostForDay,
  setSkipHolidays,
  shiftHostMonth,
  toggleHostDay,
  useHostState,
} from "@/lib/host";
import OfficeHostPaste from "./office-host-paste";

const NONE = "__none__";

/**
 * Month calendar + per-day host pickers. Host dates, who is away and who takes
 * each date are all set by hand each month. `embedded` renders it inside the
 * collapsible dock on game pages.
 */
export default function HostScheduler({ embedded = false }: { embedded?: boolean }) {
  const { isLeader } = useAuth();
  const squads = useSquads();
  const [filterId, setFilterId] = useState<string>("all");
  const { year, month, days, holidays, settings, assign, away, customized, holidayStatus } = useHostState();
  // Feedback appears next to the user's attention (toast), not at the bottom of the card.
  const say = (text: string, error = false) => (error ? toast.error(text) : toast.success(text));

  const effectiveFilter = filterId === "all" || squads.some((s) => s.id === filterId) ? filterId : "all";
  const allRoster = squads.flatMap((s) => s.members.map((m) => m.name));
  const visibleSquads = effectiveFilter === "all" ? squads : squads.filter((s) => s.id === effectiveFilter);
  const roster = visibleSquads.flatMap((s) => s.members.map((m) => m.name));

  const filled = days.filter((d) => assign[d.key]).length;
  const awaySet = new Set(away);
  const available = roster.filter((n) => !awaySet.has(n));

  const copy = async () => {
    const text = hostScheduleText();
    try {
      await navigator.clipboard.writeText(text);
      say("📋 당번표를 클립보드에 복사했어요! 카톡/슬랙에 붙여넣으세요.");
    } catch {
      toast.info("클립보드 복사가 막혀 있어요. 아래 내용을 직접 복사해 주세요.", { description: text, duration: 15000 });
    }
  };

  return (
    <section
      aria-label="이달의 오피스 호스트 배정표"
      className={embedded ? undefined : "ink-box rounded-2xl bg-card px-4 py-[18px] md:px-[22px]"}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {!embedded && <h1 className="text-lg font-black">🏢 오피스 호스트 당번표</h1>}
          <span className="rounded-sm border border-primary-line bg-secondary px-2.5 py-1 text-[11px] font-extrabold text-primary-ink">
            호스트 {days.length}일{customized ? " · 이번 달 조정됨" : ` · 기본 ${HOST_WINDOW.from}~${HOST_WINDOW.to}일 월~목`}
          </span>
        </div>
        <div className="flex items-center gap-1 rounded-lg border-[1.5px] border-ink bg-field px-1 py-0.5">
          <Button size="icon-lg" variant="ghost" className="size-10" aria-label="이전 달" onClick={() => shiftHostMonth(-1)}>
            ◀
          </Button>
          <strong className="min-w-[78px] text-center text-[13px]">
            {year}년 {month}월
          </strong>
          <Button size="icon-lg" variant="ghost" className="size-10" aria-label="다음 달" onClick={() => shiftHostMonth(1)}>
            ▶
          </Button>
        </div>
      </div>

      <div className="mt-3.5 grid items-start gap-[18px] lg:grid-cols-[340px_1fr]">
        <div className="rounded-2xl border-[1.5px] border-input bg-field p-3">
          <div className="mb-2 flex items-center justify-between gap-2 text-[11px] text-subtle">
            <span
              className={cn(
                "rounded-sm border px-2 py-0.5 font-bold",
                holidayStatus === "ok" ? "border-success-line bg-success-soft text-success" : "border-primary-line bg-primary-soft",
              )}
            >
              {holidayStatus === "ok"
                ? `KR 공휴일 API 연동됨 (${year})`
                : holidayStatus === "loading" || holidayStatus === undefined
                  ? `${year}년 공휴일 불러오는 중…`
                  : "기본 달력 모드 (오프라인)"}
            </span>
            <label className="-my-2 inline-flex min-h-10 cursor-pointer items-center gap-2 py-2 text-xs font-bold text-ink">
              <Checkbox checked={settings.skipHolidays} onCheckedChange={(v) => setSkipHolidays(v === true)} />
              공휴일 제외
            </label>
          </div>
          <MonthCalendar
            year={year}
            month={month}
            hostKeys={new Set(days.map((d) => d.key))}
            assign={assign}
            holidays={holidays}
            onToggle={(d) => say(toggleHostDay(d).msg)}
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-subtle">
            <span>날짜를 눌러 호스트 날짜를 넣고 빼요. 🟩 호스트 · 🟥 공휴일</span>
            {customized && (
              <Button variant="outline" size="sm" className="h-8 bg-field text-xs" onClick={() => say(resetHostDays().msg)}>
                기본 날짜로 되돌리기
              </Button>
            )}
          </div>
        </div>

        <div>
          <div className="mb-3 rounded-2xl border-[1.5px] border-input bg-field p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-[13px] font-extrabold">🙋 이번 달 빠지는 사람</span>
                <span className="text-[11px] text-subtle">체크하면 날짜별 호스트 선택 목록에서 빠져요.</span>
              </div>
              {!embedded && isLeader && (
                <Link
                  href="/squads/"
                  prefetch={false}
                  className="inline-flex min-h-8 items-center rounded-lg border border-control bg-card px-2.5 text-xs font-bold text-subtle hover:bg-muted hover:text-foreground"
                >
                  스쿼드 관리 →
                </Link>
              )}
            </div>

            {squads.length > 1 && (
              <div
                role="group"
                aria-label="호스트 스쿼드 필터"
                className="mb-2.5 flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                <button
                  type="button"
                  aria-pressed={effectiveFilter === "all"}
                  onClick={() => setFilterId("all")}
                  className={cn(
                    "min-h-8 shrink-0 rounded-lg border-[1.5px] px-2.5 text-xs font-extrabold whitespace-nowrap",
                    effectiveFilter === "all"
                      ? "border-ink bg-primary text-primary-foreground shadow-[0_2px_0_var(--color-ink-shadow)]"
                      : "border-control bg-well text-foreground hover:bg-muted",
                  )}
                >
                  전체 <span className="tabular-nums opacity-85">{allRoster.length}</span>
                </button>
                {squads.map((squad) => {
                  const active = effectiveFilter === squad.id;
                  return (
                    <button
                      key={squad.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setFilterId(squad.id)}
                      className={cn(
                        "min-h-8 shrink-0 rounded-lg border-[1.5px] px-2.5 text-xs font-extrabold whitespace-nowrap",
                        active
                          ? "border-ink bg-primary text-primary-foreground shadow-[0_2px_0_var(--color-ink-shadow)]"
                          : "border-control bg-well text-foreground hover:bg-muted",
                      )}
                    >
                      {shortSquadLabel(squad.name)}{" "}
                      <span className={cn("tabular-nums", active ? "opacity-90" : "text-subtle")}>
                        {squad.members.length}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {roster.length === 0 ? (
              <p className="text-xs text-subtle">명단이 비어 있어요. 스쿼드 관리에서 멤버를 먼저 추가해 주세요.</p>
            ) : effectiveFilter === "all" && squads.length > 1 ? (
              <div className="space-y-2.5">
                {visibleSquads.map((squad) => (
                  <div key={squad.id} role="group" aria-label={`${squad.name} 멤버`}>
                    <div className="mb-1 text-[11px] font-extrabold text-subtle">
                      {squad.name} <span className="tabular-nums">({squad.members.length})</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {squad.members.map((m) => {
                        const isAway = awaySet.has(m.name);
                        return (
                          <button
                            key={m.id}
                            type="button"
                            aria-pressed={isAway}
                            onClick={() => setHostAway(m.name, !isAway)}
                            className={cn(
                              "min-h-9 rounded-lg border-[1.5px] px-3 text-xs font-bold",
                              isAway
                                ? "border-danger bg-danger-soft text-danger line-through"
                                : "border-control bg-field text-foreground hover:bg-muted",
                            )}
                          >
                            {m.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="이번 달 빠지는 사람">
                {roster.map((name) => {
                  const isAway = awaySet.has(name);
                  return (
                    <button
                      key={name}
                      type="button"
                      aria-pressed={isAway}
                      onClick={() => setHostAway(name, !isAway)}
                      className={cn(
                        "min-h-9 rounded-lg border-[1.5px] px-3 text-xs font-bold",
                        isAway
                          ? "border-danger bg-danger-soft text-danger line-through"
                          : "border-control bg-field text-foreground hover:bg-muted",
                      )}
                    >
                      {name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {days.length === 0 ? (
            <div className="rounded-lg bg-well p-[18px] text-center text-[13px] text-subtle">
              이번 달 호스트 날짜가 없어요. 달력에서 날짜를 눌러 넣어 주세요.
            </div>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fit,minmax(145px,1fr))] gap-2.5">
              {days.map((d) => {
                const current = assign[d.key] ?? "";
                const candidates = current && !available.includes(current) ? [...available, current] : available;
                return (
                  <div
                    key={d.key}
                    className={cn(
                      "flex flex-col gap-1.5 rounded-2xl border-[1.5px] px-3 py-2.5",
                      current ? "border-success-line bg-success-soft" : "border-input bg-field",
                    )}
                  >
                    <span className="text-xs font-black text-ink">🏢 {d.label}</span>
                    <Select value={current || NONE} onValueChange={(v) => setHostForDay(d.key, v === NONE ? "" : v)}>
                      <SelectTrigger className="h-10! w-full bg-field font-bold" aria-label={`${d.label} 호스트 선택`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE}>미배정</SelectItem>
                        {candidates.map((name) => (
                          <SelectItem key={name} value={name}>
                            {name}
                            {awaySet.has(name) ? " (빠짐)" : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                );
              })}
            </div>
          )}

        </div>
      </div>

      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5">
        <p className="text-xs font-semibold text-subtle">
          {year}년 {month}월 · {days.length}일 중 {filled}일 배정됨
          {away.length > 0 && ` · ${away.length}명 빠짐`}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="soft" className="h-10 px-4" onClick={copy}>
            📋 당번표 복사
          </Button>
          <Button
            variant="danger"
            className="h-10 px-4"
            onClick={async () => {
              const ok = await askConfirm({
                title: `${year}년 ${month}월 배정을 비울까요?`,
                description: "이달의 오피스 호스트 배정이 모두 초기화됩니다. (토스트에서 실행 취소 가능)",
                confirmLabel: "배정 비우기",
                cancelLabel: "취소",
              });
              if (!ok) return;
              const key=monthKey(year,month);
              const before=hostMapStore.get()[key];
              const r=clearHostMonth();
              toast.success(r.msg,{action:before?{label:"실행 취소",onClick:()=>{
                if(hostMapStore.get()[key])return toast.error("새 배정이 있어 덮어쓰지 않았어요.");
                hostMapStore.update(all=>({...all,[key]:before}));
              }}:undefined});
            }}
          >
            배정 비우기
          </Button>
        </div>
      </div>
      {!embedded && <OfficeHostPaste />}
    </section>
  );
}

function MonthCalendar({
  year,
  month,
  hostKeys,
  assign,
  holidays,
  onToggle,
}: {
  year: number;
  month: number;
  hostKeys: Set<string>;
  assign: Record<string, string>;
  holidays: Record<string, string>;
  onToggle: (day: number) => void;
}) {
  const firstDow = new Date(year, month - 1, 1).getDay();
  const totalDays = new Date(year, month, 0).getDate();
  const now = new Date();
  const todayKey = dateStr(now.getFullYear(), now.getMonth() + 1, now.getDate());

  return (
    <div className="grid grid-cols-7 gap-1 text-center" role="group" aria-label={`${year}년 ${month}월 호스트 날짜 선택`}>
      {DOW_KO.map((d, i) => (
        <div
          key={d}
          aria-hidden
          className={cn("py-1 text-[11px] font-extrabold", i === 0 ? "text-danger" : i === 6 ? "text-info" : "text-muted-foreground")}
        >
          {d}
        </div>
      ))}
      {Array.from({ length: firstDow }, (_, i) => (
        <div key={`b${i}`} />
      ))}
      {Array.from({ length: totalDays }, (_, idx) => {
        const d = idx + 1;
        const key = dateStr(year, month, d);
        const dow = new Date(year, month - 1, d).getDay();
        const isHost = hostKeys.has(key);
        const holName = holidays[key] ?? "";
        return (
          <button
            key={key}
            type="button"
            aria-pressed={isHost}
            aria-label={`${month}월 ${d}일(${DOW_KO[dow]})${holName ? ` ${holName}` : ""}${isHost ? `, 호스트 ${assign[key] || "미배정"}` : ""}`}
            onClick={() => onToggle(d)}
            className={cn(
              "flex min-h-[38px] flex-col items-center justify-start gap-0.5 overflow-hidden rounded-lg border px-0.5 py-1 text-xs transition-colors sm:min-h-[46px]",
              isHost
                ? "border-[1.5px] border-success-line bg-success-soft"
                : "border-control bg-well hover:bg-primary-soft",
              key === todayKey && "shadow-[inset_0_0_0_2px_var(--color-primary)]",
            )}
          >
            <span
              className={cn(
                "leading-tight font-extrabold",
                dow === 0 || holName ? "text-danger" : dow === 6 ? "text-info" : "text-foreground",
              )}
            >
              {d}
            </span>
            {isHost ? (
              <CalTag className="bg-field text-success">{assign[key] || "호스트"}</CalTag>
            ) : holName ? (
              <CalTag className="bg-danger-soft text-danger" title={holName}>
                {holName}
              </CalTag>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

function CalTag({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn("max-w-full truncate rounded-sm px-[3px] py-px text-[10px] leading-tight font-extrabold", className)}
      {...props}
    />
  );
}
