/**
 * Minimal Supabase client: the app only calls a few Postgres functions, so it
 * uses PostgREST's /rpc endpoint with fetch instead of pulling in supabase-js.
 */

// Referenced literally so Next inlines them into the static build.
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

/** The team leaderboard is hidden entirely when the build has no Supabase config. */
export const teamRankingEnabled = Boolean(URL && ANON_KEY);

export class RpcError extends Error {
  constructor(
    message: string,
    /**
     * "network" / "server" are worth retrying (server also covers rate limits and
     * a misconfigured or not-yet-migrated backend); "rejected" means this data was
     * refused; "gone" means the team code no longer exists.
     */
    readonly kind: "network" | "server" | "rejected" | "gone",
    readonly code?: string,
  ) {
    super(message);
  }
}

const MESSAGES: Record<string, string> = {
  P0002: "팀 코드를 찾을 수 없어요.",
  P0001: "기록이 너무 빨리 들어오고 있어요. 잠시 후 다시 보낼게요.",
  "22023": "서버가 받아들이지 않는 기록이에요.",
};

/** PostgREST: no function matches the given arguments (e.g. the database predates a migration). */
export const FUNCTION_NOT_FOUND = "PGRST202";

export async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  if (!teamRankingEnabled) throw new RpcError("팀 랭킹 서버가 설정되지 않았어요.", "rejected");
  let res: Response;
  try {
    res = await fetch(`${URL.replace(/\/$/, "")}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: { apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify(args),
    });
  } catch {
    throw new RpcError("서버에 연결하지 못했어요. 네트워크를 확인해 주세요.", "network");
  }
  if (res.ok) return (await res.json()) as T;
  let code: string | undefined;
  try {
    code = ((await res.json()) as { code?: string }).code;
  } catch {
    /* non-JSON error body */
  }
  // PostgREST answers a plain RAISE (P0001, the flood guard) with 400 and other
  // P0xxx codes (P0002, unknown team) with 500, so the code decides first.
  if (code === "P0002") throw new RpcError(MESSAGES.P0002, "gone", code);
  if (code === "P0001") throw new RpcError(MESSAGES.P0001, "server", code);
  // 401/403/404: a rotated key or a missing function is a setup problem, not bad data: keep queued runs.
  if (res.status >= 500 || res.status === 429 || res.status === 401 || res.status === 403 || res.status === 404) {
    throw new RpcError("서버가 잠시 응답하지 않아요. 나중에 다시 보낼게요.", "server", code);
  }
  throw new RpcError((code && MESSAGES[code]) || "요청이 거절됐어요.", "rejected", code);
}
