"use client";

import { useEffect, useEffectEvent, useMemo } from "react";
import { toast } from "sonner";
import {
  DEFAULT_PLAYERS,
  DEFAULT_SQUAD_ID,
  DEFAULT_SQUADS,
  MAX_NAME_LENGTH,
  MAX_PLAYERS,
  MAX_ROLE_LENGTH,
  MAX_SQUAD_DESC_LENGTH,
  MAX_SQUAD_MEMBERS,
  MAX_SQUAD_NAME_LENGTH,
  MIN_PLAYERS,
  STORAGE_KEYS,
  type Squad,
  type SquadMember,
  upgradeName,
} from "./constants";
import { createLocalStore, useStore } from "./local-store";

export type ActionResult = { ok: boolean; msg: string };

export const MIXED_SQUAD_ID = "__mixed__";

export interface SquadState {
  activeSquadId: string;
  mixedNames: string[];
  squads: Squad[];
}

export interface MemberWithSquad extends SquadMember {
  squadId: string;
  squadName: string;
}

const isObj = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object";

const cloneSquads = (list: readonly Squad[]): Squad[] =>
  list.map((s) => ({
    id: s.id,
    name: s.name,
    description: s.description ?? "",
    members: s.members.map((m) => ({
      id: m.id,
      name: m.name,
      role: m.role ?? "",
      isLead: Boolean(m.isLead),
    })),
  }));

export const defaultSquadState = (): SquadState => ({
  activeSquadId: DEFAULT_SQUAD_ID,
  mixedNames: [],
  squads: cloneSquads(DEFAULT_SQUADS),
});

const cleanName = (raw: unknown): string => upgradeName(String(raw ?? "").trim().slice(0, MAX_NAME_LENGTH));
const cleanText = (raw: unknown, max: number): string => String(raw ?? "").trim().slice(0, max);

const makeId = (prefix: string) =>
  `${prefix}-${typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10)}`;

export function shortSquadLabel(name: string): string {
  const trimmed = name.trim();
  const stripped = trimmed.replace(/\s*스쿼드$/, "").trim();
  return stripped || trimmed;
}

function parseSquadState(raw: unknown): SquadState {
  if (!isObj(raw) || !Array.isArray(raw.squads)) return defaultSquadState();
  const seenSquadIds = new Set<string>();
  const seenMemberIds = new Set<string>();
  const seenNames = new Set<string>();
  const squads: Squad[] = [];

  for (const item of raw.squads) {
    if (!isObj(item)) continue;
    const name = cleanText(item.name, MAX_SQUAD_NAME_LENGTH);
    if (!name) continue;
    let id = cleanText(item.id, 40) || makeId("sq");
    if (seenSquadIds.has(id) || id === MIXED_SQUAD_ID) id = makeId("sq");
    seenSquadIds.add(id);

    const members: SquadMember[] = [];
    if (Array.isArray(item.members)) {
      for (const m of item.members) {
        if (!isObj(m)) continue;
        const mName = cleanName(m.name);
        if (!mName || seenNames.has(mName)) continue;
        seenNames.add(mName);
        let mId = cleanText(m.id, 60) || makeId("m");
        if (seenMemberIds.has(mId)) mId = makeId("m");
        seenMemberIds.add(mId);
        members.push({
          id: mId,
          name: mName,
          role: cleanText(m.role, MAX_ROLE_LENGTH),
          isLead: Boolean(m.isLead),
        });
        if (members.length >= MAX_SQUAD_MEMBERS) break;
      }
    }

    squads.push({
      id,
      name,
      description: cleanText(item.description, MAX_SQUAD_DESC_LENGTH),
      members,
    });
  }

  if (squads.length === 0) return defaultSquadState();

  const mixedNames = Array.isArray(raw.mixedNames)
    ? [...new Set(raw.mixedNames.map(cleanName).filter((n) => seenNames.has(n)))].slice(0, MAX_PLAYERS)
    : [];

  let activeSquadId = typeof raw.activeSquadId === "string" ? raw.activeSquadId : DEFAULT_SQUAD_ID;
  if (activeSquadId === MIXED_SQUAD_ID) {
    if (mixedNames.length < MIN_PLAYERS) {
      activeSquadId = squads.find((s) => s.members.length >= MIN_PLAYERS)?.id ?? squads[0].id;
    }
  } else {
    const target = squads.find((s) => s.id === activeSquadId);
    if (!target || target.members.length < MIN_PLAYERS) {
      activeSquadId = squads.find((s) => s.members.length >= MIN_PLAYERS)?.id ?? squads[0].id;
    }
  }

  return { activeSquadId, mixedNames, squads };
}

