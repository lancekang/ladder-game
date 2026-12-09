"use client";

import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { GAMES } from "@/lib/content";
import { useRoster } from "@/lib/roster";
import { type RankMode, type ScoreGame, scoreStore, sortedScorePlayers } from "@/lib/scores";
import {
  DOW_KO,
  HOST_WINDOW,
  type HostRule,
  assignHostsList,
  clearHostMonth,
  dateStr,
  hostScheduleText,
  setHostForDay,
  setHostRule,
  setSkipHolidays,
  shiftHostMonth,
  useHostState,
} from "@/lib/host";

const NONE = "__none__";

const SCORE_SOURCES: { id: string; game: ScoreGame; mode: RankMode; label: string }[] = [
  { id: "target-total", game: "target", mode: "total", label: "🎯 표적 터치 · 누적" },
  { id: "target-best", game: "target", mode: "best", label: "🎯 표적 터치 · 최고" },
  { id: "timing-total", game: "timing", mode: "total", label: "⏱️ 정밀 타이밍 · 누적" },
  { id: "timing-best", game: "timing", mode: "best", label: "⏱️ 정밀 타이밍 · 최고" },
  { id: "dice-latest", game: "dice", mode: "latest", label: "🎲 주사위 · 최근" },
  { id: "dice-best", game: "dice", mode: "best", label: "🎲 주사위 · 최고" },
  { id: "dice-total", game: "dice", mode: "total", label: "🎲 주사위 · 누적" },
];

/**
 * Month calendar + per-day host pickers. `embedded` renders it inside the
 * collapsible dock on game pages (the dock supplies the frame and title).
 */
