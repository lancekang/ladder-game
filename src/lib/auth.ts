"use client";

import { createMemoryStore, useStore } from "./local-store";
import { DFLUID_DOMAIN, getSupabaseClient, normalizeDfluidEmail, supabaseEnabled } from "./supabase";

export interface AuthProfile {
  userId: string;
  email: string;
  displayName: string;
  memberId: string | null;
  squadId: string | null;
  squadName: string | null;
  isMaster: boolean;
  leaderSquadIds: string[];
}

export interface AuthState {
  status: "loading" | "guest" | "authenticated";
  profile: AuthProfile | null;
  /** True when the user signed in via Supabase Auth, but the RBAC migration has not been applied yet. */
  migrationMissing: boolean;
}

const initialAuthState = (): AuthState => ({
  status: supabaseEnabled ? "loading" : "guest",
  profile: null,
  migrationMissing: false,
});

export const authStore = createMemoryStore<AuthState>(initialAuthState);

interface AuthDialogState {
  open: boolean;
  reason?: string;
}

export const authDialogStore = createMemoryStore<AuthDialogState>(() => ({ open: false }));

export function openAuthDialog(reason?: string) {
  authDialogStore.set({ open: true, reason });
}

export function closeAuthDialog() {
  authDialogStore.set({ open: false, reason: undefined });
}

export function useAuthDialog() {
  return useStore(authDialogStore);
}

export function useAuth() {
  const state = useStore(authStore);
  const profile = state.profile;
  const isAuthenticated = state.status === "authenticated" && Boolean(profile);
  const isMaster = Boolean(profile?.isMaster);
  const leaderSquadIds = profile?.leaderSquadIds ?? [];
  const isLeader = isMaster || leaderSquadIds.length > 0;

  return {
    ...state,
    supabaseEnabled,
    isAuthenticated,
    isMaster,
    isLeader,
    leaderSquadIds,
    canManageSquad: (squadId: string) => isMaster || leaderSquadIds.includes(squadId),
  };
}

export function canCurrentUserManageSquad(squadId: string): boolean {
  const profile = authStore.get().profile;
  if (!profile) return false;
  return profile.isMaster || profile.leaderSquadIds.includes(squadId);
}

export function isCurrentUserMaster(): boolean {
  return Boolean(authStore.get().profile?.isMaster);
}

type AuthChangeCallback = (profile: AuthProfile | null) => void;
const authListeners = new Set<AuthChangeCallback>();

export function onAuthProfileChange(cb: AuthChangeCallback): () => void {
  authListeners.add(cb);
  return () => authListeners.delete(cb);
}

function emitProfileChange(profile: AuthProfile | null) {
  authListeners.forEach((cb) => cb(profile));
}

interface RawAuthContext {
  user_id?: string;
  email?: string;
  display_name?: string;
  member_id?: string | null;
  squad_id?: string | null;
  squad_name?: string | null;
  is_master?: boolean;
  leader_squad_ids?: string[];
}

function parseProfile(raw: unknown, fallbackUserId: string, fallbackEmail: string): AuthProfile {
  const obj = (raw && typeof raw === "object" ? raw : {}) as RawAuthContext;
  const email = typeof obj.email === "string" && obj.email ? obj.email : fallbackEmail;
  const defaultName = email.split("@")[0] || "구성원";
  return {
    userId: typeof obj.user_id === "string" && obj.user_id ? obj.user_id : fallbackUserId,
    email,
    displayName: typeof obj.display_name === "string" && obj.display_name.trim() ? obj.display_name.trim() : defaultName,
    memberId: typeof obj.member_id === "string" ? obj.member_id : null,
    squadId: typeof obj.squad_id === "string" ? obj.squad_id : null,
    squadName: typeof obj.squad_name === "string" ? obj.squad_name : null,
    isMaster: Boolean(obj.is_master),
    leaderSquadIds: Array.isArray(obj.leader_squad_ids)
      ? obj.leader_squad_ids.filter((id): id is string => typeof id === "string")
      : [],
  };
}

let initialized = false;
let loadGeneration = 0;

export async function refreshAuthProfile(): Promise<AuthProfile | null> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    authStore.set({ status: "guest", profile: null, migrationMissing: false });
    emitProfileChange(null);
    return null;
  }

  const gen = ++loadGeneration;
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (gen !== loadGeneration) return authStore.get().profile;

  const user = session?.user;
  const email = user?.email?.trim().toLowerCase() ?? "";
  if (!user || !email.endsWith(`@${DFLUID_DOMAIN}`)) {
    if (user && email && !email.endsWith(`@${DFLUID_DOMAIN}`)) {
      await supabase.auth.signOut();
    }
    authStore.set({ status: "guest", profile: null, migrationMissing: false });
    emitProfileChange(null);
    return null;
  }

  const { data, error } = await supabase.rpc("get_my_auth_context");
  if (gen !== loadGeneration) return authStore.get().profile;

  if (error) {
    const missing = error.code === "PGRST202" || error.code === "42883";
    const fallbackProfile = parseProfile(null, user.id, email);
    authStore.set({
      status: "authenticated",
      profile: fallbackProfile,
      migrationMissing: missing,
    });
    emitProfileChange(fallbackProfile);
    return fallbackProfile;
  }

  const profile = parseProfile(data, user.id, email);
  authStore.set({
    status: "authenticated",
    profile,
    migrationMissing: false,
  });
  emitProfileChange(profile);
  return profile;
}

