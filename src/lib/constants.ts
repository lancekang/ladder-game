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