const baseSquadStore = createLocalStore<SquadState>(STORAGE_KEYS.squads, parseSquadState, defaultSquadState);

let legacyChecked = false;
function readLegacyMigration(): SquadState | null {
  if (typeof window === "undefined") return null;
  let existingSquads: string | null = null;
  let legacyRaw: string | null = null;
  try {
    existingSquads = window.localStorage.getItem(STORAGE_KEYS.squads);
    legacyRaw = window.localStorage.getItem(STORAGE_KEYS.roster);
  } catch {
    return null;
  }
  if (existingSquads !== null || legacyRaw === null) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(legacyRaw);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed)) return null;
  const legacyNames = [...new Set(parsed.map(cleanName).filter(Boolean))].slice(0, MAX_PLAYERS);
  if (legacyNames.length < MIN_PLAYERS) return null;

  const defaultSet = new Set<string>(DEFAULT_PLAYERS);
  const matchesFlow =
    legacyNames.length === DEFAULT_PLAYERS.length && legacyNames.every((n) => defaultSet.has(n));
  if (matchesFlow) return null;

  const state = defaultSquadState();
  const knownNames = new Set(state.squads.flatMap((s) => s.members.map((m) => m.name)));
  const customNames = legacyNames.filter((n) => !knownNames.has(n));

  if (customNames.length > 0) {
    state.squads.unshift({
      id: "legacy",
      name: "기존 명단",
      description: "이전 버전에서 사용하던 명단이에요.",
      members: customNames.map((name) => ({ id: makeId("m"), name, role: "" })),
    });
    // If the legacy roster also referenced existing squad members, start in mixed mode so nobody disappears.
    if (legacyNames.length > customNames.length) {
      state.activeSquadId = MIXED_SQUAD_ID;
      state.mixedNames = legacyNames;
    } else {
      state.activeSquadId = "legacy";
    }
  } else {
    state.activeSquadId = MIXED_SQUAD_ID;
    state.mixedNames = legacyNames;
  }
  return state;
}

/**
 * Ensures any pre-squad `lucky-playground-roster-v1` customization is preserved
 * once on the client without risking SSR hydration mismatches.
 */
export function migrateLegacyRosterIfNeeded() {
  if (legacyChecked || typeof window === "undefined") return;
  legacyChecked = true;
  const migrated = readLegacyMigration();
  if (migrated) baseSquadStore.set(migrated);
}

export const squadStore = {
  get: () => baseSquadStore.get(),
  set: (value: SquadState) => {
    legacyChecked = true;
    baseSquadStore.set(value);
  },
  update: (fn: (prev: SquadState) => SquadState) => {
    legacyChecked = true;
    baseSquadStore.update(fn);
  },
  subscribe: baseSquadStore.subscribe,
  getServerSnapshot: baseSquadStore.getServerSnapshot,
};

function activeNamesFromState(state: SquadState): string[] {
  if (state.activeSquadId === MIXED_SQUAD_ID && state.mixedNames.length >= MIN_PLAYERS) {
    return state.mixedNames.slice(0, MAX_PLAYERS);
  }
  const squad =
    state.squads.find((s) => s.id === state.activeSquadId && s.members.length >= MIN_PLAYERS) ??
    state.squads.find((s) => s.members.length >= MIN_PLAYERS) ??
    state.squads[0];
  return (squad?.members ?? []).map((m) => m.name).slice(0, MAX_PLAYERS);
}

