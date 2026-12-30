"use client";

import { useEffect, useEffectEvent, useMemo } from "react";
import { toast } from "sonner";
import { authStore, canCurrentUserManageSquad, isCurrentUserMaster, onAuthProfileChange, refreshAuthProfile } from "./auth";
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
import { createLocalStore, createMemoryStore, useStore } from "./local-store";
import { getSupabaseClient, normalizeDfluidEmail } from "./supabase";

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

interface SquadSelection {
  activeSquadId: string;
  mixedNames: string[];
}

interface ServerSquadStoreState {
  status: "idle" | "loading" | "ready" | "error";
  squads: Squad[];
  error?: string;
}

const isObj = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object";

const cloneSquads = (list: readonly Squad[]): Squad[] =>
  list.map((s) => ({
    id: s.id,
    slug: s.slug,
    name: s.name,
    description: s.description ?? "",
    leaderEmails: s.leaderEmails ? [...s.leaderEmails] : [],
    members: s.members.map((m) => ({
      id: m.id,
      name: m.name,
      email: m.email,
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

function parseGuestSquadState(raw: unknown): SquadState {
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

const guestSquadStore = createLocalStore<SquadState>(
  STORAGE_KEYS.squads,
  parseGuestSquadState,
  defaultSquadState,
);

const selectionStore = createLocalStore<SquadSelection>(
  STORAGE_KEYS.squadSelection,
  (raw) => {
    if (!isObj(raw)) return { activeSquadId: "", mixedNames: [] };
    return {
      activeSquadId: typeof raw.activeSquadId === "string" ? raw.activeSquadId : "",
      mixedNames: Array.isArray(raw.mixedNames)
        ? [...new Set(raw.mixedNames.map(cleanName).filter(Boolean))].slice(0, MAX_PLAYERS)
        : [],
    };
  },
  () => ({ activeSquadId: "", mixedNames: [] }),
);

const serverSquadStore = createMemoryStore<ServerSquadStoreState>(() => ({
  status: "idle",
  squads: [],
}));

export function useServerSquadStatus() {
  return useStore(serverSquadStore);
}

/** Purges legacy localStorage key that previously stored hardcoded employee names on unauthenticated browsers. */
export function migrateLegacyRosterIfNeeded() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem("lucky-playground-squads-v1");
  } catch {
    /* ignore storage restrictions */
  }
}

/* ---------------- Server Squad Loading & Sync ---------------- */

interface DbSquadRow {
  id: string;
  slug: string | null;
  name: string;
  description: string;
  sort_order: number;
}

interface DbMemberRow {
  id: string;
  squad_id: string;
  name: string;
  email: string | null;
  role_title: string;
  is_lead: boolean;
  sort_order: number;
}

interface DbLeaderRow {
  squad_id: string;
  email: string;
}

let fetchGen = 0;

export async function loadServerSquads(): Promise<Squad[]> {
  const supabase = getSupabaseClient();
  const auth = authStore.get();
  if (!supabase || auth.status !== "authenticated" || !auth.profile) {
    serverSquadStore.set({ status: "idle", squads: [] });
    return [];
  }

  const gen = ++fetchGen;
  serverSquadStore.update((prev) => ({ ...prev, status: "loading", error: undefined }));

  const [squadsRes, membersRes, leadersRes] = await Promise.all([
    supabase.from("squads").select("id, slug, name, description, sort_order").order("sort_order", { ascending: true }).order("created_at", { ascending: true }),
    supabase.from("squad_members").select("id, squad_id, name, email, role_title, is_lead, sort_order").order("sort_order", { ascending: true }).order("created_at", { ascending: true }),
    supabase.from("squad_leaders").select("squad_id, email").order("created_at", { ascending: true }),
  ]);

  if (gen !== fetchGen) return serverSquadStore.get().squads;

  if (squadsRes.error || membersRes.error) {
    const errMsg = squadsRes.error?.message || membersRes.error?.message || "스쿼드 정보를 불러오지 못했어요.";
    serverSquadStore.update((prev) => ({ ...prev, status: "error", error: errMsg }));
    return serverSquadStore.get().squads;
  }

  const membersBySquad = new Map<string, SquadMember[]>();
  for (const m of (membersRes.data ?? []) as DbMemberRow[]) {
    const list = membersBySquad.get(m.squad_id) ?? [];
    list.push({
      id: m.id,
      name: m.name,
      email: m.email ?? undefined,
      role: m.role_title ?? "",
      isLead: Boolean(m.is_lead),
    });
    membersBySquad.set(m.squad_id, list);
  }

  const leadersBySquad = new Map<string, string[]>();
  if (!leadersRes.error && leadersRes.data) {
    for (const l of leadersRes.data as DbLeaderRow[]) {
      const list = leadersBySquad.get(l.squad_id) ?? [];
      list.push(l.email);
      leadersBySquad.set(l.squad_id, list);
    }
  }

  const squads: Squad[] = ((squadsRes.data ?? []) as DbSquadRow[]).map((s) => ({
    id: s.id,
    slug: s.slug ?? undefined,
    name: s.name,
    description: s.description ?? "",
    leaderEmails: leadersBySquad.get(s.id) ?? [],
    members: membersBySquad.get(s.id) ?? [],
  }));

  serverSquadStore.set({ status: "ready", squads });

  // Default active squad to the logged-in user's own squad if no valid selection exists yet.
  const mySquadId = authStore.get().profile?.squadId;
  if (mySquadId && squads.some((s) => s.id === mySquadId)) {
    const curSel = selectionStore.get();
    if (!curSel.activeSquadId || (curSel.activeSquadId !== MIXED_SQUAD_ID && !squads.some((s) => s.id === curSel.activeSquadId))) {
      selectionStore.set({ ...curSel, activeSquadId: mySquadId });
    }
  }

  return squads;
}

let syncBound = false;
export function bindServerSquadSync() {
  if (syncBound || typeof window === "undefined") return;
  syncBound = true;
  onAuthProfileChange((profile) => {
    if (!profile) {
      fetchGen++;
      serverSquadStore.set({ status: "idle", squads: [] });
      return;
    }
    void loadServerSquads();
  });
  if (authStore.get().status === "authenticated") {
    void loadServerSquads();
  }
}

/* ---------------- Unified Effective SquadState ---------------- */

function resolveEffectiveSquadState(
  isAuthenticated: boolean,
  userSquadId: string | null,
  server: ServerSquadStoreState,
  selection: SquadSelection,
  guest: SquadState,
): SquadState {
  if (!isAuthenticated || server.squads.length === 0) {
    return guest;
  }

  const squads = server.squads;
  const knownNames = new Set(squads.flatMap((s) => s.members.map((m) => m.name)));
  const mixedNames = selection.mixedNames.filter((n) => knownNames.has(n)).slice(0, MAX_PLAYERS);

  let activeSquadId = selection.activeSquadId;
  if (activeSquadId === MIXED_SQUAD_ID) {
    if (mixedNames.length < MIN_PLAYERS) {
      activeSquadId =
        (userSquadId && squads.find((s) => s.id === userSquadId && s.members.length >= MIN_PLAYERS)?.id) ||
        squads.find((s) => s.members.length >= MIN_PLAYERS)?.id ||
        squads[0].id;
    }
  } else {
    const found = squads.find((s) => s.id === activeSquadId);
    if (!found || found.members.length < MIN_PLAYERS) {
      activeSquadId =
        (userSquadId && squads.find((s) => s.id === userSquadId && s.members.length >= MIN_PLAYERS)?.id) ||
        squads.find((s) => s.members.length >= MIN_PLAYERS)?.id ||
        squads[0].id;
    }
  }

  return { activeSquadId, mixedNames, squads };
}

function getEffectiveSquadState(): SquadState {
  const auth = authStore.get();
  const isAuth = auth.status === "authenticated" && Boolean(auth.profile);
  return resolveEffectiveSquadState(
    isAuth,
    auth.profile?.squadId ?? null,
    serverSquadStore.get(),
    selectionStore.get(),
    guestSquadStore.get(),
  );
}

export const squadStore = {
  get: getEffectiveSquadState,
  set: guestSquadStore.set,
  update: guestSquadStore.update,
  subscribe(listener: () => void) {
    const u1 = authStore.subscribe(listener);
    const u2 = serverSquadStore.subscribe(listener);
    const u3 = selectionStore.subscribe(listener);
    const u4 = guestSquadStore.subscribe(listener);
    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  },
  getServerSnapshot: guestSquadStore.getServerSnapshot,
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

/* ---------------- attendance & today-only temporary guests ---------------- */

interface AttendanceData {
  day: string;
  absent: string[];
  guests: string[];
}

const dayKey = () => new Date().toLocaleDateString("sv-SE");
const attendance = createLocalStore<AttendanceData>(
  "lucky-today-v1",
  (raw) => {
    const data = raw as Partial<AttendanceData>;
    if (!Array.isArray(data?.absent)) throw Error();
    return {
      day: typeof data.day === "string" ? data.day : "",
      absent: data.absent.map(cleanName).filter(Boolean),
      guests: Array.isArray(data.guests) ? [...new Set(data.guests.map(cleanName).filter(Boolean))] : [],
    };
  },
  () => ({ day: "", absent: [], guests: [] }),
);

function present(all: string[], data: AttendanceData) {
  const isTodayData = data.day === dayKey();
  const base = isTodayData ? all.filter((n) => !data.absent.includes(n)) : all;
  const guests = isTodayData ? data.guests.filter((g) => !all.includes(g) && !data.absent.includes(g)) : [];
  const combined = [...base, ...guests].slice(0, MAX_PLAYERS);
  return combined.length >= MIN_PLAYERS ? combined : all;
}

export const masterRoster = {
  get: () => activeNamesFromState(squadStore.get()),
};

export const rosterStore = {
  get: () => present(activeNamesFromState(squadStore.get()), attendance.get()),
};

export function useSquadState(): SquadState {
  const auth = useStore(authStore);
  const server = useStore(serverSquadStore);
  const selection = useStore(selectionStore);
  const guest = useStore(guestSquadStore);
  const isAuth = auth.status === "authenticated" && Boolean(auth.profile);
  const userSquadId = auth.profile?.squadId ?? null;

  return useMemo(
    () => resolveEffectiveSquadState(isAuth, userSquadId, server, selection, guest),
    [isAuth, userSquadId, server, selection, guest],
  );
}

export function useSquads(): Squad[] {
  return useSquadState().squads;
}

export function useActiveSquad(): Squad | null {
  const state = useSquadState();
  return useMemo(() => activeSquadFromState(state), [state]);
}

export function useAllMembers(): MemberWithSquad[] {
  const state = useSquadState();
  return useMemo(() => allMembersFromState(state), [state]);
}

export function useMemberMetaMap(): Map<string, MemberWithSquad> {
  const state = useSquadState();
  return useMemo(() => new Map(allMembersFromState(state).map((m) => [m.name, m])), [state]);
}

export function useMasterRoster(): string[] {
  const state = useSquadState();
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
  const isTodayData = current.day === dayKey();
  const baseAbsent = isTodayData ? current.absent.filter((n) => !activeSet.has(n)) : [];
  const nextAbsent = [...new Set([...baseAbsent, ...active.filter((n) => !names.includes(n))])];
  const currentGuests = isTodayData ? current.guests : [];
  const nextGuests = currentGuests.filter((g) => names.includes(g));
  attendance.set({ day: dayKey(), absent: nextAbsent, guests: nextGuests });
}

export function renameAttendanceMember(oldName: string, newName: string) {
  const current = attendance.get();
  if (!current.absent.includes(oldName) && !current.guests.includes(oldName)) return;
  attendance.set({
    ...current,
    absent: [...new Set(current.absent.map((n) => (n === oldName ? newName : n)))],
    guests: [...new Set(current.guests.map((n) => (n === oldName ? newName : n)))],
  });
}

/* ---------------- Local Squad Switching & Mixed Lineup ---------------- */

function usingServerSquads(): boolean {
  const auth = authStore.get();
  return auth.status === "authenticated" && Boolean(auth.profile) && serverSquadStore.get().squads.length > 0;
}

export function setActiveSquad(squadId: string): ActionResult {
  const state = squadStore.get();
  if (squadId === MIXED_SQUAD_ID) {
    if (state.mixedNames.length < MIN_PLAYERS) {
      return { ok: false, msg: `직접 조합 인원을 ${MIN_PLAYERS}명 이상 먼저 선택해 주세요.` };
    }
    if (state.activeSquadId === MIXED_SQUAD_ID) return { ok: true, msg: "이미 직접 조합을 사용 중이에요." };
    if (usingServerSquads()) {
      selectionStore.update((s) => ({ ...s, activeSquadId: MIXED_SQUAD_ID }));
    } else {
      guestSquadStore.set({ ...state, activeSquadId: MIXED_SQUAD_ID });
    }
    return { ok: true, msg: `직접 조합(${state.mixedNames.length}명)으로 바꿨어요.` };
  }
  const squad = state.squads.find((s) => s.id === squadId);
  if (!squad) return { ok: false, msg: "스쿼드를 찾을 수 없어요." };
  if (squad.members.length < MIN_PLAYERS) {
    return { ok: false, msg: `'${squad.name}'에 ${MIN_PLAYERS}명 이상 있어야 게임에 쓸 수 있어요.` };
  }
  if (state.activeSquadId === squadId) return { ok: true, msg: `이미 '${squad.name}'를 사용 중이에요.` };
  if (usingServerSquads()) {
    selectionStore.update((s) => ({ ...s, activeSquadId: squadId }));
  } else {
    guestSquadStore.set({ ...state, activeSquadId: squadId });
  }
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
  if (usingServerSquads()) {
    selectionStore.set({ activeSquadId: MIXED_SQUAD_ID, mixedNames: clean });
  } else {
    guestSquadStore.set({ ...state, activeSquadId: MIXED_SQUAD_ID, mixedNames: clean });
  }
  return { ok: true, msg: `직접 조합 ${clean.length}명을 게임 참가자로 적용했어요.` };
}

/* ---------------- Inline Game Roster Adjustments (Temporary Today-Only when Authenticated) ---------------- */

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
  if (roster.length >= MAX_PLAYERS) {
    return { ok: false, msg: `게임 참가자는 최대 ${MAX_PLAYERS}명까지 참여할 수 있어요.` };
  }

  // When authenticated, inline game additions never mutate the official server DB:
  // they add a today-only temporary guest chip on this browser.
  if (usingServerSquads()) {
    const cur = attendance.get();
    const isTodayData = cur.day === dayKey();
    const guests = isTodayData ? cur.guests : [];
    const absent = isTodayData ? cur.absent.filter((n) => n !== name) : [];
    attendance.set({
      day: dayKey(),
      absent,
      guests: [...new Set([...guests, name])],
    });
    return { ok: true, msg: `'${name}' 님을 오늘 게임 임시 참가자로 추가했어요. (공식 스쿼드 DB는 유지)` };
  }

  // Guest browser mode: edit local guest squad directly.
  const targetSquad = activeSquadFromState(state) ?? state.squads[0];
  if (!targetSquad) return { ok: false, msg: "선택된 명단이 없어요." };
  const memberId = makeId("m");
  guestSquadStore.update((prev) => ({
    ...prev,
    squads: prev.squads.map((s) =>
      s.id === targetSquad.id
        ? { ...s, members: [...s.members, { id: memberId, name, role: "", isLead: false }] }
        : s,
    ),
  }));
  return { ok: true, msg: `'${name}' 님을 참가자 목록에 추가했어요!` };
}

export function removeRosterMember(name: string): ActionResult {
  const roster = rosterStore.get();
  if (roster.length <= MIN_PLAYERS) return { ok: false, msg: `참가자는 최소 ${MIN_PLAYERS}명 이상이어야 해요.` };
  setPresent(roster.filter((n) => n !== name));
  return { ok: true, msg: `'${name}' 님을 오늘만 제외했어요.` };
}

export function restoreDefaultRoster(): ActionResult {
  if (usingServerSquads()) {
    attendance.set({ day: dayKey(), absent: [], guests: [] });
    return { ok: true, msg: "오늘의 임시 제외·게스트를 초기화하고 공식 스쿼드 전원 명단으로 되돌렸어요." };
  }
  guestSquadStore.set(defaultSquadState());
  attendance.set({ day: dayKey(), absent: [], guests: [] });
  return { ok: true, msg: `기본 참가자(${DEFAULT_PLAYERS.length}명)로 복원했어요.` };
}

export function getActiveDefaultPlayers(): string[] {
  if (usingServerSquads()) {
    return activeNamesFromState(squadStore.get());
  }
  return [...DEFAULT_PLAYERS];
}

export function isDefaultRoster(list: readonly string[]): boolean {
  if (usingServerSquads()) {
    const cur = attendance.get();
    if (cur.day !== dayKey()) return true;
    return cur.absent.length === 0 && cur.guests.length === 0;
  }
  const def = getActiveDefaultPlayers();
  return list.length === def.length && def.every((n, i) => list[i] === n);
}

/* ---------------- Server Squad & Member CRUD (Leader / Master Protected) ---------------- */

function translateDbError(code: string | undefined, message: string): string {
  if (code === "23505") {
    if (message.includes("email")) return "이미 다른 멤버에게 등록된 @dfluid.kr 이메일이에요.";
    if (message.includes("squads_name")) return "같은 이름의 스쿼드가 이미 있어요.";
    return "이미 다른 스쿼드에 등록된 이름이에요.";
  }
  if (code === "42501") {
    return message && !message.toLowerCase().includes("row-level security")
      ? message
      : "이 작업을 수행할 권한이 없어요. (담당 스쿼드 리더 또는 마스터 권한 필요)";
  }
  return message || "요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.";
}

export async function createServerSquad(input: {
  name: string;
  description?: string;
}): Promise<ActionResult> {
  if (!isCurrentUserMaster()) {
    return { ok: false, msg: "새 스쿼드 생성은 마스터만 할 수 있어요." };
  }
  const supabase = getSupabaseClient();
  if (!supabase) return { ok: false, msg: "서버 연결을 확인할 수 없어요." };

  const name = cleanText(input.name, MAX_SQUAD_NAME_LENGTH);
  const description = cleanText(input.description, MAX_SQUAD_DESC_LENGTH);
  if (!name) return { ok: false, msg: `스쿼드 이름을 1~${MAX_SQUAD_NAME_LENGTH}자로 입력해 주세요.` };

  const maxSort = serverSquadStore.get().squads.length + 1;
  const { error } = await supabase.from("squads").insert({ name, description, sort_order: maxSort });
  if (error) return { ok: false, msg: translateDbError(error.code, error.message) };

  await loadServerSquads();
  toast.success(`'${name}' 스쿼드를 만들었어요.`);
  return { ok: true, msg: `'${name}' 스쿼드를 만들었어요.` };
}

export async function updateServerSquad(
  squadId: string,
  patch: { name?: string; description?: string },
): Promise<ActionResult> {
  if (!canCurrentUserManageSquad(squadId)) {
    return { ok: false, msg: "담당 스쿼드 리더 또는 마스터만 수정할 수 있어요." };
  }
  const supabase = getSupabaseClient();
  if (!supabase) return { ok: false, msg: "서버 연결을 확인할 수 없어요." };

  const target = serverSquadStore.get().squads.find((s) => s.id === squadId);
  if (!target) return { ok: false, msg: "스쿼드를 찾을 수 없어요." };

  const isMaster = isCurrentUserMaster();
  const name = isMaster && patch.name !== undefined ? cleanText(patch.name, MAX_SQUAD_NAME_LENGTH) : target.name;
  const description =
    patch.description !== undefined ? cleanText(patch.description, MAX_SQUAD_DESC_LENGTH) : (target.description ?? "");

  if (!name) return { ok: false, msg: `스쿼드 이름을 1~${MAX_SQUAD_NAME_LENGTH}자로 입력해 주세요.` };

  const updatePayload = isMaster ? { name, description } : { description };
  const { error } = await supabase.from("squads").update(updatePayload).eq("id", squadId);
  if (error) return { ok: false, msg: translateDbError(error.code, error.message) };

  await loadServerSquads();
  toast.success(`'${name}' 스쿼드 정보를 저장했어요.`);
  return { ok: true, msg: `'${name}' 스쿼드 정보를 저장했어요.` };
}

export async function deleteServerSquad(squadId: string): Promise<ActionResult> {
  if (!isCurrentUserMaster()) {
    return { ok: false, msg: "스쿼드 삭제는 마스터만 할 수 있어요." };
  }
  const supabase = getSupabaseClient();
  if (!supabase) return { ok: false, msg: "서버 연결을 확인할 수 없어요." };

  const squads = serverSquadStore.get().squads;
  if (squads.length <= 1) {
    return { ok: false, msg: "최소 1개의 스쿼드는 남겨 두어야 해요." };
  }
  const target = squads.find((s) => s.id === squadId);
  if (!target) return { ok: false, msg: "스쿼드를 찾을 수 없어요." };

  const { error } = await supabase.from("squads").delete().eq("id", squadId);
  if (error) return { ok: false, msg: translateDbError(error.code, error.message) };

  await Promise.all([loadServerSquads(), refreshAuthProfile()]);
  toast.success(`'${target.name}' 스쿼드를 삭제했어요.`);
  return { ok: true, msg: `'${target.name}' 스쿼드를 삭제했어요.` };
}

export async function createServerMember(input: {
  squadId: string;
  name: string;
  email?: string;
  role?: string;
  isLead?: boolean;
}): Promise<ActionResult> {
  if (!canCurrentUserManageSquad(input.squadId)) {
    return { ok: false, msg: "본인이 담당하는 스쿼드에만 멤버를 추가할 수 있어요." };
  }
  const supabase = getSupabaseClient();
  if (!supabase) return { ok: false, msg: "서버 연결을 확인할 수 없어요." };

  const name = cleanName(input.name);
  const roleTitle = cleanText(input.role, MAX_ROLE_LENGTH);
  if (!name) return { ok: false, msg: `이름을 1~${MAX_NAME_LENGTH}자로 입력해 주세요.` };

  let normalizedEmail: string | null = null;
  if (input.email && input.email.trim()) {
    normalizedEmail = normalizeDfluidEmail(input.email);
    if (!normalizedEmail) {
      return { ok: false, msg: "유효한 @dfluid.kr 사내 메일 아이디 또는 주소를 입력해 주세요." };
    }
  }

  const target = serverSquadStore.get().squads.find((s) => s.id === input.squadId);
  if (!target) return { ok: false, msg: "소속 스쿼드를 찾을 수 없어요." };
  if (target.members.length >= MAX_SQUAD_MEMBERS) {
    return { ok: false, msg: `한 스쿼드는 최대 ${MAX_SQUAD_MEMBERS}명까지 등록할 수 있어요.` };
  }

  const { error } = await supabase.from("squad_members").insert({
    squad_id: input.squadId,
    name,
    email: normalizedEmail,
    role_title: roleTitle,
    is_lead: Boolean(input.isLead),
    sort_order: target.members.length + 1,
  });

  if (error) return { ok: false, msg: translateDbError(error.code, error.message) };

  await Promise.all([loadServerSquads(), refreshAuthProfile()]);
  toast.success(`'${name}' 님을 '${target.name}'에 추가했어요.`);
  return { ok: true, msg: `'${name}' 님을 '${target.name}'에 추가했어요.` };
}

export async function updateServerMember(
  memberId: string,
  patch: { squadId?: string; name?: string; email?: string; role?: string; isLead?: boolean },
): Promise<ActionResult & { oldName?: string; newName?: string }> {
  const supabase = getSupabaseClient();
  if (!supabase) return { ok: false, msg: "서버 연결을 확인할 수 없어요." };

  const all = allMembersFromState({
    activeSquadId: "",
    mixedNames: [],
    squads: serverSquadStore.get().squads,
  });
  const found = all.find((m) => m.id === memberId);
  if (!found) return { ok: false, msg: "멤버를 찾을 수 없어요." };

  if (!canCurrentUserManageSquad(found.squadId)) {
    return { ok: false, msg: "본인이 담당하는 스쿼드의 멤버만 수정할 수 있어요." };
  }

  const targetSquadId = patch.squadId ?? found.squadId;
  const moving = targetSquadId !== found.squadId;
  if (moving && !isCurrentUserMaster()) {
    return { ok: false, msg: "소속 스쿼드 이동은 마스터만 할 수 있어요." };
  }

  const newName = patch.name !== undefined ? cleanName(patch.name) : found.name;
  if (!newName) return { ok: false, msg: `이름을 1~${MAX_NAME_LENGTH}자로 입력해 주세요.` };

  let normalizedEmail: string | null = found.email ?? null;
  if (patch.email !== undefined) {
    if (!patch.email.trim()) {
      normalizedEmail = null;
    } else {
      normalizedEmail = normalizeDfluidEmail(patch.email);
      if (!normalizedEmail) {
        return { ok: false, msg: "유효한 @dfluid.kr 사내 메일 아이디 또는 주소를 입력해 주세요." };
      }
    }
  }

  const roleTitle = patch.role !== undefined ? cleanText(patch.role, MAX_ROLE_LENGTH) : (found.role ?? "");
  const isLead = patch.isLead !== undefined ? Boolean(patch.isLead) : Boolean(found.isLead);

  const targetSquad = serverSquadStore.get().squads.find((s) => s.id === targetSquadId);
  if (!targetSquad) return { ok: false, msg: "이동할 스쿼드를 찾을 수 없어요." };
  if (moving && targetSquad.members.length >= MAX_SQUAD_MEMBERS) {
    return { ok: false, msg: `'${targetSquad.name}'는 최대 ${MAX_SQUAD_MEMBERS}명까지 등록할 수 있어요.` };
  }

  const { error } = await supabase
    .from("squad_members")
    .update({
      squad_id: targetSquadId,
      name: newName,
      email: normalizedEmail,
      role_title: roleTitle,
      is_lead: isLead,
    })
    .eq("id", memberId);

  if (error) return { ok: false, msg: translateDbError(error.code, error.message) };

  await Promise.all([loadServerSquads(), refreshAuthProfile()]);
  const msg = moving ? `'${newName}' 님을 '${targetSquad.name}'로 이동했어요.` : `'${newName}' 님 정보를 저장했어요.`;
  toast.success(msg);
  return { ok: true, msg, oldName: found.name, newName };
}

export async function deleteServerMember(memberId: string): Promise<ActionResult> {
  const supabase = getSupabaseClient();
  if (!supabase) return { ok: false, msg: "서버 연결을 확인할 수 없어요." };

  const squads = serverSquadStore.get().squads;
  const all = allMembersFromState({ activeSquadId: "", mixedNames: [], squads });
  const found = all.find((m) => m.id === memberId);
  if (!found) return { ok: false, msg: "멤버를 찾을 수 없어요." };

  if (!canCurrentUserManageSquad(found.squadId)) {
    return { ok: false, msg: "본인이 담당하는 스쿼드의 멤버만 삭제할 수 있어요." };
  }
  if (all.length <= MIN_PLAYERS) {
    return { ok: false, msg: `전체 멤버는 최소 ${MIN_PLAYERS}명 이상이어야 해요.` };
  }

  const { error } = await supabase.from("squad_members").delete().eq("id", memberId);
  if (error) return { ok: false, msg: translateDbError(error.code, error.message) };

  await Promise.all([loadServerSquads(), refreshAuthProfile()]);
  toast.success(`'${found.name}' 님을 '${found.squadName}'에서 삭제했어요.`);
  return { ok: true, msg: `'${found.name}' 님을 삭제했어요.` };
}

export async function setServerSquadLeader(
  squadId: string,
  idOrEmail: string,
  grant: boolean,
): Promise<ActionResult> {
  if (!isCurrentUserMaster()) {
    return { ok: false, msg: "스쿼드 리더 권한 관리는 마스터만 할 수 있어요." };
  }
  const supabase = getSupabaseClient();
  if (!supabase) return { ok: false, msg: "서버 연결을 확인할 수 없어요." };

  const email = normalizeDfluidEmail(idOrEmail);
  if (!email) {
    return { ok: false, msg: "유효한 @dfluid.kr 사내 메일 아이디 또는 주소를 입력해 주세요." };
  }

  const { error } = await supabase.rpc("master_set_squad_leader", {
    p_squad_id: squadId,
    p_email: email,
    p_grant: grant,
  });

  if (error) return { ok: false, msg: translateDbError(error.code, error.message) };

  await Promise.all([loadServerSquads(), refreshAuthProfile()]);
  const msg = grant ? `${email} 계정에 리더 권한을 부여했어요.` : `${email} 계정의 리더 권한을 해제했어요.`;
  toast.success(msg);
  return { ok: true, msg };
}

/**
 * Runs `onChange` when the squad/roster changes in another tab or after server sync.
 */
export function useRosterChangedElsewhere(onChange: () => void) {
  const handle = useEffectEvent(onChange);
  useEffect(() => {
    const listener = (e: StorageEvent) => {
      if (
        e.key === STORAGE_KEYS.squads ||
        e.key === STORAGE_KEYS.squadSelection ||
        e.key === STORAGE_KEYS.roster ||
        e.key === null
      ) {
        handle();
      }
    };
    window.addEventListener("storage", listener);
    const unsub = serverSquadStore.subscribe(() => handle());
    return () => {
      window.removeEventListener("storage", listener);
      unsub();
    };
  }, []);
}
