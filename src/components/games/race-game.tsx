"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  GameLayout,
  Hint,
  Panel,
  PhaseBadge,
  Stage,
  StageHeader,
  StatusLine,
} from "@/components/game-layout";
import { RemoveButton, RosterBox } from "@/components/roster-box";
import { cn } from "@/lib/utils";
import { ANIMAL_NAMES, MASCOTS } from "@/lib/constants";
import { celebrate } from "@/lib/celebrate";
import { prefersReducedMotion, randomInt, shuffled } from "@/lib/random";
import { useRoster } from "@/lib/roster";

interface Plan {
  finish: number;
  points: number[];
}

/** Random finishing order; each racer gets 8 uneven segments so the lead changes mid-race. */
function racePlan(n: number) {
  const order = shuffled(Array.from({ length: n }, (_, i) => i));
  const plans: Plan[] = Array(n);
  order.forEach((id, rank) => {
    // Wider spread than before: more sprints, stalls and overtakes.
    const weights = Array.from({ length: 8 }, () => 12 + randomInt(140));
    const sum = weights.reduce((a, b) => a + b, 0);
    let total = 0;
    plans[id] = {
      finish: 6500 + rank * 220,
      points: [0, ...weights.map((w) => (total += w) / sum)],
    };
  });
  return { order, plans };
}