function activeSquadFromState(state: SquadState): Squad | null {
  if (state.activeSquadId === MIXED_SQUAD_ID) return null;
  return (
    state.squads.find((s) => s.id === state.activeSquadId) ??
    state.squads.find((s) => s.members.length >= MIN_PLAYERS) ??
    state.squads[0] ??
    null
  );
}

function allMembersFromState(state: SquadState): MemberWithSquad[] {
  return state.squads.flatMap((s) =>
    s.members.map((m) => ({
      ...m,
      squadId: s.id,
      squadName: s.name,
    })),
  );
}

export function getActiveSquadLabel(state: SquadState = squadStore.get()): string {
  if (state.activeSquadId === MIXED_SQUAD_ID) return "직접 조합";
  return activeSquadFromState(state)?.name ?? "참가자";
}

export function getActiveSquadShortLabel(state: SquadState = squadStore.get()): string {
  if (state.activeSquadId === MIXED_SQUAD_ID) return "조합";
  const squad = activeSquadFromState(state);
  return squad ? shortSquadLabel(squad.name) : "참가자";
}

/* ---------------- attendance (today-only exclusion) ---------------- */

const dayKey = () => new Date().toLocaleDateString("sv-SE");
const attendance = createLocalStore(
  "lucky-today-v1",
  (raw) => {
    const data = raw as { day: string; absent: string[] };
    if (!Array.isArray(data?.absent)) throw Error();
    return { day: typeof data.day === "string" ? data.day : "", absent: data.absent.map(cleanName).filter(Boolean) };
  },
  () => ({ day: "", absent: [] as string[] }),
);

function present(all: string[], data: ReturnType<typeof attendance.get>) {
  const names = data.day === dayKey() ? all.filter((n) => !data.absent.includes(n)) : all;
  return names.length >= MIN_PLAYERS ? names : all;
}

export const masterRoster = {
  get: () => activeNamesFromState(squadStore.get()),
};

export const rosterStore = {
  get: () => present(activeNamesFromState(squadStore.get()), attendance.get()),
};

export function useSquadState(): SquadState {
  return useStore(squadStore);
}

export function useSquads(): Squad[] {
  return useStore(squadStore).squads;
}

export function useActiveSquad(): Squad | null {
  const state = useStore(squadStore);
  return useMemo(() => activeSquadFromState(state), [state]);
}

export function useAllMembers(): MemberWithSquad[] {
  const state = useStore(squadStore);
  return useMemo(() => allMembersFromState(state), [state]);
}

export function useMemberMetaMap(): Map<string, MemberWithSquad> {
  const state = useStore(squadStore);
  return useMemo(() => new Map(allMembersFromState(state).map((m) => [m.name, m])), [state]);
}

export function useMasterRoster(): string[] {
  const state = useStore(squadStore);
  return useMemo(() => activeNamesFromState(state), [state]);
}

export function useRoster(): string[] {
  const all = useMasterRoster();
  const day = useStore(attendance);
  return useMemo(() => present(all, day), [all, day]);
}

export function setPresent(names: string[]) {
  if (names.length < MIN_PLAYERS) return;
  const active = activeNamesFromState(squadStore.get());
  const activeSet = new Set(active);
  const current = attendance.get();
  const baseAbsent = current.day === dayKey() ? current.absent.filter((n) => !activeSet.has(n)) : [];
  const nextAbsent = [...new Set([...baseAbsent, ...active.filter((n) => !names.includes(n))])];
  attendance.set({ day: dayKey(), absent: nextAbsent });
}

