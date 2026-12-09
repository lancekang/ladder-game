"use client";

import { useMemo } from "react";
import { STORAGE_KEYS } from "./constants";
import { createLocalStore, createMemoryStore, useStore } from "./local-store";
import type { ActionResult } from "./roster";

/**
 * Default monthly host days: the 11th–20th, Monday–Thursday. Each month can
 * add or drop dates and mark people who are away (see the host plan below).
 */
export const HOST_WINDOW = { from: 11, to: 20 } as const;
export const DOW_KO = ["일", "월", "화", "수", "목", "금", "토"] as const;
const HOLIDAY_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface HostDay {
  key: string; // YYYY-MM-DD
  label: string; // M/D(요일)
  day: number;
  dow: string;
}
export type HostMap = Record<string, Record<string, string>>; // monthKey -> dateKey -> name

/** Per-month adjustments on top of the default window. */
export interface MonthPlan {
  add: string[]; // extra host dates (YYYY-MM-DD)
  remove: string[]; // default dates turned off
  away: string[]; // people skipped this month
}
export type HostPlan = Record<string, MonthPlan>; // monthKey -> plan
const EMPTY_PLAN: MonthPlan = { add: [], remove: [], away: [] };

export const pad2 = (n: number) => String(n).padStart(2, "0");
export const dateStr = (y: number, m: number, d: number) => `${y}-${pad2(m)}-${pad2(d)}`;
export const monthKey = (y: number, m: number) => `${y}-${pad2(m)}`;

const isObj = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object";

/* ---------------- stores ---------------- */

export const hostMapStore = createLocalStore<HostMap>(
  STORAGE_KEYS.hostMap,
  (raw) => (isObj(raw) ? (raw as HostMap) : {}),
  () => ({}),
);

interface HostSettings {
  skipHolidays: boolean;
}
export const hostSettingsStore = createLocalStore<HostSettings>(
  STORAGE_KEYS.hostSettings,
  (raw) => ({ skipHolidays: !(isObj(raw) && raw.skipHolidays === false) }),
  () => ({ skipHolidays: true }),
);

const strList = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
export const hostPlanStore = createLocalStore<HostPlan>(
  STORAGE_KEYS.hostPlan,
  (raw) => {
    const out: HostPlan = {};
    if (isObj(raw)) {
      for (const [k, v] of Object.entries(raw)) {
        if (isObj(v)) out[k] = { add: strList(v.add), remove: strList(v.remove), away: strList(v.away) };
      }
    }
    return out;
  },
  () => ({}),
);

function monthPlan(plan: HostPlan, year: number, month: number): MonthPlan {
  return plan[monthKey(year, month)] ?? EMPTY_PLAN;
}

/** Month being viewed/assigned. Not persisted: every visit starts at the current month. */
export const hostMonthStore = createMemoryStore(() => {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
});

type HolidayCache = Record<string, { fetchedAt: number; items: Record<string, string> }>;
export const holidayStore = createLocalStore<HolidayCache>(
  STORAGE_KEYS.holidays,
  (raw) => (isObj(raw) ? (raw as HolidayCache) : {}),
  () => ({}),
);
export type HolidayStatus = "loading" | "ok" | "offline";
export const holidayStatusStore = createMemoryStore<Record<number, HolidayStatus>>(() => ({}));

/* ---------------- holidays (Nager.Date KR) ---------------- */

const inflight = new Map<number, Promise<void>>();

function setHolidayStatus(year: number, status: HolidayStatus) {
  holidayStatusStore.update((s) => ({ ...s, [year]: status }));
}

export function yearHolidays(cache: HolidayCache, year: number): Record<string, string> {
  const entry = cache[String(year)];
  return entry && isObj(entry.items) ? entry.items : {};
}

