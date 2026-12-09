"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { GameLayout, Hint, Panel, PhaseBadge, Stage, StageHeader, StatusLine } from "@/components/game-layout";
import { RemoveButton, RosterBox } from "@/components/roster-box";
import { HostAssignBar } from "@/components/host-assign";
import { cn } from "@/lib/utils";
import { ANIMAL_NAMES, MASCOTS } from "@/lib/constants";
import { celebrate } from "@/lib/celebrate";
import { prefersReducedMotion, randomInt, shuffled } from "@/lib/random";
import { useRoster } from "@/lib/roster";
import { assignHostsList, hostSettingsStore } from "@/lib/host";

interface Plan {
  finish: number;
  points: number[];
}

/** Random finishing order; each racer gets 8 uneven segments so the lead changes mid-race. */
function racePlan(n: number) {
  const order = shuffled(Array.from({ length: n }, (_, i) => i));
  const plans: Plan[] = Array(n);
  order.forEach((id, rank) => {
    const weights = Array.from({ length: 8 }, () => 25 + randomInt(100));
    const sum = weights.reduce((a, b) => a + b, 0);
    let total = 0;
    plans[id] = { finish: 6500 + rank * 220, points: [0, ...weights.map((w) => (total += w) / sum)] };
  });
  return { order, plans };
}