export function renameAttendanceMember(oldName: string, newName: string) {
  const current = attendance.get();
  if (!current.absent.includes(oldName)) return;
  attendance.set({
    ...current,
    absent: [...new Set(current.absent.map((n) => (n === oldName ? newName : n)))],
  });
}

function commitSquadState(next: SquadState, message: string, undo = true) {
  const prev = squadStore.get();
  squadStore.set(next);
  if (!undo) {
    toast.success(message);
    return;
  }
  toast(message, {
    action: {
      label: "실행 취소",
      onClick: () => {
        if (squadStore.get() === next) {
          squadStore.set(prev);
        } else {
          toast.error("스쿼드 명단이 다시 변경됐어요.");
        }
      },
    },
  });
}

/* ---------------- squad & roster mutations ---------------- */

export function setActiveSquad(squadId: string): ActionResult {
  const state = squadStore.get();
  if (squadId === MIXED_SQUAD_ID) {
    if (state.mixedNames.length < MIN_PLAYERS) {
      return { ok: false, msg: `직접 조합 인원을 ${MIN_PLAYERS}명 이상 먼저 선택해 주세요.` };
    }
    if (state.activeSquadId === MIXED_SQUAD_ID) return { ok: true, msg: "이미 직접 조합을 사용 중이에요." };
    squadStore.set({ ...state, activeSquadId: MIXED_SQUAD_ID });
    return { ok: true, msg: `직접 조합(${state.mixedNames.length}명)으로 바꿨어요.` };
  }
  const squad = state.squads.find((s) => s.id === squadId);
  if (!squad) return { ok: false, msg: "스쿼드를 찾을 수 없어요." };
  if (squad.members.length < MIN_PLAYERS) {
    return { ok: false, msg: `'${squad.name}'에 ${MIN_PLAYERS}명 이상 있어야 게임에 쓸 수 있어요.` };
  }
  if (state.activeSquadId === squadId) return { ok: true, msg: `이미 '${squad.name}'를 사용 중이에요.` };
  squadStore.set({ ...state, activeSquadId: squadId });
  const capped = squad.members.length > MAX_PLAYERS ? ` (게임은 상위 ${MAX_PLAYERS}명 참여)` : "";
  return { ok: true, msg: `'${squad.name}'(${squad.members.length}명)로 바꿨어요.${capped}` };
}

export function setMixedMembers(names: string[]): ActionResult {
  const state = squadStore.get();
  const valid = new Set(allMembersFromState(state).map((m) => m.name));
  const clean = [...new Set(names.filter((n) => valid.has(n)))].slice(0, MAX_PLAYERS);
  if (clean.length < MIN_PLAYERS) {
    return { ok: false, msg: `최소 ${MIN_PLAYERS}명 이상 선택해 주세요.` };
  }
  squadStore.set({ ...state, activeSquadId: MIXED_SQUAD_ID, mixedNames: clean });
  return { ok: true, msg: `직접 조합 ${clean.length}명을 게임 참가자로 적용했어요.` };
}

export function createSquad(input: { name: string; description?: string }): ActionResult & { squadId?: string } {
  const name = cleanText(input.name, MAX_SQUAD_NAME_LENGTH);
  const description = cleanText(input.description, MAX_SQUAD_DESC_LENGTH);
  if (!name) return { ok: false, msg: `스쿼드 이름을 1~${MAX_SQUAD_NAME_LENGTH}자로 입력해 주세요.` };
  const state = squadStore.get();
  if (state.squads.some((s) => s.name === name)) {
    return { ok: false, msg: `'${name}' 스쿼드가 이미 있어요.` };
  }
  const squadId = makeId("sq");
  const next: SquadState = {
    ...state,
    squads: [...state.squads, { id: squadId, name, description, members: [] }],
  };
  commitSquadState(next, `'${name}' 스쿼드를 만들었어요.`);
  return { ok: true, msg: `'${name}' 스쿼드를 만들었어요.`, squadId };
}

