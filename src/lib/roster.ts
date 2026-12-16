"use client";

import { useEffect, useEffectEvent } from "react";
import { DEFAULT_PLAYERS, MAX_NAME_LENGTH, MAX_PLAYERS, MIN_PLAYERS, STORAGE_KEYS, upgradeName } from "./constants";
import { createLocalStore, useStore } from "./local-store";

export type ActionResult = { ok: boolean; msg: string };

function parseRoster(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [...DEFAULT_PLAYERS];
  const clean = [...new Set(raw.map((s) => upgradeName(String(s).trim().slice(0, MAX_NAME_LENGTH))).filter(Boolean))].slice(
    0,
    MAX_PLAYERS,
  );
  return clean.length >= MIN_PLAYERS ? clean : [...DEFAULT_PLAYERS];
}

export const rosterStore = createLocalStore<string[]>(STORAGE_KEYS.roster, parseRoster, () => [...DEFAULT_PLAYERS]);

export function useRoster(): string[] {
  return useStore(rosterStore);
}

/**
 * Runs `onChange` when the roster is changed in another tab. Changes made on
 * this page already go through each game's own handlers (RosterBox onChange).
 */
export function useRosterChangedElsewhere(onChange: () => void) {
  const handle = useEffectEvent(onChange);
  useEffect(() => {
    const listener = (e: StorageEvent) => {
      if (e.key === STORAGE_KEYS.roster || e.key === null) handle();
    };
    window.addEventListener("storage", listener);
    return () => window.removeEventListener("storage", listener);
  }, []);
}

export function isDefaultRoster(list: readonly string[]): boolean {
  return list.length === DEFAULT_PLAYERS.length && DEFAULT_PLAYERS.every((n, i) => list[i] === n);
}

export function addRosterMember(rawName: string): ActionResult {
  const name = String(rawName || "").trim().slice(0, MAX_NAME_LENGTH);
  const roster = rosterStore.get();
  if (!name) return { ok: false, msg: `이름을 1~${MAX_NAME_LENGTH}자로 입력해 주세요.` };
  if (roster.includes(name)) return { ok: false, msg: `'${name}' 님은 이미 참가 중이에요.` };
  if (roster.length >= MAX_PLAYERS) return { ok: false, msg: `참가자는 최대 ${MAX_PLAYERS}명까지 추가할 수 있어요.` };
  rosterStore.set([...roster, name]);
  return { ok: true, msg: `'${name}' 님을 참가자에 추가했어요!` };
}

export function removeRosterMember(name: string): ActionResult {
  const roster = rosterStore.get();
  if (roster.length <= MIN_PLAYERS) return { ok: false, msg: `참가자는 최소 ${MIN_PLAYERS}명 이상이어야 해요.` };
  rosterStore.set(roster.filter((n) => n !== name));
  return { ok: true, msg: `'${name}' 님을 참가자에서 뺐어요.` };
}

export function restoreDefaultRoster(): ActionResult {
  rosterStore.set([...DEFAULT_PLAYERS]);
  return { ok: true, msg: `기본 참가자 ${DEFAULT_PLAYERS.length}명(${DEFAULT_PLAYERS.join("·")})으로 복원했어요.` };
}