export function ensureHolidaysForYear(year: number): Promise<void> {
  const entry = holidayStore.get()[String(year)];
  if (entry && isObj(entry.items) && typeof entry.fetchedAt === "number" && Date.now() - entry.fetchedAt < HOLIDAY_TTL_MS) {
    if (holidayStatusStore.get()[year] !== "ok") setHolidayStatus(year, "ok");
    return Promise.resolve();
  }
  const pending = inflight.get(year);
  if (pending) return pending;
  setHolidayStatus(year, "loading");
  const p = (async () => {
    try {
      const res = await fetch(`https://date.nager.at/api/v3/PublicHolidays/${year}/KR`);
      if (!res.ok) throw new Error("HTTP " + res.status);
      const list: unknown = await res.json();
      const items: Record<string, string> = {};
      if (Array.isArray(list)) {
        list.forEach((h) => {
          if (isObj(h) && typeof h.date === "string" && typeof h.localName === "string" && !items[h.date]) {
            items[h.date] = h.localName;
          }
        });
      }
      holidayStore.update((c) => ({ ...c, [String(year)]: { fetchedAt: Date.now(), items } }));
      setHolidayStatus(year, "ok");
    } catch {
      setHolidayStatus(year, "offline");
    } finally {
      inflight.delete(year);
    }
  })();
  inflight.set(year, p);
  return p;
}

/* ---------------- host days ---------------- */

/** Whether day `d` is a host day under the default rule (window, Mon–Thu, holidays). */
export function isDefaultHostDay(
  year: number,
  month: number,
  d: number,
  skipHolidays: boolean,
  holidays: Record<string, string>,
): boolean {
  const dow = new Date(year, month - 1, d).getDay();
  if (d < HOST_WINDOW.from || d > HOST_WINDOW.to || dow < 1 || dow > 4) return false;
  return !(skipHolidays && holidays[dateStr(year, month, d)]);
}

export function computeHostDays(
  year: number,
  month: number,
  skipHolidays: boolean,
  holidays: Record<string, string>,
  plan: MonthPlan = EMPTY_PLAN,
): HostDay[] {
  const days: HostDay[] = [];
  const total = new Date(year, month, 0).getDate();
  for (let d = 1; d <= total; d++) {
    const key = dateStr(year, month, d);
    const byDefault = isDefaultHostDay(year, month, d, skipHolidays, holidays) && !plan.remove.includes(key);
    if (!byDefault && !plan.add.includes(key)) continue;
    const dow = new Date(year, month - 1, d).getDay();
    days.push({ key, label: `${month}/${d}(${DOW_KO[dow]})`, day: d, dow: DOW_KO[dow] });
  }
  return days;
}

/** Host days for the month currently selected in the host store. */
export function currentHostDays(): HostDay[] {
  const { year, month } = hostMonthStore.get();
  return computeHostDays(
    year,
    month,
    hostSettingsStore.get().skipHolidays,
    yearHolidays(holidayStore.get(), year),
    monthPlan(hostPlanStore.get(), year, month),
  );
}

/** People marked away for the month currently selected in the host store. */
export function currentHostAway(): string[] {
  const { year, month } = hostMonthStore.get();
  return monthPlan(hostPlanStore.get(), year, month).away;
}

export function useHostState() {
  const { year, month } = useStore(hostMonthStore);
  const settings = useStore(hostSettingsStore);
  const holidayCache = useStore(holidayStore);
  const statusMap = useStore(holidayStatusStore);
  const hostMap = useStore(hostMapStore);
  const planMap = useStore(hostPlanStore);
  const holidays = useMemo(() => yearHolidays(holidayCache, year), [holidayCache, year]);
  const plan = monthPlan(planMap, year, month);
  const days = useMemo(
    () => computeHostDays(year, month, settings.skipHolidays, holidays, plan),
    [year, month, settings.skipHolidays, holidays, plan],
  );
  const assign = useMemo(() => {
    const m = hostMap[monthKey(year, month)];
    return isObj(m) ? m : {};
  }, [hostMap, year, month]);
  const customized = plan.add.length > 0 || plan.remove.length > 0;
  return { year, month, days, holidays, settings, assign, away: plan.away, customized, holidayStatus: statusMap[year] };
}

/* ---------------- mutations ---------------- */

export function shiftHostMonth(delta: number) {
  const { year, month } = hostMonthStore.get();
  let m = month + delta;
  let y = year;
  if (m < 1) {
    m = 12;
    y--;
  } else if (m > 12) {
    m = 1;
    y++;
  }
  hostMonthStore.set({ year: y, month: m });
  void ensureHolidaysForYear(y);
}