export function updateSquad(squadId: string, patch: { name?: string; description?: string }): ActionResult {
  const state = squadStore.get();
  const target = state.squads.find((s) => s.id === squadId);
  if (!target) return { ok: false, msg: "스쿼드를 찾을 수 없어요." };
  const name = patch.name !== undefined ? cleanText(patch.name, MAX_SQUAD_NAME_LENGTH) : target.name;
  const description =
    patch.description !== undefined ? cleanText(patch.description, MAX_SQUAD_DESC_LENGTH) : (target.description ?? "");
  if (!name) return { ok: false, msg: `스쿼드 이름을 1~${MAX_SQUAD_NAME_LENGTH}자로 입력해 주세요.` };
  if (state.squads.some((s) => s.id !== squadId && s.name === name)) {
    return { ok: false, msg: `'${name}' 스쿼드가 이미 있어요.` };
  }
  const next: SquadState = {
    ...state,
    squads: state.squads.map((s) => (s.id === squadId ? { ...s, name, description } : s)),
  };
  commitSquadState(next, `'${name}' 스쿼드 정보를 수정했어요.`);
  return { ok: true, msg: `'${name}' 스쿼드 정보를 수정했어요.` };
}

export function deleteSquad(squadId: string): ActionResult {
  const state = squadStore.get();
  if (state.squads.length <= 1) {
    return { ok: false, msg: "최소 1개의 스쿼드는 남겨 두어야 해요." };
  }
  const target = state.squads.find((s) => s.id === squadId);
  if (!target) return { ok: false, msg: "스쿼드를 찾을 수 없어요." };
  const remaining = state.squads.filter((s) => s.id !== squadId);
  const removedNames = new Set(target.members.map((m) => m.name));
  const mixedNames = state.mixedNames.filter((n) => !removedNames.has(n));
  let activeSquadId = state.activeSquadId;
  if (activeSquadId === squadId || (activeSquadId === MIXED_SQUAD_ID && mixedNames.length < MIN_PLAYERS)) {
    activeSquadId = remaining.find((s) => s.members.length >= MIN_PLAYERS)?.id ?? remaining[0].id;
  }
  const next: SquadState = { ...state, activeSquadId, mixedNames, squads: remaining };
  commitSquadState(next, `'${target.name}' 스쿼드를 삭제했어요.`);
  return { ok: true, msg: `'${target.name}' 스쿼드를 삭제했어요.` };
}

export function restoreDefaultSquads(): ActionResult {
  const prev = squadStore.get();
  const next = defaultSquadState();
  squadStore.set(next);
  toast("기본 스쿼드 3개(15명)로 복원했어요.", {
    action: {
      label: "실행 취소",
      onClick: () => {
        if (squadStore.get() === next) squadStore.set(prev);
        else toast.error("스쿼드 명단이 다시 변경됐어요.");
      },
    },
  });
  return { ok: true, msg: "기본 스쿼드 3개(15명)로 복원했어요." };
}

/* ---------------- member CRUD ---------------- */

export function createMember(input: {
  squadId: string;
  name: string;
  role?: string;
  isLead?: boolean;
}): ActionResult & { memberId?: string } {
  const name = cleanName(input.name);
  const role = cleanText(input.role, MAX_ROLE_LENGTH);
  if (!name) return { ok: false, msg: `이름을 1~${MAX_NAME_LENGTH}자로 입력해 주세요.` };
  const state = squadStore.get();
  const target = state.squads.find((s) => s.id === input.squadId);
  if (!target) return { ok: false, msg: "소속 스쿼드를 찾을 수 없어요." };
  if (target.members.length >= MAX_SQUAD_MEMBERS) {
    return { ok: false, msg: `한 스쿼드는 최대 ${MAX_SQUAD_MEMBERS}명까지 등록할 수 있어요.` };
  }
  const existing = allMembersFromState(state).find((m) => m.name === name);
  if (existing) {
    return {
      ok: false,
      msg: `'${name}' 님은 이미 '${existing.squadName}'에 등록돼 있어요.`,
    };
  }
  const memberId = makeId("m");
  const next: SquadState = {
    ...state,
    squads: state.squads.map((s) =>
      s.id === input.squadId
        ? { ...s, members: [...s.members, { id: memberId, name, role, isLead: Boolean(input.isLead) }] }
        : s,
    ),
  };
  commitSquadState(next, `'${name}' 님을 '${target.name}'에 추가했어요.`);
  return { ok: true, msg: `'${name}' 님을 '${target.name}'에 추가했어요.`, memberId };
}