/** Bootstraps Supabase Auth session listener once on client hydration. */
export function initAuthListener() {
  if (initialized || typeof window === "undefined") return;
  initialized = true;
  const supabase = getSupabaseClient();
  if (!supabase) {
    authStore.set({ status: "guest", profile: null, migrationMissing: false });
    return;
  }

  void refreshAuthProfile();

  supabase.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") {
      loadGeneration++;
      authStore.set({ status: "guest", profile: null, migrationMissing: false });
      emitProfileChange(null);
      return;
    }
    if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED" || event === "USER_UPDATED") {
      void refreshAuthProfile();
    }
  });
}

function translateAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("dfluid.kr")) return "dfluid.kr 사내 메일 계정만 로그인할 수 있어요.";
  if (lower.includes("rate limit") || lower.includes("security purposes") || lower.includes("only request this after")) {
    return "인증 메일 요청이 너무 빨라요. 약 1분 뒤에 다시 시도해 주세요.";
  }
  if (lower.includes("token has expired") || lower.includes("invalid") || lower.includes("otp")) {
    return "인증코드가 일치하지 않거나 만료됐어요. 코드를 다시 확인해 주세요.";
  }
  if (lower.includes("fetch") || lower.includes("network")) {
    return "네트워크 연결을 확인한 뒤 다시 시도해 주세요.";
  }
  return message || "인증 처리 중 문제가 발생했어요. 잠시 후 다시 시도해 주세요.";
}

export async function requestEmailOtp(
  idOrEmail: string,
): Promise<{ ok: true; email: string; msg: string } | { ok: false; msg: string }> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return { ok: false, msg: "인증 서버(Supabase) 환경 변수가 설정되지 않았어요." };
  }
  const email = normalizeDfluidEmail(idOrEmail);
  if (!email) {
    return {
      ok: false,
      msg: `유효한 @${DFLUID_DOMAIN} 사내 메일 아이디를 입력해 주세요. (+ 기호 제외)`,
    };
  }

  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: true,
    },
  });

  if (error) {
    return { ok: false, msg: translateAuthError(error.message) };
  }
  return {
    ok: true,
    email,
    msg: `${email} 메일함(메일플러그)으로 6자리 인증코드를 보냈어요.`,
  };
}

export async function verifyEmailOtp(
  rawEmail: string,
  rawToken: string,
): Promise<{ ok: boolean; msg: string }> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return { ok: false, msg: "인증 서버(Supabase) 환경 변수가 설정되지 않았어요." };
  }
  const email = normalizeDfluidEmail(rawEmail);
  if (!email) {
    return { ok: false, msg: `유효한 @${DFLUID_DOMAIN} 이메일이 아니에요.` };
  }
  const token = rawToken.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(token)) {
    return { ok: false, msg: "메일로 받은 숫자 6자리 인증코드를 입력해 주세요." };
  }

  const { error } = await supabase.auth.verifyOtp({
    email,
    token,
    type: "email",
  });

  if (error) {
    return { ok: false, msg: translateAuthError(error.message) };
  }

  const profile = await refreshAuthProfile();
  return {
    ok: true,
    msg: `${profile?.displayName ?? email} 님, 반가워요!`,
  };
}

export async function updateMyProfileName(rawName: string): Promise<{ ok: boolean; msg: string }> {
  const supabase = getSupabaseClient();
  if (!supabase) return { ok: false, msg: "서버 연결을 확인할 수 없어요." };
  const clean = rawName.trim();
  if (clean.length < 1 || clean.length > 20) {
    return { ok: false, msg: "표시 이름은 1~20자로 입력해 주세요." };
  }
  const { error } = await supabase.rpc("update_my_display_name", { p_name: clean });
  if (error) {
    return { ok: false, msg: error.message || "표시 이름을 변경하지 못했어요." };
  }
  await refreshAuthProfile();
  return { ok: true, msg: `표시 이름을 '${clean}'(으)로 변경했어요.` };
}

export async function signOutUser(): Promise<void> {
  const supabase = getSupabaseClient();
  loadGeneration++;
  if (supabase) {
    await supabase.auth.signOut();
  }
  authStore.set({ status: "guest", profile: null, migrationMissing: false });
  emitProfileChange(null);
}