function racePosition(plan: Plan, t: number) {
  const u = Math.min(1, Math.max(0, t / plan.finish)) * 8;
  const index = Math.min(7, Math.floor(u));
  return (
    plan.points[index] +
    (plan.points[index + 1] - plan.points[index]) * (u - index)
  );
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const MEDALS = ["🥇", "🥈", "🥉"];
/** Runner box width: the runner stops with its right edge on the finish line. */
const RUNNER_W = "2.25rem";
const runnerLeft = (p: number) => `calc((100% - ${RUNNER_W}) * ${p})`;

export default function RaceGame() {
  const roster = useRoster();
  const [animalMap, setAnimalMap] = useState<Record<string, number>>({});
  const racers = roster.map((name, i) => ({
    name,
    animal: animalMap[name] ?? i % ANIMAL_NAMES.length,
  }));

  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState("READY");
  const [status, setStatus] = useState({
    text: "동물을 고르고 출발해 주세요.",
    error: false,
  });
  const [ranks, setRanks] = useState<(number | undefined)[]>([]);
  const [results, setResults] = useState<{ name: string; animal: number }[]>(
    [],
  );
  const [trackKey, setTrackKey] = useState(0);
  const [countdown, setCountdown] = useState<string | null>(null);
  const [leader, setLeader] = useState(-1);
  const [shake, setShake] = useState(0);

  const runnerRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const bodyRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const dustRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const firstResultRef = useRef<HTMLLIElement>(null);
  const rafRef = useRef(0);
  // Leaving the page mid-countdown must stop the race before its frame loop starts.
  const aliveRef = useRef(true);
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const say = (text: string, error = false) => setStatus({ text, error });

  const resetBoard = () => {
    setRanks([]);
    setResults([]);
    setLeader(-1);
    setTrackKey((k) => k + 1);
    setPhase("READY");
    say("준비 완료! 동물을 고르고 경주 시작을 눌러 주세요.");
  };

  async function startRace() {
    if (busy) return;
    const field = racers;
    setBusy(true);
    setRanks([]);
    setResults([]);
    setLeader(-1);
    setTrackKey((k) => k + 1);
    const { order, plans } = racePlan(field.length);
    const reduced = prefersReducedMotion();
    for (let count = 3; count > 0; count--) {
      setPhase(String(count));
      setCountdown(String(count));
      say(`${count}… 출발 준비!`);
      await sleep(650);
      if (!aliveRef.current) return;
    }
    setPhase("GO!");
    setCountdown("GO!");
    setShake((s) => s + 1);
    say("출발! 결승선까지 응원해 주세요.");
    setTimeout(() => aliveRef.current && setCountdown(null), 600);
    let lastLeader = -1;
    let winnerAnnounced = false;
    const finished = new Set<number>();
    // Per-runner hop phase and last position, for speed-driven bounce and dust.
    const hop = field.map(() => Math.random() * Math.PI);
    const prev = field.map(() => 0);
    await new Promise<void>((resolve) => {
      const started = performance.now();
      let last = started;
      const maxFinish = Math.max(...plans.map((p) => p.finish));
      const frame = (now: number) => {
        if (!aliveRef.current) return resolve();
        const elapsed = now - started;
        const dt = Math.max(1, now - last);
        last = now;
        const positions = plans.map((p) => racePosition(p, elapsed));
        field.forEach((_, i) => {
          const el = runnerRefs.current[i];
          if (el) el.style.left = runnerLeft(reduced ? 0 : positions[i]);
          const body = bodyRefs.current[i];
          const dust = dustRefs.current[i];
          if (finished.has(i)) return;
          // Speed relative to this runner's average pace: >1 is a sprint, <1 is tiring.
          const speed = ((positions[i] - prev[i]) / dt) * plans[i].finish;
          prev[i] = positions[i];
          if (!reduced && body) {
            hop[i] += dt * (0.012 + 0.014 * Math.min(speed, 2));
            const lift =
              Math.abs(Math.sin(hop[i])) * (4 + 5 * Math.min(speed, 2));
            const tilt = Math.sin(hop[i] * 2) * 6 + Math.min(speed, 2) * -5;
            const grow = speed > 1.5 ? 1.12 : 1;
            body.style.transform = `translateY(${-lift}px) rotate(${tilt}deg) scale(${grow})`;
          }
          if (!reduced && dust) {
            dust.style.opacity = String(
              Math.min(0.9, Math.max(0, (speed - 1.1) * 1.4)),
            );
          }
          if (elapsed >= plans[i].finish) {
            finished.add(i);
            if (body) body.style.transform = "";
            if (dust) dust.style.opacity = "0";
            setRanks((r) => {
              const next = [...r];
              next[i] = order.indexOf(i) + 1;
              return next;
            });
          }
        });
        const lead = positions.indexOf(Math.max(...positions));
        if (lead !== lastLeader) {
          lastLeader = lead;
          setLeader(lead);
          if (finished.size === 0)
            say(`${field[lead].name} 선두! 끝까지 지켜봐 주세요.`);
        }
        if (!winnerAnnounced && finished.size > 0) {
          winnerAnnounced = true;
          say(`🏁 ${field[order[0]].name} 1등으로 골인!`);
        }
        if (elapsed >= maxFinish) resolve();
        else rafRef.current = requestAnimationFrame(frame);
      };
      rafRef.current = requestAnimationFrame(frame);
    });
    if (!aliveRef.current) return;
    runnerRefs.current.forEach((el) => el && (el.style.left = runnerLeft(1)));
    setLeader(-1);
    setResults(order.map((id) => field[id]));
    setPhase("FINISH");
    say(`🏆 ${field[order[0]].name} 우승! 전체 순위를 확인해 주세요.`);
    setBusy(false);
    requestAnimationFrame(() => celebrate(firstResultRef.current));
  }

  return (
    <GameLayout
      panel={
        <Panel
          step="01 / 출전 준비"
          title="우리 팀의 동물은?"
          summary={racers
            .map((r) => MASCOTS[r.animal] + " " + r.name)
            .join("  ")}
          action={
            <Button
              variant="cta"
              className="h-12 w-full text-base"
              disabled={busy}
              onClick={startRace}
            >
              {results.length ? "↻ 한 번 더 경주!" : "🏁 경주 시작!"}
            </Button>
          }
        >
          <RosterBox disabled={busy} onMessage={say} onChange={resetBoard}>
            {({ remove, canRemove }) => (
              <div className="mt-4 grid gap-2">
                {racers.map((r) => (
                  <div
                    key={r.name}
                    className="flex items-center justify-between gap-1.5 rounded-[10px] border border-border bg-field px-2 py-1.5 text-[13px]"
                  >
                    <Select
                      value={String(r.animal)}
                      disabled={busy}
                      onValueChange={(v) =>
                        setAnimalMap((m) => ({ ...m, [r.name]: Number(v) }))
                      }
                    >
                      <SelectTrigger
                        className="h-9! w-[118px] bg-field"
                        aria-label={`${r.name} 동물 선택`}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ANIMAL_NAMES.map((a, j) => (
                          <SelectItem key={a} value={String(j)}>
                            {MASCOTS[j]} {a}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <span className="min-w-0 flex-1 font-bold break-words">
                      {r.name}
                    </span>
                    <RemoveButton
                      name={r.name}
                      disabled={!canRemove}
                      onClick={() => remove(r.name)}
                    />
                  </div>
                ))}
              </div>
            )}
          </RosterBox>
          <Hint>
            동물을 고르거나 − 버튼으로 참가자를 빼고 바로 시작하세요.
            <br />
            모든 동물의 우승 확률은 같아요.
          </Hint>
        </Panel>
      }
    >
      <Stage>
        <StageHeader
          step="02 / 끝까지 응원해요"
          title="두근두근 동물 운동회"
          aside={<PhaseBadge>{phase}</PhaseBadge>}
        />
        <StatusLine text={status.text} error={status.error} />

        {/* Keyed by `shake` so the start-gun shake replays on every race. */}
        <div
          key={shake}
          className={cn("mt-4", shake > 0 && "motion-safe:animate-race-shake")}
        >
          <div
            key={trackKey}
            className="relative overflow-hidden rounded-[14px] border border-border bg-well py-2"
          >
            {racers.map((r, i) => {
              const rank = ranks[i];
              return (
                <div
                  key={r.name}
                  className={cn(
                    "grid min-h-[65px] grid-cols-[54px_1fr_40px] items-center gap-2 border-b border-dashed border-border px-2.5 transition-colors last:border-0 sm:grid-cols-[80px_1fr_48px] sm:gap-2.5 sm:px-3.5",
                    leader === i && !rank && "bg-primary-soft/60",
                    rank === 1 && "bg-warn-soft motion-safe:animate-race-flash",
                  )}
                >
                  <div className="text-xs font-bold break-words">{r.name}</div>
                  <div className="relative h-[60px] bg-[repeating-linear-gradient(90deg,transparent_0,transparent_calc(25%-1px),var(--color-border)_calc(25%-1px),var(--color-border)_25%)] after:absolute after:top-0 after:right-0 after:bottom-0 after:w-[7px] after:bg-[repeating-linear-gradient(0deg,var(--color-ink)_0_6px,var(--color-field)_6px_12px)] after:content-['']">
                    <span
                      ref={(el) => {
                        runnerRefs.current[i] = el;
                      }}
                      aria-label={`${r.name}의 ${ANIMAL_NAMES[r.animal]}`}
                      className="absolute top-[9px] left-0 z-[1] flex w-9 justify-center"
                    >
                      <span
                        ref={(el) => {
                          dustRefs.current[i] = el;
                        }}
                        aria-hidden
                        className="pointer-events-none absolute top-3 -left-5 text-base opacity-0 transition-opacity duration-150"
                      >
                        💨
                      </span>
                      {leader === i && !rank && (
                        <span
                          aria-hidden
                          className="absolute -top-3 text-sm motion-safe:animate-race-pop"
                        >
                          👑
                        </span>
                      )}
                      <span
                        ref={(el) => {
                          bodyRefs.current[i] = el;
                        }}
                        className={cn(
                          "inline-block text-[26px] drop-shadow-[0_3px_0_#0002] will-change-transform sm:text-[30px]",
                          rank === 1 && "motion-safe:animate-race-cheer",
                        )}
                      >
                        {MASCOTS[r.animal]}
                      </span>
                    </span>
                  </div>
                  <div className="flex justify-center">
                    {rank && (
                      <span
                        className={cn(
                          "rounded-full px-1.5 py-0.5 font-extrabold whitespace-nowrap motion-safe:animate-race-pop",
                          rank <= 3
                            ? "text-xl leading-none sm:text-2xl"
                            : "text-xs",
                          rank === 1
                            ? "bg-warn text-warn-ink"
                            : rank <= 3
                              ? "bg-primary-soft"
                              : "bg-field",
                        )}
                      >
                        {rank <= 3 ? MEDALS[rank - 1] : `${rank}위`}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
            {countdown && (
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 z-10 grid place-items-center bg-stage/40"
              >
                <span
                  key={countdown}
                  className="text-6xl font-black text-primary drop-shadow-[0_4px_0_var(--color-ink-shadow)] motion-safe:animate-race-pop sm:text-7xl"
                >
                  {countdown}
                </span>
              </div>
            )}
          </div>
        </div>

        <h3 className="mt-[22px] mb-3 text-[15px] font-bold">🏆 결승 순위</h3>
        <ol className="grid gap-2" aria-live="polite">
          {results.map((r, rank) => (
            <li
              key={r.name}
              ref={rank === 0 ? firstResultRef : undefined}
              className={cn(
                "rounded-[11px] px-[15px] py-3 text-sm break-words",
                rank === 0 ? "bg-warn-soft font-extrabold" : "bg-primary-soft",
              )}
            >
              {rank < 3 ? MEDALS[rank] : `${rank + 1}위`} {MASCOTS[r.animal]}{" "}
              {r.name}
            </li>
          ))}
        </ol>
      </Stage>
    </GameLayout>
  );
}
