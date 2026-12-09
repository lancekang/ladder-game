"use client";

import { useMemo } from "react";
import { STORAGE_KEYS } from "./constants";
import { createLocalStore, createMemoryStore, useStore } from "./local-store";
import type { ActionResult } from "./roster";

/** Monthly office host window: the 11th–20th, Monday–Thursday only. */
export const HOST_WINDOW = { from: 11, to: 20 } as const;
export const DOW_KO = ["일", "월", "화", "수", "목", "금", "토"] as const;
const HOLIDAY_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type HostRule = "low" | "high";
export interface HostDay {
  key: string; // YYYY-MM-DD
  label: string; // M/D(요일)
  day: number;
  dow: string;
}
export type HostMap = Record<string, Record<string, string>>; // monthKey -> dateKey -> name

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
  rule: HostRule;
  skipHolidays: boolean;
}
export const hostSettingsStore = createLocalStore<HostSettings>(
  STORAGE_KEYS.hostSettings,
  (raw) => ({
    rule: isObj(raw) && raw.rule === "high" ? "high" : "low",
    skipHolidays: !(isObj(raw) && raw.skipHolidays === false),
  }),
  () => ({ rule: "low", skipHolidays: true }),
);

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

export function computeHostDays(
  year: number,
  month: number,
  skipHolidays: boolean,
  holidays: Record<string, string>,
): HostDay[] {
  const days: HostDay[] = [];
  for (let d = HOST_WINDOW.from; d <= HOST_WINDOW.to; d++) {
    const dow = new Date(year, month - 1, d).getDay();
    const key = dateStr(year, month, d);
    if (dow >= 1 && dow <= 4 && (!skipHolidays || !holidays[key])) {
      days.push({ key, label: `${month}/${d}(${DOW_KO[dow]})`, day: d, dow: DOW_KO[dow] });
    }
  }
  return days;
}

/** Host days for the month currently selected in the host store. */
export function currentHostDays(): HostDay[] {
  const { year, month } = hostMonthStore.get();
  return computeHostDays(year, month, hostSettingsStore.get().skipHolidays, yearHolidays(holidayStore.get(), year));
}

export function useHostState() {
  const { year, month } = useStore(hostMonthStore);
  const settings = useStore(hostSettingsStore);
  const holidayCache = useStore(holidayStore);
  const statusMap = useStore(holidayStatusStore);
  const hostMap = useStore(hostMapStore);
  const holidays = useMemo(() => yearHolidays(holidayCache, year), [holidayCache, year]);
  const days = useMemo(
    () => computeHostDays(year, month, settings.skipHolidays, holidays),
    [year, month, settings.skipHolidays, holidays],
  );
  const assign = useMemo(() => {
    const m = hostMap[monthKey(year, month)];
    return isObj(m) ? m : {};
  }, [hostMap, year, month]);
  return { year, month, days, holidays, settings, assign, holidayStatus: statusMap[year] };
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

export function setHostRule(rule: HostRule) {
  hostSettingsStore.update((s) => ({ ...s, rule }));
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

/** Fill every host day of the current month by cycling through `players`. */
export function assignHostsList(players: readonly string[], sourceLabel: string): ActionResult {
  const { year, month } = hostMonthStore.get();
  const days = currentHostDays();
  if (!days.length) return { ok: false, msg: "배정할 근무일이 없습니다." };
  if (!players.length) return { ok: false, msg: "배정할 참가자가 없습니다." };
  const monthMap: Record<string, string> = {};
  days.forEach((d, i) => {
    monthMap[d.key] = players[i % players.length];
  });
  hostMapStore.update((map) => ({ ...map, [monthKey(year, month)]: monthMap }));
  return { ok: true, msg: `${year}년 ${month}월 호스트 ${days.length}일 배정 완료! (${sourceLabel})` };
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
  const lines = [`🏢 ${year}년 ${month}월 오피스 호스트 (${HOST_WINDOW.from}~${HOST_WINDOW.to}일 · 월~목)`];
  currentHostDays().forEach((d) => lines.push(`- ${d.label}: ${assign[d.key] || "미배정"}`));
  return lines.join("\n");
}
