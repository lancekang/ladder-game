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

// Full names, as the office host schedule expects them.
export const DEFAULT_PLAYERS = ["강영준", "이선우", "최승철", "현세인", "이나린"] as const;
export const DEFAULT_ROLE = "프론트엔드개발";

export interface SquadMember {
  id: string;
  name: string;
  role?: string;
  isLead?: boolean;
}

export interface Squad {
  id: string;
  name: string;
  description?: string;
  members: SquadMember[];
}

export const DEFAULT_SQUADS: readonly Squad[] = [
  {
    id: "flow",
    name: "플로우 스쿼드",
    description: "",
    members: [
      { id: "m-강영준", name: "강영준", role: DEFAULT_ROLE, isLead: true },
      { id: "m-이나린", name: "이나린", role: DEFAULT_ROLE },
      { id: "m-이선우", name: "이선우", role: DEFAULT_ROLE },
      { id: "m-최승철", name: "최승철", role: DEFAULT_ROLE },
      { id: "m-현세인", name: "현세인", role: DEFAULT_ROLE },
    ],
  },
  {
    id: "core",
    name: "코어 스쿼드",
    description: "",
    members: [
      { id: "m-진창언", name: "진창언", role: DEFAULT_ROLE, isLead: true },
      { id: "m-강교진", name: "강교진", role: DEFAULT_ROLE },
      { id: "m-김민송", name: "김민송", role: DEFAULT_ROLE },
      { id: "m-이도형", name: "이도형", role: DEFAULT_ROLE },
      { id: "m-이채영", name: "이채영", role: DEFAULT_ROLE },
    ],
  },
  {
    id: "sync",
    name: "싱크 스쿼드",
    description: "",
    members: [
      { id: "m-이자용", name: "이자용", role: DEFAULT_ROLE, isLead: true },
      { id: "m-김하영", name: "김하영", role: DEFAULT_ROLE },
      { id: "m-이설희", name: "이설희", role: DEFAULT_ROLE },
      { id: "m-이준모", name: "이준모", role: DEFAULT_ROLE },
      { id: "m-이희정", name: "이희정", role: DEFAULT_ROLE },
    ],
  },
];

export const DEFAULT_SQUAD_ID = "flow";
export const MAX_SQUAD_NAME_LENGTH = 24;
export const MAX_SQUAD_DESC_LENGTH = 60;
export const MAX_ROLE_LENGTH = 24;
export const MAX_SQUAD_MEMBERS = 20;

/**
 * Earlier versions used given names only. Stored rosters, scores and host
 * schedules are upgraded to the full names when they are read.
 */
const LEGACY_NAMES = new Map<string, string>([
  ["영준", "강영준"],
  ["선우", "이선우"],
  ["승철", "최승철"],
  ["세인", "현세인"],
  ["나린", "이나린"],
]);
export const upgradeName = (name: string): string => LEGACY_NAMES.get(name) ?? name;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 10;
export const MAX_NAME_LENGTH = 20;

/**
 * localStorage keys. These match the original single-file app so that
 * existing browsers keep their roster, scores and host schedule.
 */
export const STORAGE_KEYS = {
  roster: "lucky-playground-roster-v1",
  squads: "lucky-playground-squads-v1",
  scores: "lucky-playground-scores-v1",
  hostMap: "lucky-playground-host-v1",
  holidays: "lucky-playground-holidays-v1",
  hostSettings: "lucky-playground-host-settings-v1",
  hostPlan: "lucky-playground-host-plan-v1",
  team: "lucky-playground-team-v1",
  teamOutbox: "lucky-playground-team-outbox-v1",
} as const;

export function colorAt(i: number): string {
  return COLORS[i % COLORS.length];
}

export function mascotAt(i: number): string {
  const n = MASCOTS.length;
  return MASCOTS[((i % n) + n) % n];
}
