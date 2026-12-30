"use client";

import { useMemo } from "react";
import { STORAGE_KEYS, upgradeName } from "./constants";
import { createLocalStore, createMemoryStore, useStore } from "./local-store";
import type { ActionResult } from "./roster";

/**
 * Default monthly host schedule by squad (Monday–Thursday, holidays excluded):
 * - 1st–10th: Sync squad (싱크)
 * - 11th–20th: Flow squad (플로우)
 * - 21st–end of month: Core squad (코어)
 * Each month can add or drop dates and mark people who are away.
 */
export type HostSquadKey = "sync" | "flow" | "core";

export interface HostSquadWindow {
  key: HostSquadKey;
  label: string;
  squadName: string;
  from: number;
  to: number;
  rangeLabel: string;
  shortRange: string;
}

export const HOST_SQUAD_WINDOWS: readonly HostSquadWindow[] = [
  { key: "sync", label: "싱크", squadName: "싱크 스쿼드", from: 1, to: 10, rangeLabel: "1~10일", shortRange: "1~10" },
  { key: "flow", label: "플로우", squadName: "플로우 스쿼드", from: 11, to: 20, rangeLabel: "11~20일", shortRange: "11~20" },
  { key: "core", label: "코어", squadName: "코어 스쿼드", from: 21, to: 31, rangeLabel: "21~말일", shortRange: "21~말일" },
] as const;

export const HOST_WINDOW = { from: 1, to: 31 } as const;
export const DOW_KO = ["일", "월", "화", "수", "목", "금", "토"] as const;
const HOLIDAY_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function getHostSquadWindow(key: HostSquadKey): HostSquadWindow {
  return HOST_SQUAD_WINDOWS.find((w) => w.key === key) ?? HOST_SQUAD_WINDOWS[0];
}

/** Returns which squad owns day `d` of a month (1–10 sync, 11–20 flow, 21–end core). */
export function hostSquadKeyForDay(day: number): HostSquadKey | null {
  for (const w of HOST_SQUAD_WINDOWS) {
    if (day >= w.from && day <= w.to) return w.key;
  }
  return null;
}

/** Resolves a Squad record to its monthly host window key by slug or name. */
export function matchHostSquadKey(squad: { slug?: string; name: string }): HostSquadKey | null {
  const slug = squad.slug?.trim().toLowerCase();
  if (slug === "sync" || slug === "flow" || slug === "core") return slug;
  const name = squad.name.trim().toLowerCase();
  if (name.includes("싱크") || name.includes("sync")) return "sync";
  if (name.includes("플로우") || name.includes("flow")) return "flow";
  if (name.includes("코어") || name.includes("core")) return "core";
  return null;
}

export interface HostDay {
  key: string; // YYYY-MM-DD
  label: string; // M/D(요일)
  day: number;
  dow: string;
  squadKey: HostSquadKey | null;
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
  (raw) => {
    const out: HostMap = {};
    if (isObj(raw)) {
      for (const [month, days] of Object.entries(raw)) {
        if (!isObj(days)) continue;
        out[month] = {};
        for (const [day, name] of Object.entries(days)) {
          if (typeof name === "string") out[month][day] = upgradeName(name);
        }
      }
    }
    return out;
  },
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
        if (isObj(v)) out[k] = { add: strList(v.add), remove: strList(v.remove), away: strList(v.away).map(upgradeName) };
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
    days.push({
      key,
      label: `${month}/${d}(${DOW_KO[dow]})`,
      day: d,
      dow: DOW_KO[dow],
      squadKey: hostSquadKeyForDay(d),
    });
  }
  return days;
}