export function updateMember(
  memberId: string,
  patch: { name?: string; role?: string; isLead?: boolean; squadId?: string },
): ActionResult & { oldName?: string; newName?: string } {
  const state = squadStore.get();
  const found = allMembersFromState(state).find((m) => m.id === memberId);
  if (!found) return { ok: false, msg: "멤버를 찾을 수 없어요." };

  const newName = patch.name !== undefined ? cleanName(patch.name) : found.name;
  const newRole = patch.role !== undefined ? cleanText(patch.role, MAX_ROLE_LENGTH) : (found.role ?? "");
  const newLead = patch.isLead !== undefined ? Boolean(patch.isLead) : Boolean(found.isLead);
  const targetSquadId = patch.squadId ?? found.squadId;

  if (!newName) return { ok: false, msg: `이름을 1~${MAX_NAME_LENGTH}자로 입력해 주세요.` };
  const targetSquad = state.squads.find((s) => s.id === targetSquadId);
  if (!targetSquad) return { ok: false, msg: "이동할 스쿼드를 찾을 수 없어요." };

  const dup = allMembersFromState(state).find((m) => m.id !== memberId && m.name === newName);
  if (dup) {
    return { ok: false, msg: `'${newName}' 님은 이미 '${dup.squadName}'에 등록돼 있어요.` };
  }

  const moving = targetSquadId !== found.squadId;
  if (moving && targetSquad.members.length >= MAX_SQUAD_MEMBERS) {
    return { ok: false, msg: `'${targetSquad.name}'는 최대 ${MAX_SQUAD_MEMBERS}명까지 등록할 수 있어요.` };
  }

  const updatedMember: SquadMember = { id: found.id, name: newName, role: newRole, isLead: newLead };

  const squads = state.squads.map((s) => {
    if (s.id === found.squadId && moving) {
      return { ...s, members: s.members.filter((m) => m.id !== memberId) };
    }
    if (s.id === targetSquadId && moving) {
      return { ...s, members: [...s.members, updatedMember] };
    }
    if (s.id === found.squadId && !moving) {
      return { ...s, members: s.members.map((m) => (m.id === memberId ? updatedMember : m)) };
    }
    return s;
  });

  const mixedNames = state.mixedNames.map((n) => (n === found.name ? newName : n));
  let activeSquadId = state.activeSquadId;
  const activeSquad = squads.find((s) => s.id === activeSquadId);
  if (activeSquadId !== MIXED_SQUAD_ID && (!activeSquad || activeSquad.members.length < MIN_PLAYERS)) {
    activeSquadId = squads.find((s) => s.members.length >= MIN_PLAYERS)?.id ?? squads[0].id;
  }

  const next: SquadState = { activeSquadId, mixedNames, squads };
  const label = moving
    ? `'${newName}' 님을 '${targetSquad.name}'로 이동했어요.`
    : `'${newName}' 님 정보를 수정했어요.`;
  commitSquadState(next, label, false);
  return { ok: true, msg: label, oldName: found.name, newName };
}

