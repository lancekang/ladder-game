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
    /** "network" / "server" are worth retrying; "rejected" means the data was refused. */
    readonly kind: "network" | "server" | "rejected",
    readonly code?: string,
  ) {
    super(message);
  }
}

const MESSAGES: Record<string, string> = {
  P0002: "팀 코드를 찾을 수 없어요.",
  P0001: "기록이 너무 빨리 들어오고 있어요. 잠시 후 다시 시도해 주세요.",
  "22023": "서버가 받아들이지 않는 기록이에요.",
};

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
  if (res.status >= 500 || res.status === 429) {
    throw new RpcError("서버가 잠시 응답하지 않아요. 나중에 다시 보낼게요.", "server", code);
  }
  throw new RpcError((code && MESSAGES[code]) || "요청이 거절됐어요.", "rejected", code);
}
