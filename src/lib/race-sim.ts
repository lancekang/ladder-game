/**
 * Animal race simulation with per-race traits ("수식어").
 *
 * Each racer gets a random trait before the race. A trait nudges four stats
 * (−2…+2) and may add a special habit. The race is then simulated step by
 * step: stats tilt the odds but never decide the result, and the same engine
 * runs the Monte Carlo "예상 승률". With stats off every racer uses the plain
 * trait, so the race is fully fair.
 *
 * Pure module (no React, no path aliases) so it can be tested with plain Node.
 */

export type StatKey = "speed" | "stamina" | "start" | "luck";
export type Stats = Record<StatKey, number>;

export const STAT_LABELS: Record<StatKey, string> = {
  speed: "⚡속도",
  stamina: "🫁체력",
  start: "🚀순발력",
  luck: "🍀컨디션",
};

export type Special = "nap" | "wild" | "timid";

export interface Trait {
  id: string;
  label: string;
  emoji: string;
  stats: Stats;
  special?: Special;
  /** One line for the panel. */
  note: string;
}

const s = (speed: number, stamina: number, start: number, luck: number): Stats => ({ speed, stamina, start, luck });

export const TRAITS: readonly Trait[] = [
  { id: "bolt", label: "번개 같은", emoji: "⚡", stats: s(2, -2, 0, 0), note: "초반엔 쌩쌩, 후반엔 헉헉" },
  { id: "marathon", label: "마라토너", emoji: "🏃", stats: s(0, 2, -1, 0), note: "늦게 출발해도 막판에 강해요" },
  { id: "sleepy", label: "졸린", emoji: "😪", stats: s(0, 0, -2, 1), special: "nap", note: "출발선에서 꾸벅 졸 수 있어요" },
  { id: "full", label: "배부른", emoji: "🍔", stats: s(-1, 1, 0, 0), note: "느긋하지만 지치지 않아요" },
  { id: "excited", label: "흥분한", emoji: "🔥", stats: s(0, 0, 2, -1), special: "wild", note: "폭주하거나 꽈당하거나" },
  { id: "buff", label: "근육질", emoji: "💪", stats: s(1, -2, 1, 0), note: "힘은 좋은데 금방 지쳐요" },
  { id: "lucky", label: "행운의", emoji: "🍀", stats: s(-1, 0, 0, 2), note: "부스터가 자주 터져요" },
  { id: "timid", label: "겁 많은", emoji: "😨", stats: s(0, 0, 1, 0), special: "timid", note: "바로 앞에 누가 있으면 움찔해요" },
  { id: "plain", label: "평범한", emoji: "🙂", stats: s(0, 0, 0, 0), note: "특별한 건 없어요" },
];

export const PLAIN = TRAITS.find((t) => t.id === "plain")!;
export const traitById = (id: string | undefined) => TRAITS.find((t) => t.id === id) ?? PLAIN;

export type EventKind = "boost" | "trip" | "nap" | "slip" | "flinch";
export const EVENT_INFO: Record<EventKind, { emoji: string; good: boolean }> = {
  boost: { emoji: "🚀", good: true },
  trip: { emoji: "💫", good: false },
  nap: { emoji: "💤", good: false },
  slip: { emoji: "🍌", good: false },
  flinch: { emoji: "😨", good: false },
};

export interface RaceEvent {
  racer: number;
  kind: EventKind;
  /** Sim steps. */
  from: number;
  to: number;
}

export interface RaceResult {
  /** positions[racer][step], 0…1; the array ends one step after that racer finishes. */
  positions: number[][];
  /** Fractional step at which each racer crossed the line. */
  finish: number[];
  order: number[];
  events: RaceEvent[];
}

export type Rng = () => number;

/** Sim steps per second of playback before time scaling (see playback in the race game). */
export const STEPS_PER_SEC = 20;
const BASE = 1 / 130; // ~6.5 s for an average runner
const MAX_STEPS = 600;
/** Tuning; checked so no trait wins more than about a third of the time (see race balance script). */
export const K = { speed: 0.02, start: 0.09, fatigue: 0.06, stamina: 0.045, noise: 0.05, napChance: 0.35, napLen: 7 };

function gauss(rng: Rng) {
  // Sum of uniforms: cheap, good enough for jitter.
  return (rng() + rng() + rng() - 1.5) * 0.8;
}