export function deleteMemberById(memberId: string): ActionResult {
  const state = squadStore.get();
  const found = allMembersFromState(state).find((m) => m.id === memberId);
  if (!found) return { ok: false, msg: "멤버를 찾을 수 없어요." };
  const allCount = allMembersFromState(state).length;
  if (allCount <= MIN_PLAYERS) {
    return { ok: false, msg: `전체 멤버는 최소 ${MIN_PLAYERS}명 이상이어야 해요.` };
  }
  const squads = state.squads.map((s) =>
    s.id === found.squadId ? { ...s, members: s.members.filter((m) => m.id !== memberId) } : s,
  );
  const mixedNames = state.mixedNames.filter((n) => n !== found.name);
  let activeSquadId = state.activeSquadId;
  if (activeSquadId === MIXED_SQUAD_ID && mixedNames.length < MIN_PLAYERS) {
    activeSquadId = squads.find((s) => s.members.length >= MIN_PLAYERS)?.id ?? squads[0].id;
  } else if (activeSquadId === found.squadId) {
    const remainingActive = squads.find((s) => s.id === activeSquadId)?.members.length ?? 0;
    if (remainingActive < MIN_PLAYERS) {
      activeSquadId = squads.find((s) => s.members.length >= MIN_PLAYERS)?.id ?? squads[0].id;
    }
  }
  const next: SquadState = { activeSquadId, mixedNames, squads };
  commitSquadState(next, `'${found.name}' 님을 '${found.squadName}'에서 삭제했어요.`);
  return { ok: true, msg: `'${found.name}' 님을 삭제했어요.` };
}

/* ---------------- backward-compatible roster helpers ---------------- */

/**
 * Runs `onChange` when the squad/roster changes in another tab.
 */
export function useRosterChangedElsewhere(onChange: () => void) {
  const handle = useEffectEvent(onChange);
  useEffect(() => {
    const listener = (e: StorageEvent) => {
      if (e.key === STORAGE_KEYS.squads || e.key === STORAGE_KEYS.roster || e.key === null) handle();
    };
    window.addEventListener("storage", listener);
    return () => window.removeEventListener("storage", listener);
  }, []);
}

export function getActiveDefaultPlayers(): string[] {
  const state = squadStore.get();
  const def = DEFAULT_SQUADS.find((s) => s.id === state.activeSquadId);
  return def ? def.members.map((m) => m.name) : [...DEFAULT_PLAYERS];
}

export function isDefaultRoster(list: readonly string[]): boolean {
  const def = getActiveDefaultPlayers();
  return list.length === def.length && def.every((n, i) => list[i] === n);
}

export function isDefaultSquads(squads: readonly Squad[]): boolean {
  if (squads.length !== DEFAULT_SQUADS.length) return false;
  return DEFAULT_SQUADS.every((def, i) => {
    const cur = squads[i];
    if (!cur || cur.id !== def.id || cur.name !== def.name || (cur.description ?? "") !== (def.description ?? "")) {
      return false;
    }
    if (cur.members.length !== def.members.length) return false;
    return def.members.every((dm, j) => {
      const cm = cur.members[j];
      return cm && cm.name === dm.name && (cm.role ?? "") === (dm.role ?? "") && Boolean(cm.isLead) === Boolean(dm.isLead);
    });
  });
}

export function deleteMember(name: string) {
  const found = allMembersFromState(squadStore.get()).find((m) => m.name === name);
  if (!found) return;
  const active = activeNamesFromState(squadStore.get());
  if (active.length <= MIN_PLAYERS && squadStore.get().activeSquadId === found.squadId) {
    toast.error(`참가자는 최소 ${MIN_PLAYERS}명 이상이어야 해요.`);
    return;
  }
  const r = deleteMemberById(found.id);
  if (!r.ok) toast.error(r.msg);
}