export default function HostScheduler({ embedded = false }: { embedded?: boolean }) {
  const roster = useRoster();
  const { year, month, days, holidays, settings, assign, holidayStatus } = useHostState();
  const [source, setSource] = useState(SCORE_SOURCES[0].id);
  // Feedback appears next to the user's attention (toast), not at the bottom of the card.
  const say = (text: string, error = false) => (error ? toast.error(text) : toast.success(text));

  const filled = days.filter((d) => assign[d.key]).length;

  const assignFromScores = () => {
    const src = SCORE_SOURCES.find((s) => s.id === source)!;
    const ranked = sortedScorePlayers(scoreStore.get(), src.game, src.mode, settings.rule);
    const minNeeded = Math.min(days.length, roster.length);
    if (!days.length) return say("배정할 근무일이 없습니다.", true);
    if (ranked.length < minNeeded) {
      return say(`현재 ${ranked.length}명만 기록이 있어요. ${days.length}일 배정을 위해 최소 ${minNeeded}명이 플레이해 주세요!`, true);
    }
    const r = assignHostsList(ranked, `${src.label} ${settings.rule === "low" ? "낮은 점수 순" : "높은 점수 순"}`);
    say(r.msg, !r.ok);
  };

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
      className={embedded ? undefined : "ink-box rounded-[22px] bg-card px-4 py-[18px] md:px-[22px]"}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {!embedded && <h1 className="text-lg font-black">🏢 오피스 호스트 당번표</h1>}
          <span className="rounded-full border border-primary-line bg-secondary px-2.5 py-1 text-[11px] font-extrabold text-primary-ink">
            {HOST_WINDOW.from}~{HOST_WINDOW.to}일 · 월~목 ({days.length}일)
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border-[1.5px] border-ink bg-field px-1 py-0.5">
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
          <Select value={settings.rule} onValueChange={(v) => setHostRule(v as HostRule)}>
            <SelectTrigger className="h-10! border-[1.5px] border-ink bg-field text-[13px] font-bold" aria-label="배정 기준">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="low">하위권이 호스트 (벌칙형)</SelectItem>
              <SelectItem value="high">상위권이 호스트 (우승형)</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="mt-3.5 grid items-start gap-[18px] lg:grid-cols-[340px_1fr]">
        <div className="rounded-2xl border-[1.5px] border-input bg-field p-3">
          <div className="mb-2 flex items-center justify-between gap-2 text-[11px] text-subtle">
            <span
              className={cn(
                "rounded-full border px-2 py-0.5 font-bold",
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
          <MonthCalendar year={year} month={month} hostKeys={new Set(days.map((d) => d.key))} assign={assign} holidays={holidays} />
          <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-subtle">
            <span>🟩 호스트(월~목)</span>
            <span>🟨 {HOST_WINDOW.from}~{HOST_WINDOW.to}일 기간</span>
            <span>🟥 공휴일</span>
          </div>
        </div>

        <div>
          {days.length === 0 ? (
            <div className="rounded-xl bg-well p-[18px] text-center text-[13px] text-subtle">
              선택한 기간({HOST_WINDOW.from}~{HOST_WINDOW.to}일 · 월~목)에 해당하는 근무일이 없습니다.
            </div>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fit,minmax(145px,1fr))] gap-2.5">
              {days.map((d) => {
                const current = assign[d.key] ?? "";
                const candidates = current && !roster.includes(current) ? [...roster, current] : roster;
                return (
                  <div
                    key={d.key}
                    className={cn(
                      "flex flex-col gap-1.5 rounded-[14px] border-[1.5px] px-3 py-2.5",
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
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-4 rounded-2xl border-[1.5px] border-dashed border-well-line bg-field/60 p-3.5">
            <div className="mb-2 text-[13px] font-extrabold">🏆 스코어 랭킹으로 자동 배정</div>
            <div className="flex flex-wrap items-center gap-2">
              <Select value={source} onValueChange={setSource}>
                <SelectTrigger className="h-10! min-w-[190px] bg-field text-[13px]" aria-label="배정에 쓸 랭킹">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SCORE_SOURCES.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button variant="soft" className="h-10 px-4" onClick={assignFromScores}>
                📅 랭킹으로 배정
              </Button>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-subtle">
              사다리·경주·폭탄 결과는 각 게임 화면 아래의 &ldquo;호스트 배정&rdquo; 버튼으로 반영해요:{" "}
              {GAMES.filter((g) => !g.ranked).map((g, i) => (
                <span key={g.slug}>
                  {i > 0 && " · "}
                  <Link href={g.href} className="font-bold text-primary underline-offset-2 hover:underline">
                    {g.emoji} {g.title}
                  </Link>
                </span>
              ))}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5">
        <p className="text-xs font-semibold text-subtle">
          {year}년 {month}월 · {days.length}일 중 {filled}일 배정됨
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="soft" className="h-10 px-4" onClick={copy}>
            📋 당번표 복사
          </Button>
          <Button
            variant="danger"
            className="h-10 px-4"
            onClick={() => {
              const r = clearHostMonth();
              say(r.msg);
            }}
          >
            비우기
          </Button>
        </div>
      </div>
    </section>
  );
}

function MonthCalendar({
  year,
  month,
  hostKeys,
  assign,
  holidays,
}: {
  year: number;
  month: number;
  hostKeys: Set<string>;
  assign: Record<string, string>;
  holidays: Record<string, string>;
}) {
  const firstDow = new Date(year, month - 1, 1).getDay();
  const totalDays = new Date(year, month, 0).getDate();
  const now = new Date();
  const todayKey = dateStr(now.getFullYear(), now.getMonth() + 1, now.getDate());

  return (
    <div className="grid grid-cols-7 gap-1 text-center" aria-label="이달의 달력 및 호스트 기간">
      {DOW_KO.map((d, i) => (
        <div
          key={d}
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
        const inWindow = d >= HOST_WINDOW.from && d <= HOST_WINDOW.to;
        const isHost = hostKeys.has(key);
        const holName = holidays[key] ?? "";
        return (
          <div
            key={key}
            className={cn(
              "flex min-h-[38px] flex-col items-center justify-start gap-0.5 overflow-hidden rounded-[10px] border px-0.5 py-1 text-xs sm:min-h-[46px]",
              isHost
                ? "border-[1.5px] border-success-line bg-success-soft"
                : inWindow
                  ? "border-warn-line bg-warn-soft"
                  : "border-border bg-well",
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
            ) : inWindow ? (
              <CalTag className="font-semibold text-subtle">제외</CalTag>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function CalTag({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn("max-w-full truncate rounded px-[3px] py-px text-[10px] leading-tight font-extrabold", className)}
      {...props}
    />
  );
}