/** Host days for the month currently selected in the host store (optionally filtered by squad). */
export function currentHostDays(squadKey?: HostSquadKey | null): HostDay[] {
  const { year, month } = hostMonthStore.get();
  const all = computeHostDays(
    year,
    month,
    hostSettingsStore.get().skipHolidays,
    yearHolidays(holidayStore.get(), year),
    monthPlan(hostPlanStore.get(), year, month),
  );
  return squadKey ? all.filter((d) => d.squadKey === squadKey) : all;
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
  return {
    year,
    month,
    days,
    holidays,
    settings,
    assign,
    away: plan.away,
    plan,
    customized,
    holidayStatus: statusMap[year],
  };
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

export function clearHostMonth(squadKey?: HostSquadKey | null, squadLabel?: string): ActionResult {
  const { year, month } = hostMonthStore.get();
  const key = monthKey(year, month);
  if (!squadKey) {
    hostMapStore.update((map) => {
      const next = { ...map };
      delete next[key];
      return next;
    });
    return { ok: true, msg: `${year}년 ${month}월 전체 호스트 배정을 비웠어요.` };
  }
  const win = getHostSquadWindow(squadKey);
  hostMapStore.update((map) => {
    const existing = map[key];
    if (!existing) return map;
    const nextMonth: Record<string, string> = {};
    for (const [dateKey, name] of Object.entries(existing)) {
      const dayNum = Number(dateKey.slice(8, 10));
      if (hostSquadKeyForDay(dayNum) !== squadKey) {
        nextMonth[dateKey] = name;
      }
    }
    const next = { ...map };
    if (Object.keys(nextMonth).length > 0) next[key] = nextMonth;
    else delete next[key];
    return next;
  });
  return { ok: true, msg: `${year}년 ${month}월 ${squadLabel ?? win.squadName} 호스트 배정을 비웠어요.` };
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

/** Drop this month's date changes and go back to the default rule (all or one squad window). */
export function resetHostDays(squadKey?: HostSquadKey | null, squadLabel?: string): ActionResult {
  const { year, month } = hostMonthStore.get();
  const before = currentHostDays(squadKey).map((d) => d.key);
  if (!squadKey) {
    updateMonthPlan((p) => ({ ...p, add: [], remove: [] }));
  } else {
    const keepOther = (dateKey: string) => hostSquadKeyForDay(Number(dateKey.slice(8, 10))) !== squadKey;
    updateMonthPlan((p) => ({
      ...p,
      add: p.add.filter(keepOther),
      remove: p.remove.filter(keepOther),
    }));
  }
  const after = new Set(currentHostDays(squadKey).map((d) => d.key));
  before.forEach((k) => {
    if (!after.has(k)) setHostForDay(k, "");
  });
  if (squadKey) {
    const win = getHostSquadWindow(squadKey);
    return {
      ok: true,
      msg: `${year}년 ${month}월 ${squadLabel ?? win.squadName} 날짜를 기본(${win.rangeLabel} 월~목)으로 되돌렸어요.`,
    };
  }
  return {
    ok: true,
    msg: `${year}년 ${month}월 호스트 날짜를 기본(1~10 싱크 · 11~20 플로우 · 21~말일 코어 월~목)으로 되돌렸어요.`,
  };
}

/** Mark or unmark someone as away (skipped) for the current month. */
export function setHostAway(name: string, away: boolean) {
  updateMonthPlan((p) => {
    const rest = p.away.filter((n) => n !== name);
    return { ...p, away: away ? [...rest, name] : rest };
  });
}

export function hostScheduleText(squadKey?: HostSquadKey | null, squadLabel?: string): string {
  const { year, month } = hostMonthStore.get();
  const assign = hostMapStore.get()[monthKey(year, month)] ?? {};
  const titleSuffix = squadKey ? ` (${squadLabel ?? getHostSquadWindow(squadKey).squadName})` : "";
  const lines = [`🏢 ${year}년 ${month}월 오피스 호스트${titleSuffix}`];
  currentHostDays(squadKey).forEach((d) => lines.push(`- ${d.label}: ${assign[d.key] || "미배정"}`));
  return lines.join("\n");
}