export function setSkipHolidays(skipHolidays: boolean) {
  hostSettingsStore.update((s) => ({ ...s, skipHolidays }));
}

export function setHostForDay(dayKey: string, name: string) {
  const { year, month } = hostMonthStore.get();
  const key = monthKey(year, month);
  hostMapStore.update((map) => {
    const monthMap = { ...(map[key] ?? {}) };
    if (name) monthMap[dayKey] = name;
    else delete monthMap[dayKey];
    return { ...map, [key]: monthMap };
  });
}

export function clearHostMonth(): ActionResult {
  const { year, month } = hostMonthStore.get();
  hostMapStore.update((map) => {
    const next = { ...map };
    delete next[monthKey(year, month)];
    return next;
  });
  return { ok: true, msg: `${year}년 ${month}월 호스트 배정을 비웠어요.` };
}

function updateMonthPlan(fn: (p: MonthPlan) => MonthPlan) {
  const { year, month } = hostMonthStore.get();
  const key = monthKey(year, month);
  hostPlanStore.update((plan) => {
    const next = fn(plan[key] ?? EMPTY_PLAN);
    const copy = { ...plan };
    if (next.add.length || next.remove.length || next.away.length) copy[key] = next;
    else delete copy[key];
    return copy;
  });
}

/** Turn one date of the current month on or off as a host day. */
export function toggleHostDay(d: number): ActionResult {
  const { year, month } = hostMonthStore.get();
  const key = dateStr(year, month, d);
  const holidays = yearHolidays(holidayStore.get(), year);
  const isDefault = isDefaultHostDay(year, month, d, hostSettingsStore.get().skipHolidays, holidays);
  const on = currentHostDays().some((x) => x.key === key);
  updateMonthPlan((p) => {
    const add = p.add.filter((k) => k !== key);
    const remove = p.remove.filter((k) => k !== key);
    if (on && isDefault) remove.push(key);
    if (!on && !isDefault) add.push(key);
    return { ...p, add, remove };
  });
  // A date that stops being a host day drops its assignment too.
  if (on) setHostForDay(key, "");
  const label = `${month}/${d}(${DOW_KO[new Date(year, month - 1, d).getDay()]})`;
  return { ok: true, msg: on ? `${label}을 호스트 날짜에서 뺐어요.` : `${label}을 호스트 날짜에 넣었어요.` };
}

/** Drop this month's date changes and go back to the default rule. */
export function resetHostDays(): ActionResult {
  const { year, month } = hostMonthStore.get();
  const before = currentHostDays().map((d) => d.key);
  updateMonthPlan((p) => ({ ...p, add: [], remove: [] }));
  const after = new Set(currentHostDays().map((d) => d.key));
  before.forEach((k) => {
    if (!after.has(k)) setHostForDay(k, "");
  });
  return {
    ok: true,
    msg: `${year}년 ${month}월 호스트 날짜를 기본(${HOST_WINDOW.from}~${HOST_WINDOW.to}일 월~목)으로 되돌렸어요.`,
  };
}

/** Mark or unmark someone as away (skipped) for the current month. */
export function setHostAway(name: string, away: boolean) {
  updateMonthPlan((p) => {
    const rest = p.away.filter((n) => n !== name);
    return { ...p, away: away ? [...rest, name] : rest };
  });
}

/** Merge explicit day → name assignments into the current month. */
export function assignHostsDirect(direct: Record<string, string>): ActionResult {
  const { year, month } = hostMonthStore.get();
  const key = monthKey(year, month);
  hostMapStore.update((map) => ({ ...map, [key]: { ...(map[key] ?? {}), ...direct } }));
  return { ok: true, msg: `${year}년 ${month}월 ${Object.keys(direct).length}일 호스트를 바로 배정했어요!` };
}

export function hostScheduleText(): string {
  const { year, month } = hostMonthStore.get();
  const assign = hostMapStore.get()[monthKey(year, month)] ?? {};
  const lines = [`🏢 ${year}년 ${month}월 오피스 호스트`];
  currentHostDays().forEach((d) => lines.push(`- ${d.label}: ${assign[d.key] || "미배정"}`));
  return lines.join("\n");
}
