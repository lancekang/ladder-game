"use client";

import { useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { askConfirm } from "@/components/confirm-dialog";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth";
import type { Squad } from "@/lib/constants";
import { shortSquadLabel, useSquads } from "@/lib/roster";
import {
  DOW_KO,
  HOST_SQUAD_WINDOWS,
  type HostDay,
  type HostSquadKey,
  clearHostMonth,
  dateStr,
  getHostSquadWindow,
  hostMapStore,
  hostScheduleText,
  hostSquadKeyForDay,
  matchHostSquadKey,
  monthKey,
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

interface SquadTone {
  dot: string;
  cell: string;
  tag: string;
  cardIdle: string;
  cardFilled: string;
  badge: string;
  tabActive: string;
  tabUnderline: string;
}

const SQUAD_TONE: Record<HostSquadKey, SquadTone> = {
  sync: {
    dot: "bg-squad-sync",
    cell: "border-[1.5px] border-squad-sync-line bg-squad-sync-soft",
    tag: "bg-field text-squad-sync-ink",
    cardIdle: "border-squad-sync-line/65 bg-field",
    cardFilled: "border-squad-sync-line bg-squad-sync-soft",
    badge: "border-squad-sync-line/65 bg-squad-sync-soft text-squad-sync-ink",
    tabActive: "border-squad-sync-line bg-squad-sync-soft text-squad-sync-ink",
    tabUnderline: "after:border-squad-sync",
  },
  flow: {
    dot: "bg-squad-flow",
    cell: "border-[1.5px] border-squad-flow-line bg-squad-flow-soft",
    tag: "bg-field text-squad-flow-ink",
    cardIdle: "border-squad-flow-line/65 bg-field",
    cardFilled: "border-squad-flow-line bg-squad-flow-soft",
    badge: "border-squad-flow-line/65 bg-squad-flow-soft text-squad-flow-ink",
    tabActive: "border-squad-flow-line bg-squad-flow-soft text-squad-flow-ink",
    tabUnderline: "after:border-squad-flow",
  },
  core: {
    dot: "bg-squad-core",
    cell: "border-[1.5px] border-squad-core-line bg-squad-core-soft",
    tag: "bg-field text-squad-core-ink",
    cardIdle: "border-squad-core-line/65 bg-field",
    cardFilled: "border-squad-core-line bg-squad-core-soft",
    badge: "border-squad-core-line/65 bg-squad-core-soft text-squad-core-ink",
    tabActive: "border-squad-core-line bg-squad-core-soft text-squad-core-ink",
    tabUnderline: "after:border-squad-core",
  },
};

const EXTRA_TONE: SquadTone = {
  dot: "bg-primary",
  cell: "border-[1.5px] border-primary-line bg-primary-soft",
  tag: "bg-field text-primary-ink",
  cardIdle: "border-primary-line bg-field",
  cardFilled: "border-primary-line bg-primary-soft",
  badge: "border-primary-line bg-primary-soft text-primary-ink",
  tabActive: "border-ink bg-primary text-primary-foreground",
  tabUnderline: "after:border-primary",
};

const SQUAD_PERIOD_ORDER: Record<HostSquadKey, number> = { sync: 0, flow: 1, core: 2 };

function toneFor(key: HostSquadKey | null): SquadTone {
  return key ? SQUAD_TONE[key] : EXTRA_TONE;
}

/**
 * Month calendar + per-day host pickers with 3-squad schedule windows:
 * 1–10th Sync (싱크), 11–20th Flow (플로우), 21st–end of month Core (코어).
 * "전체" tab displays all squads color-coded; individual squad tabs scope
 * the calendar, away list, assignment cards, copy, and clear actions to that squad.
 */
export default function HostScheduler({ embedded = false }: { embedded?: boolean }) {
  const { isLeader } = useAuth();
  const squads = useSquads();
  const [filterId, setFilterId] = useState<string>("all");
  const tabBaseId = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const { year, month, days, holidays, settings, assign, away, plan, customized, holidayStatus } = useHostState();

  const say = (text: string, error = false) => (error ? toast.error(text) : toast.success(text));

  // Order squad tabs chronologically by host period: 싱크(1~10) → 플로우(11~20) → 코어(21~30) → custom squads.
  const orderedSquads = useMemo(() => {
    return [...squads].sort((a, b) => {
      const ka = matchHostSquadKey(a);
      const kb = matchHostSquadKey(b);
      const oa = ka ? SQUAD_PERIOD_ORDER[ka] : 99;
      const ob = kb ? SQUAD_PERIOD_ORDER[kb] : 99;
      return oa - ob;
    });
  }, [squads]);

  const squadByKey = useMemo(() => {
    const map: Partial<Record<HostSquadKey, Squad>> = {};
    for (const s of orderedSquads) {
      const k = matchHostSquadKey(s);
      if (k && !map[k]) map[k] = s;
    }
    return map;
  }, [orderedSquads]);

  const hasCompanySquads = Boolean(squadByKey.sync || squadByKey.flow || squadByKey.core);

  const effectiveFilter = filterId === "all" || orderedSquads.some((s) => s.id === filterId) ? filterId : "all";
  const selectedSquad = effectiveFilter === "all" ? null : orderedSquads.find((s) => s.id === effectiveFilter) ?? null;
  const selectedSquadKey: HostSquadKey | null = selectedSquad ? matchHostSquadKey(selectedSquad) : null;

  const visibleDays = useMemo(
    () => (selectedSquadKey ? days.filter((d) => d.squadKey === selectedSquadKey) : days),
    [days, selectedSquadKey],
  );
  const visibleDayMap = useMemo(() => new Map(visibleDays.map((d) => [d.key, d])), [visibleDays]);

  const visibleSquads = effectiveFilter === "all" ? orderedSquads : selectedSquad ? [selectedSquad] : orderedSquads;
  const roster = visibleSquads.flatMap((s) => s.members.map((m) => m.name));
  const awaySet = useMemo(() => new Set(away), [away]);
  const available = useMemo(() => roster.filter((n) => !awaySet.has(n)), [roster, awaySet]);

  const visibleFilled = visibleDays.filter((d) => assign[d.key]).length;
  const visibleCustomized = useMemo(() => {
    if (!selectedSquadKey) return customized;
    const inSquad = (k: string) => hostSquadKeyForDay(Number(k.slice(8, 10))) === selectedSquadKey;
    return plan.add.some(inSquad) || plan.remove.some(inSquad);
  }, [customized, plan, selectedSquadKey]);

  const squadShortByKey = useMemo(() => {
    const out: Partial<Record<HostSquadKey, string>> = {};
    for (const w of HOST_SQUAD_WINDOWS) {
      const s = squadByKey[w.key];
      out[w.key] = s ? shortSquadLabel(s.name) : w.label;
    }
    return out;
  }, [squadByKey]);

  const tabItems = useMemo(() => {
    const list: {
      id: string;
      label: string;
      period?: string;
      count: number;
      squadKey: HostSquadKey | null;
    }[] = [
      {
        id: "all",
        label: "전체",
        period: "1~말일",
        count: days.length,
        squadKey: null,
      },
    ];
    for (const squad of orderedSquads) {
      const k = matchHostSquadKey(squad);
      const win = k ? getHostSquadWindow(k) : null;
      const count = k ? days.filter((d) => d.squadKey === k).length : days.length;
      list.push({
        id: squad.id,
        label: shortSquadLabel(squad.name),
        period: win ? win.rangeLabel : undefined,
        count,
        squadKey: k,
      });
    }
    return list;
  }, [orderedSquads, days]);

  const selectTabAt = (idx: number) => {
    const item = tabItems[idx];
    if (!item) return;
    setFilterId(item.id);
    const el = tabRefs.current[idx];
    if (el) {
      el.focus();
      el.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  };

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    const last = tabItems.length - 1;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      selectTabAt(idx === last ? 0 : idx + 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      selectTabAt(idx === 0 ? last : idx - 1);
    } else if (e.key === "Home") {
      e.preventDefault();
      selectTabAt(0);
    } else if (e.key === "End") {
      e.preventDefault();
      selectTabAt(last);
    }
  };

  const handleToggleDay = (d: number) => {
    if (selectedSquadKey) {
      const ownerKey = hostSquadKeyForDay(d);
      if (ownerKey !== selectedSquadKey) {
        if (ownerKey) {
          const otherWin = getHostSquadWindow(ownerKey);
          const otherName = squadByKey[ownerKey]?.name ?? otherWin.squadName;
          toast.info(`${month}/${d}은 ${otherName} 기간(${otherWin.rangeLabel})이에요. '전체' 또는 '${squadShortByKey[ownerKey] ?? otherWin.label}' 탭에서 조정해 주세요.`);
        } else {
          toast.info(`${month}/${d}은 기본 스쿼드 기간 밖이에요. '전체' 탭에서 추가할 수 있어요.`);
        }
        return;
      }
    }
    say(toggleHostDay(d).msg);
  };

  const copy = async () => {
    const text = hostScheduleText(selectedSquadKey, selectedSquad?.name);
    const scopeLabel = selectedSquad ? `${selectedSquad.name} 당번표` : "전체 당번표";
    try {
      await navigator.clipboard.writeText(text);
      say(`📋 ${scopeLabel}를 클립보드에 복사했어요! 카톡/슬랙에 붙여넣으세요.`);
    } catch {
      toast.info("클립보드 복사가 막혀 있어요. 아래 내용을 직접 복사해 주세요.", { description: text, duration: 15000 });
    }
  };

  // Group assignment cards by squad period when viewing "전체".
  const groupedDays = useMemo(() => {
    if (selectedSquadKey || !hasCompanySquads) return null;
    const groups: {
      key: HostSquadKey | "extra";
      squadKey: HostSquadKey | null;
      title: string;
      period: string;
      items: HostDay[];
    }[] = [];

    for (const w of HOST_SQUAD_WINDOWS) {
      const items = visibleDays.filter((d) => d.squadKey === w.key);
      if (items.length === 0) continue;
      groups.push({
        key: w.key,
        squadKey: w.key,
        title: squadByKey[w.key]?.name ?? w.squadName,
        period: w.rangeLabel,
        items,
      });
    }

    const extra = visibleDays.filter((d) => d.squadKey === null);
    if (extra.length > 0) {
      groups.push({
        key: "extra",
        squadKey: null,
        title: "추가 날짜",
        period: "31일",
        items: extra,
      });
    }
    return groups;
  }, [selectedSquadKey, hasCompanySquads, visibleDays, squadByKey]);

  const activeTabId = `${tabBaseId}-tab-${effectiveFilter}`;

  const renderDayCard = (d: HostDay) => {
    const current = assign[d.key] ?? "";
    const tone = toneFor(d.squadKey);
    const ownSquad = d.squadKey ? squadByKey[d.squadKey] : null;
    const ownShort = d.squadKey ? (squadShortByKey[d.squadKey] ?? getHostSquadWindow(d.squadKey).label) : null;

    // On "전체" tab, show the day's own squad members first and other squads below.
    const showGroupedSelect = effectiveFilter === "all" && Boolean(ownSquad) && orderedSquads.length > 1;
    const ownAvailable = showGroupedSelect
      ? ownSquad!.members.map((m) => m.name).filter((n) => !awaySet.has(n))
      : [];
    const ownSet = new Set(ownAvailable);
    const otherAvailable = showGroupedSelect ? available.filter((n) => !ownSet.has(n)) : [];
    const flatCandidates = current && !available.includes(current) ? [...available, current] : available;
    const currentMissing = showGroupedSelect && current && !ownSet.has(current) && !otherAvailable.includes(current);

    return (
      <div
        key={d.key}
        className={cn(
          "flex flex-col gap-1.5 rounded-2xl border-[1.5px] px-3 py-2.5 transition-colors",
          current ? tone.cardFilled : tone.cardIdle,
        )}
      >
        <div className="flex min-h-5 items-center justify-between gap-1.5">
          <span className="whitespace-nowrap text-xs font-black text-ink tabular-nums">{d.label}</span>
          {effectiveFilter === "all" && hasCompanySquads && ownShort && (
            <span
              className={cn(
                "inline-flex shrink-0 items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[10px] leading-none font-extrabold whitespace-nowrap",
                tone.badge,
              )}
            >
              <span className={cn("size-1.5 shrink-0 rounded-full", tone.dot)} aria-hidden="true" />
              {ownShort}
            </span>
          )}
        </div>
        <Select value={current || NONE} onValueChange={(v) => setHostForDay(d.key, v === NONE ? "" : v)}>
          <SelectTrigger className="h-10! w-full bg-field font-bold" aria-label={`${d.label} 호스트 선택`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>미배정</SelectItem>
            {showGroupedSelect ? (
              <>
                <SelectGroup>
                  <SelectLabel>{ownSquad!.name}</SelectLabel>
                  {ownAvailable.map((name) => (
                    <SelectItem key={name} value={name}>
                      {name}
                    </SelectItem>
                  ))}
                  {currentMissing && (
                    <SelectItem value={current}>
                      {current}
                      {awaySet.has(current) ? " (빠짐)" : ""}
                    </SelectItem>
                  )}
                </SelectGroup>
                {otherAvailable.length > 0 && (
                  <>
                    <SelectSeparator />
                    <SelectGroup>
                      <SelectLabel>다른 스쿼드</SelectLabel>
                      {otherAvailable.map((name) => (
                        <SelectItem key={name} value={name}>
                          {name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </>
                )}
              </>
            ) : (
              flatCandidates.map((name) => (
                <SelectItem key={name} value={name}>
                  {name}
                  {awaySet.has(name) ? " (빠짐)" : ""}
                </SelectItem>
              ))
            )}
          </SelectContent>
        </Select>
      </div>
    );
  };

  const selectedWindow = selectedSquadKey ? getHostSquadWindow(selectedSquadKey) : null;
  const headerBadgeText = selectedWindow
    ? `${squadShortByKey[selectedWindow.key] ?? selectedWindow.label} 호스트 ${visibleDays.length}일${visibleCustomized ? " · 이번 달 조정됨" : ` · ${selectedWindow.rangeLabel} 월~목`}`
    : `호스트 ${visibleDays.length}일${
        visibleCustomized
          ? " · 이번 달 조정됨"
          : hasCompanySquads
            ? ` · 1~10 ${squadShortByKey.sync} · 11~20 ${squadShortByKey.flow} · 21~말일 ${squadShortByKey.core}`
            : " · 기본 1~말일 월~목"
      }`;

  return (
    <section
      aria-label="이달의 오피스 호스트 배정표"
      className={embedded ? undefined : "ink-box rounded-2xl bg-card px-4 py-[18px] md:px-[22px]"}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {!embedded && <h1 className="text-lg font-black">🏢 오피스 호스트 당번표</h1>}
          <span className="rounded-sm border border-primary-line bg-secondary px-2.5 py-1 text-[11px] font-extrabold text-primary-ink">
            {headerBadgeText}
          </span>
        </div>
        <div className="flex items-center gap-1 rounded-lg border-[1.5px] border-ink bg-field px-1 py-0.5">
          <Button size="icon-lg" variant="ghost" className="size-10" aria-label="이전 달" onClick={() => shiftHostMonth(-1)}>
            ◀
          </Button>
          <strong className="min-w-[78px] text-center text-[13px] tabular-nums">
            {year}년 {month}월
          </strong>
          <Button size="icon-lg" variant="ghost" className="size-10" aria-label="다음 달" onClick={() => shiftHostMonth(1)}>
            ▶
          </Button>
        </div>
      </div>

      {orderedSquads.length > 1 && (
        <div
          role="tablist"
          aria-label="당번 호스트 스쿼드 탭"
          className="mt-3 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {tabItems.map((tab, idx) => {
            const active = effectiveFilter === tab.id;
            const tone = toneFor(tab.squadKey);
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                id={`${tabBaseId}-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={active}
                tabIndex={active ? 0 : -1}
                onClick={() => setFilterId(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={cn(
                  "relative inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border-[1.5px] px-3 text-xs font-extrabold whitespace-nowrap transition-colors",
                  active
                    ? cn(
                        tone.tabActive,
                        "after:pointer-events-none after:absolute after:inset-x-2 after:bottom-0 after:border-b-[3px] after:content-['']",
                        tone.tabUnderline,
                      )
                    : "border-control bg-well text-foreground hover:bg-muted",
                )}
              >
                {tab.squadKey ? (
                  <span className={cn("size-2.5 shrink-0 rounded-full", tone.dot)} aria-hidden="true" />
                ) : (
                  <span className="inline-flex shrink-0 items-center gap-0.5" aria-hidden="true">
                    <span className="size-2 rounded-full bg-squad-sync" />
                    <span className="size-2 rounded-full bg-squad-flow" />
                    <span className="size-2 rounded-full bg-squad-core" />
                  </span>
                )}
                <span>{tab.label}</span>
                {tab.period && (
                  <span className={cn("text-[11px] font-bold tabular-nums", active ? "opacity-90" : "text-subtle")}>
                    {tab.period}
                  </span>
                )}
                <span
                  className={cn(
                    "rounded-sm px-1.5 py-0.5 text-[10px] leading-none font-black tabular-nums",
                    active ? "bg-field/85 text-foreground" : "bg-field text-subtle",
                  )}
                >
                  {tab.count}일
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div
        role="tabpanel"
        aria-labelledby={orderedSquads.length > 1 ? activeTabId : undefined}
        className="mt-3.5 grid items-start gap-[18px] lg:grid-cols-[348px_1fr]"
      >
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
            visibleDayMap={visibleDayMap}
            assign={assign}
            holidays={holidays}
            showSquadLabels={hasCompanySquads}
            squadShortByKey={squadShortByKey}
            onToggle={handleToggleDay}
          />
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-subtle">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              {selectedWindow ? (
                <span className="inline-flex items-center gap-1 font-bold text-foreground">
                  <span className={cn("size-2.5 rounded-full", toneFor(selectedWindow.key).dot)} aria-hidden="true" />
                  {squadShortByKey[selectedWindow.key]} ({selectedWindow.rangeLabel})
                </span>
              ) : (
                HOST_SQUAD_WINDOWS.map((w) => (
                  <span key={w.key} className="inline-flex items-center gap-1 font-bold text-foreground">
                    <span className={cn("size-2.5 rounded-full", SQUAD_TONE[w.key].dot)} aria-hidden="true" />
                    {hasCompanySquads ? `${squadShortByKey[w.key]} ${w.shortRange}` : w.rangeLabel}
                  </span>
                ))
              )}
              <span className="inline-flex items-center gap-1">
                <span className="size-2.5 rounded-full bg-danger" aria-hidden="true" />
                공휴일
              </span>
            </div>
            {visibleCustomized && (
              <Button
                variant="outline"
                size="sm"
                className="h-8 bg-field text-xs"
                onClick={() => say(resetHostDays(selectedSquadKey, selectedSquad?.name).msg)}
              >
                기본 날짜로 되돌리기
              </Button>
            )}
          </div>
          <p className="mt-1 text-[11px] text-subtle">날짜를 눌러 호스트 날짜를 넣고 뺄 수 있어요.</p>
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

            {roster.length === 0 ? (
              <p className="text-xs text-subtle">명단이 비어 있어요. 스쿼드 관리에서 멤버를 먼저 추가해 주세요.</p>
            ) : effectiveFilter === "all" && orderedSquads.length > 1 ? (
              <div className="space-y-2.5">
                {visibleSquads.map((squad) => {
                  const k = matchHostSquadKey(squad);
                  const win = k ? getHostSquadWindow(k) : null;
                  const tone = toneFor(k);
                  return (
                    <div key={squad.id} role="group" aria-label={`${squad.name} 멤버`}>
                      <div className="mb-1 flex items-center gap-1.5 text-[11px] font-extrabold text-subtle">
                        <span className={cn("size-2 rounded-full", tone.dot)} aria-hidden="true" />
                        <span className="text-foreground">{squad.name}</span>
                        {win && (
                          <span className="tabular-nums">
                            · {win.rangeLabel}
                          </span>
                        )}
                        <span className="tabular-nums">({squad.members.length})</span>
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
                  );
                })}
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

          {visibleDays.length === 0 ? (
            <div className="rounded-lg bg-well p-[18px] text-center text-[13px] text-subtle">
              선택한 기간에 호스트 날짜가 없어요. 달력에서 날짜를 눌러 넣어 주세요.
            </div>
          ) : groupedDays ? (
            <div className="space-y-3.5">
              {groupedDays.map((group) => {
                const tone = toneFor(group.squadKey);
                const groupFilled = group.items.filter((d) => assign[d.key]).length;
                return (
                  <div key={group.key} className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className={cn("size-2.5 shrink-0 rounded-full", tone.dot)} aria-hidden="true" />
                        <span className="truncate text-xs font-black text-foreground">{group.title}</span>
                        <span
                          className={cn(
                            "shrink-0 rounded-sm border px-1.5 py-0.5 text-[10px] leading-none font-extrabold whitespace-nowrap tabular-nums",
                            tone.badge,
                          )}
                        >
                          {group.period}
                        </span>
                      </div>
                      <span className="shrink-0 text-[11px] font-bold whitespace-nowrap text-subtle tabular-nums">
                        {groupFilled} / {group.items.length}일 배정
                      </span>
                    </div>
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(144px,1fr))] gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(164px,1fr))]">
                      {group.items.map(renderDayCard)}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(144px,1fr))] gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(164px,1fr))]">
              {visibleDays.map(renderDayCard)}
            </div>
          )}
        </div>
      </div>

      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5">
        <p className="text-xs font-semibold text-subtle tabular-nums">
          {year}년 {month}월{selectedSquad ? ` · ${selectedSquad.name}` : " · 전체"} · {visibleDays.length}일 중{" "}
          {visibleFilled}일 배정됨
          {away.length > 0 && ` · ${away.length}명 빠짐`}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="soft" className="h-10 px-4" onClick={copy}>
            📋 {selectedSquad ? `${shortSquadLabel(selectedSquad.name)} 당번표 복사` : "당번표 복사"}
          </Button>
          <Button
            variant="danger"
            className="h-10 px-4"
            onClick={async () => {
              const scopeTitle = selectedSquad ? `${selectedSquad.name} 배정` : "전체 배정";
              const ok = await askConfirm({
                title: `${year}년 ${month}월 ${scopeTitle}을 비울까요?`,
                description: `${selectedSquad ? `${selectedSquad.name} 기간의` : "이달의"} 오피스 호스트 배정이 초기화됩니다. (토스트에서 실행 취소 가능)`,
                confirmLabel: "배정 비우기",
                cancelLabel: "취소",
              });
              if (!ok) return;
              const key = monthKey(year, month);
              const before = hostMapStore.get()[key];
              const r = clearHostMonth(selectedSquadKey, selectedSquad?.name);
              toast.success(r.msg, {
                action: before
                  ? {
                      label: "실행 취소",
                      onClick: () => {
                        hostMapStore.update((all) => ({ ...all, [key]: before }));
                      },
                    }
                  : undefined,
              });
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
  visibleDayMap,
  assign,
  holidays,
  showSquadLabels,
  squadShortByKey,
  onToggle,
}: {
  year: number;
  month: number;
  visibleDayMap: Map<string, HostDay>;
  assign: Record<string, string>;
  holidays: Record<string, string>;
  showSquadLabels: boolean;
  squadShortByKey: Partial<Record<HostSquadKey, string>>;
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
          className={cn(
            "py-1 text-[11px] font-extrabold",
            i === 0 ? "text-danger" : i === 6 ? "text-info" : "text-muted-foreground",
          )}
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
        const hostDay = visibleDayMap.get(key);
        const isHost = Boolean(hostDay);
        const holName = holidays[key] ?? "";
        const tone = toneFor(hostDay?.squadKey ?? null);
        const squadShort = hostDay?.squadKey
          ? (squadShortByKey[hostDay.squadKey] ?? getHostSquadWindow(hostDay.squadKey).label)
          : null;
        const tagLabel = assign[key] || (showSquadLabels && squadShort ? squadShort : "호스트");

        return (
          <button
            key={key}
            type="button"
            aria-pressed={isHost}
            aria-label={`${month}월 ${d}일(${DOW_KO[dow]})${holName ? ` ${holName}` : ""}${
              isHost
                ? `, ${squadShort ? `${squadShort} 스쿼드 ` : ""}호스트 ${assign[key] || "미배정"}`
                : ""
            }`}
            onClick={() => onToggle(d)}
            className={cn(
              "flex min-h-[38px] flex-col items-center justify-start gap-0.5 overflow-hidden rounded-lg border px-0.5 py-1 text-xs transition-colors sm:min-h-[46px]",
              isHost ? tone.cell : "border-control bg-well hover:bg-primary-soft",
              key === todayKey && "shadow-[inset_0_0_0_2px_var(--color-primary)]",
            )}
          >
            <span
              className={cn(
                "leading-tight font-extrabold tabular-nums",
                dow === 0 || holName ? "text-danger" : dow === 6 ? "text-info" : "text-foreground",
              )}
            >
              {d}
            </span>
            {isHost ? (
              <CalTag className={tone.tag}>{tagLabel}</CalTag>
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