function racePosition(plan: Plan, t: number) {
  const u = Math.min(1, Math.max(0, t / plan.finish)) * 8;
  const index = Math.min(7, Math.floor(u));
  return plan.points[index] + (plan.points[index + 1] - plan.points[index]) * (u - index);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const MEDALS = ["🥇", "🥈", "🥉"];

export default function RaceGame() {
  const roster = useRoster();
  const [animalMap, setAnimalMap] = useState<Record<string, number>>({});
  const racers = roster.map((name, i) => ({ name, animal: animalMap[name] ?? i % ANIMAL_NAMES.length }));

  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState("READY");
  const [status, setStatus] = useState({ text: "동물을 고르고 출발해 주세요.", error: false });
  const [ranks, setRanks] = useState<(number | undefined)[]>([]);
  const [results, setResults] = useState<{ name: string; animal: number }[]>([]);
  const [lastOrder, setLastOrder] = useState<string[]>([]);
  const [trackKey, setTrackKey] = useState(0);

  const runnerRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const firstResultRef = useRef<HTMLLIElement>(null);
  const rafRef = useRef(0);
  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  const say = (text: string, error = false) => setStatus({ text, error });

  const resetBoard = () => {
    setRanks([]);
    setResults([]);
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
    setTrackKey((k) => k + 1);
    const { order, plans } = racePlan(field.length);
    const reduced = prefersReducedMotion();
    for (let count = 3; count > 0; count--) {
      setPhase(String(count));
      say(`${count}… 출발 준비!`);
      await sleep(650);
    }
    setPhase("GO!");
    say("출발! 결승선까지 응원해 주세요.");
    let lastLeader = -1;
    const finished = new Set<number>();
    await new Promise<void>((resolve) => {
      const started = performance.now();
      const maxFinish = Math.max(...plans.map((p) => p.finish));
      const frame = (now: number) => {
        const elapsed = now - started;
        const positions = plans.map((p) => racePosition(p, elapsed));
        field.forEach((_, i) => {
          const el = runnerRefs.current[i];
          if (el) el.style.left = (reduced ? 0 : positions[i] * 100) + "%";
          if (elapsed >= plans[i].finish && !finished.has(i)) {
            finished.add(i);
            setRanks((r) => {
              const next = [...r];
              next[i] = order.indexOf(i) + 1;
              return next;
            });
          }
        });
        const leader = positions.indexOf(Math.max(...positions));
        if (leader !== lastLeader) {
          lastLeader = leader;
          say(`${field[leader].name} 선두! 끝까지 지켜봐 주세요.`);
        }
        if (elapsed >= maxFinish) resolve();
        else rafRef.current = requestAnimationFrame(frame);
      };
      rafRef.current = requestAnimationFrame(frame);
    });
    runnerRefs.current.forEach((el) => el && (el.style.left = "100%"));
    setLastOrder(order.map((id) => field[id].name));
    setResults(order.map((id) => field[id]));
    setPhase("FINISH");
    say(`🏆 ${field[order[0]].name} 우승! 전체 순위를 확인해 주세요.`);
    setBusy(false);
    requestAnimationFrame(() => celebrate(firstResultRef.current));
  }

  const assign = () => {
    if (!lastOrder.length) return { ok: false, msg: "먼저 동물 경주를 끝까지 진행해 주세요!" };
    const rule = hostSettingsStore.get().rule;
    const ordered = rule === "low" ? [...lastOrder].reverse() : [...lastOrder];
    return assignHostsList(ordered, `동물 경주 ${rule === "low" ? "하위권 우선" : "상위권 우선"}`);
  };

  return (
    <GameLayout
      panel={
        <Panel
          step="01 / 출전 준비"
          title="우리 팀의 동물은?"
          summary={racers.map((r) => MASCOTS[r.animal] + " " + r.name).join("  ")}
          action={
            <Button variant="cta" className="h-12 w-full text-base" disabled={busy} onClick={startRace}>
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
                      onValueChange={(v) => setAnimalMap((m) => ({ ...m, [r.name]: Number(v) }))}
                    >
                      <SelectTrigger className="h-9! w-[118px] bg-field" aria-label={`${r.name} 동물 선택`}>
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
                    <span className="min-w-0 flex-1 font-bold break-words">{r.name}</span>
                    <RemoveButton name={r.name} disabled={!canRemove} onClick={() => remove(r.name)} />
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
        <StageHeader step="02 / 끝까지 응원해요" title="두근두근 동물 운동회" aside={<PhaseBadge>{phase}</PhaseBadge>} />
        <StatusLine text={status.text} error={status.error} />

        <div key={trackKey} className="mt-4 overflow-hidden rounded-[14px] border border-border bg-well py-2">
          {racers.map((r, i) => (
            <div
              key={r.name}
              className="grid min-h-[65px] grid-cols-[54px_1fr] items-center gap-5 border-b border-dashed border-border px-2.5 last:border-0 sm:grid-cols-[80px_1fr] sm:gap-2.5 sm:px-3.5"
            >
              <div className="text-xs font-bold break-words">{r.name}</div>
              <div
                className="relative mr-[22px] h-[60px] bg-[repeating-linear-gradient(90deg,transparent_0,transparent_calc(25%-1px),var(--color-border)_calc(25%-1px),var(--color-border)_25%)] after:absolute after:top-0 after:right-0 after:bottom-0 after:w-[7px] after:bg-[repeating-linear-gradient(0deg,var(--color-ink)_0_6px,var(--color-field)_6px_12px)] after:content-['']"
              >
                <span
                  ref={(el) => {
                    runnerRefs.current[i] = el;
                  }}
                  aria-label={`${r.name}의 ${ANIMAL_NAMES[r.animal]}`}
                  className="absolute top-[9px] left-0 z-[1] -translate-x-1/2 text-[26px] drop-shadow-[0_3px_0_#0002] sm:text-[30px]"
                >
                  {MASCOTS[r.animal]}
                </span>
                <span className="absolute top-5 -right-[23px] text-xs font-extrabold">{ranks[i] ? `${ranks[i]}위` : ""}</span>
              </div>
            </div>
          ))}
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
              {rank < 3 ? MEDALS[rank] : `${rank + 1}위`} {MASCOTS[r.animal]} {r.name}
            </li>
          ))}
        </ol>

        <HostAssignBar hint="경주 완료 후 호스트 당번표에 바로 반영할 수 있어요." label="경주 순위로 호스트 배정" onAssign={assign} />
      </Stage>
    </GameLayout>
  );
}