export function addRosterMember(rawName: string): ActionResult {
  const name = cleanName(rawName);
  const state = squadStore.get();
  const roster = rosterStore.get();
  const active = activeNamesFromState(state);
  if (!name) return { ok: false, msg: `이름을 1~${MAX_NAME_LENGTH}자로 입력해 주세요.` };

  if (active.includes(name) && !roster.includes(name)) {
    setPresent([...roster, name]);
    return { ok: true, msg: `'${name}' 님을 오늘의 참가자에 다시 넣었어요.` };
  }
  if (roster.includes(name)) return { ok: false, msg: `'${name}' 님은 이미 참가 중이에요.` };

  if (state.activeSquadId === MIXED_SQUAD_ID) {
    if (state.mixedNames.length >= MAX_PLAYERS) {
      return { ok: false, msg: `참가자는 최대 ${MAX_PLAYERS}명까지 추가할 수 있어요.` };
    }
    const existing = allMembersFromState(state).find((m) => m.name === name);
    if (existing) {
      const next = { ...state, mixedNames: [...state.mixedNames, name] };
      commitSquadState(next, `'${name}' 님을 직접 조합에 넣었어요.`);
      return { ok: true, msg: `'${name}' 님을 직접 조합에 넣었어요.` };
    }
    const targetSquad = state.squads[0];
    if (!targetSquad) return { ok: false, msg: "먼저 스쿼드를 만들어 주세요." };
    const memberId = makeId("m");
    const next: SquadState = {
      ...state,
      mixedNames: [...new Set([...state.mixedNames, name])].slice(0, MAX_PLAYERS),
      squads: state.squads.map((s) =>
        s.id === targetSquad.id
          ? { ...s, members: [...s.members, { id: memberId, name, role: "", isLead: false }] }
          : s,
      ),
    };
    commitSquadState(next, `'${name}' 님을 '${targetSquad.name}'와 직접 조합에 추가했어요!`);
    return { ok: true, msg: `'${name}' 님을 '${targetSquad.name}'와 직접 조합에 추가했어요!` };
  }

  const activeSquad = activeSquadFromState(state);
  if (!activeSquad) return { ok: false, msg: "선택된 스쿼드가 없어요." };
  if (activeSquad.members.length >= MAX_PLAYERS) {
    return { ok: false, msg: `게임 참가자는 최대 ${MAX_PLAYERS}명까지 추가할 수 있어요.` };
  }
  const existing = allMembersFromState(state).find((m) => m.name === name);
  if (existing) {
    return { ok: false, msg: `'${name}' 님은 이미 '${existing.squadName}' 소속이에요. 스쿼드 관리에서 이동하거나 섞어 뽑기를 이용해 주세요.` };
  }
  const created = createMember({ squadId: activeSquad.id, name });
  return created.ok ? { ok: true, msg: `'${name}' 님을 '${activeSquad.name}'에 추가했어요!` } : created;
}

export function removeRosterMember(name: string): ActionResult {
  const roster = rosterStore.get();
  if (roster.length <= MIN_PLAYERS) return { ok: false, msg: `참가자는 최소 ${MIN_PLAYERS}명 이상이어야 해요.` };
  setPresent(roster.filter((n) => n !== name));
  return { ok: true, msg: `'${name}' 님을 오늘만 제외했어요.` };
}

export function restoreDefaultRoster(): ActionResult {
  const state = squadStore.get();
  const def = DEFAULT_SQUADS.find((s) => s.id === state.activeSquadId);
  if (!def) return restoreDefaultSquads();
  const takenElsewhere = new Set(
    state.squads.filter((s) => s.id !== def.id).flatMap((s) => s.members.map((m) => m.name)),
  );
  const conflict = def.members.find((m) => takenElsewhere.has(m.name));
  if (conflict) {
    return { ok: false, msg: `'${conflict.name}' 님이 다른 스쿼드에 있어 전체 기본 복원을 이용해 주세요.` };
  }
  const next: SquadState = {
    ...state,
    squads: state.squads.map((s) =>
      s.id === def.id ? cloneSquads([def])[0] : s,
    ),
  };
  commitSquadState(next, `'${def.name}' 기본 멤버(${def.members.length}명)로 복원했어요.`);
  return { ok: true, msg: `'${def.name}' 기본 멤버(${def.members.length}명)로 복원했어요.` };
}
