export const COLORS = [
  "#e87965",
  "#8870c4",
  "#819b3e",
  "#e4ac43",
  "#65a1b3",
  "#ce71a2",
  "#6a80c4",
  "#a79563",
  "#af7866",
  "#589983",
] as const;

export const MASCOTS = ["🐻", "🐰", "🐸", "🐱", "🐳", "🦊", "🐼", "🐨", "🐶", "🐥"] as const;
export const ANIMAL_NAMES = ["곰", "토끼", "개구리", "고양이", "고래", "여우", "판다", "코알라", "강아지", "병아리"] as const;

// Anonymous placeholders for guests; real company squads load from Supabase after @dfluid.kr login.
export const DEFAULT_PLAYERS = ["참가자 1", "참가자 2", "참가자 3", "참가자 4", "참가자 5"] as const;
export const DEFAULT_ROLE = "프론트엔드개발";

export interface SquadMember {
  id: string;
  name: string;
  email?: string;
  role?: string;
  isLead?: boolean;
}

export interface Squad {
  id: string;
  slug?: string;
  name: string;
  description?: string;
  members: SquadMember[];
  leaderEmails?: string[];
}

export const DEFAULT_SQUAD_ID = "guest-default";

export const DEFAULT_SQUADS: readonly Squad[] = [
  {
    id: DEFAULT_SQUAD_ID,
    name: "기본 참가자",
    description: "@dfluid.kr 로그인 시 사내 스쿼드 명단이 연동돼요.",
    members: DEFAULT_PLAYERS.map((name, idx) => ({
      id: `guest-${idx + 1}`,
      name,
      role: "",
      isLead: false,
    })),
  },
];

export const MAX_SQUAD_NAME_LENGTH = 24;
export const MAX_SQUAD_DESC_LENGTH = 60;
export const MAX_ROLE_LENGTH = 24;
export const MAX_SQUAD_MEMBERS = 20;

export const upgradeName = (name: string): string => name.trim();
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 10;
export const MAX_NAME_LENGTH = 20;

/**
 * localStorage keys. Guest rosters, local practice scores, and host schedules
 * stay in browser storage; official squads and personal rankings live on Supabase.
 */
export const STORAGE_KEYS = {
  roster: "lucky-playground-roster-v1",
  squads: "lucky-playground-guest-squads-v2",
  squadSelection: "lucky-playground-squad-selection-v1",
  scores: "lucky-playground-scores-v1",
  hostMap: "lucky-playground-host-v1",
  holidays: "lucky-playground-holidays-v1",
  hostSettings: "lucky-playground-host-settings-v1",
  hostPlan: "lucky-playground-host-plan-v1",
  personalOutbox: "lucky-playground-personal-outbox-v1",
  scorePlayMode: "lucky-playground-score-mode-v1",
  rankingDock: "lucky-playground-ranking-dock-v1",
} as const;

export function colorAt(i: number): string {
  return COLORS[i % COLORS.length];
}

export function mascotAt(i: number): string {
  const n = MASCOTS.length;
  return MASCOTS[((i % n) + n) % n];
}