/** Runs one race. `traits[i]` is racer i's trait. */
export function simulateRace(traits: readonly Trait[], rng: Rng = Math.random): RaceResult {
  const n = traits.length;
  const pos = new Array<number>(n).fill(0);
  const positions = traits.map(() => [0]);
  const finish = new Array<number>(n).fill(Infinity);
  const noise = new Array<number>(n).fill(0);
  const effect = new Array<{ kind: EventKind; until: number; mult: number } | null>(n).fill(null);
  const eventCount = new Array<number>(n).fill(0);
  // Staggered so events don't all fire in the same moment.
  const nextEventAt = traits.map(() => 12 + Math.floor(rng() * 70));
  const events: RaceEvent[] = [];
  // Sleepy racers may nap right after the start.
  traits.forEach((t, i) => {
    if (t.special === "nap" && rng() < K.napChance) {
      const at = 3 + Math.floor(rng() * 8);
      const len = K.napLen + Math.floor(rng() * 6);
      events.push({ racer: i, kind: "nap", from: at, to: at + len });
      eventCount[i]++;
    }
  });

  let done = 0;
  for (let step = 1; step <= MAX_STEPS && done < n; step++) {
    for (let i = 0; i < n; i++) {
      if (finish[i] !== Infinity) continue;
      const t = traits[i];
      const st = t.stats;
      const p = pos[i];
      let mult = 1 + K.speed * st.speed;
      if (p < 0.18) mult += K.start * st.start * (1 - p / 0.18);
      if (p > 0.55) mult -= ((p - 0.55) / 0.45) * (K.fatigue - K.stamina * st.stamina);
      noise[i] = noise[i] * 0.92 + gauss(rng) * K.noise;
      mult += noise[i];

      // Scheduled nap.
      const nap = events.find((e) => e.racer === i && e.kind === "nap" && step >= e.from && step < e.to);
      if (nap) mult = 0.04;

      // Random events.
      const fx = effect[i];
      if (fx && step < fx.until) mult *= fx.mult;
      else if (fx) effect[i] = null;
      if (!fx && !nap && step >= nextEventAt[i] && eventCount[i] < 2 && p > 0.05 && p < 0.92) {
        const chance = t.special === "wild" ? 0.09 : 0.045;
        if (rng() < chance) {
          const good = rng() < 0.5 + 0.12 * st.luck;
          let kind: EventKind;
          let m: number;
          let len: number;
          if (good) {
            kind = "boost";
            m = t.special === "wild" ? 1.75 : 1.5;
            len = 12 + Math.floor(rng() * 6);
          } else if (rng() < 0.5) {
            kind = "trip";
            m = 0.12;
            len = 9 + Math.floor(rng() * 5);
          } else {
            kind = "slip";
            m = 0.45;
            len = 10 + Math.floor(rng() * 6);
          }
          effect[i] = { kind, until: step + len, mult: m };
          events.push({ racer: i, kind, from: step, to: step + len });
          eventCount[i]++;
          nextEventAt[i] = step + len + 20;
          mult *= m;
        }
      }

      // Timid: flinch when someone is just ahead.
      if (t.special === "timid" && !nap && !effect[i]) {
        const close = pos.some((q, j) => j !== i && q > p && q - p < 0.025);
        if (close && rng() < 0.04) {
          effect[i] = { kind: "flinch", until: step + 6, mult: 0.35 };
          events.push({ racer: i, kind: "flinch", from: step, to: step + 6 });
          mult *= 0.35;
        }
      }

      const next = p + BASE * Math.max(0.04, mult);
      if (next >= 1) {
        finish[i] = step - 1 + (1 - p) / (next - p);
        pos[i] = 1;
        done++;
      } else pos[i] = next;
      positions[i].push(pos[i]);
    }
  }
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => finish[a] - finish[b]);
  return { positions, finish, order, events };
}

/** Position of a racer at a fractional sim step. */
export function positionAt(result: RaceResult, racer: number, step: number) {
  const arr = result.positions[racer];
  if (step <= 0) return 0;
  const k = Math.floor(step);
  if (k >= arr.length - 1) return arr[arr.length - 1];
  return arr[k] + (arr[k + 1] - arr[k]) * (step - k);
}

/** Monte Carlo win chance for each racer. */
export function winOdds(traits: readonly Trait[], runs = 1000, rng: Rng = Math.random): number[] {
  const wins = new Array<number>(traits.length).fill(0);
  for (let r = 0; r < runs; r++) wins[simulateRace(traits, rng).order[0]]++;
  return wins.map((w) => w / runs);
}

/** A random trait per racer, avoiding repeats while there are enough traits. */
export function rollTraits(n: number, rng: Rng = Math.random): Trait[] {
  const pool: Trait[] = [];
  const out: Trait[] = [];
  for (let i = 0; i < n; i++) {
    if (pool.length === 0) pool.push(...TRAITS);
    out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  }
  return out;
}

export const statLine = (t: Trait) =>
  (Object.keys(STAT_LABELS) as StatKey[])
    .filter((k) => t.stats[k] !== 0)
    .map((k) => `${STAT_LABELS[k]} ${t.stats[k] > 0 ? "+" : "−"}${Math.abs(t.stats[k])}`)
    .join(" · ") || "능력치 변화 없음";
