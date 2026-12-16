"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { GameLayout, Hint, Panel, PhaseBadge, Stage, StageHeader, StatusLine } from "@/components/game-layout";
import { RemoveButton, RosterBox } from "@/components/roster-box";
import { cn } from "@/lib/utils";
import { ANIMAL_NAMES, MASCOTS } from "@/lib/constants";
import { celebrate } from "@/lib/celebrate";
import { prefersReducedMotion } from "@/lib/random";
import { useRoster } from "@/lib/roster";
import {
  EVENT_INFO,
  PLAIN,
  positionAt,
  rollTraits,
  simulateRace,
  statLine,
  traitById,
  winOdds,
  type EventKind,
  type RaceEvent,
  type Trait,
} from "@/lib/race-sim";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const MEDALS = ["🥇", "🥈", "🥉"];
/** Runner box width: the runner stops with its right edge on the finish line. */
const RUNNER_W = "2.25rem";
const runnerLeft = (p: number) => `calc((100% - ${RUNNER_W}) * ${p})`;
/** Playback time of the winner's run. */
const WINNER_MS = 6500;

const EVENT_TEXT: Record<EventKind, string> = {
  boost: "부스터 발동! 🚀",
  trip: "꽈당! 💫",
  nap: "출발선에서 꾸벅… 💤",
  slip: "바나나에 미끄러졌어요 🍌",
  flinch: "앞을 보고 움찔! 😨",
};

interface Racer {
  name: string;
  animal: number;
  trait: Trait;
  /** A trait was drawn for this race (stats on), including 평범한. */
  rolled: boolean;
}

const traitTag = (t: Trait) => `${t.emoji}${t.label}`;

export default function RaceGame() {
  const roster = useRoster();
  const [animalMap, setAnimalMap] = useState<Record<string, number>>({});
  /** Rolled trait per name; rerolled on every reset. */
  const [traitMap, setTraitMap] = useState<Record<string, string>>({});
  const [statsOn, setStatsOn] = useState(true);
  /** Keep traits and odds secret until the race is over. */
  const [hideStats, setHideStats] = useState(false);
  /** Win chance per name, for the field it was computed for. */
  const [odds, setOdds] = useState<Record<string, number>>({});
  const racers: Racer[] = roster.map((name, i) => ({
    name,
    animal: animalMap[name] ?? i % ANIMAL_NAMES.length,
    trait: statsOn && traitMap[name] ? traitById(traitMap[name]) : PLAIN,
    rolled: statsOn && Boolean(traitMap[name]),
  }));

  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState("READY");
  const [status, setStatus] = useState({ text: "동물을 고르고 출발해 주세요.", error: false });
  const [ranks, setRanks] = useState<(number | undefined)[]>([]);
  const [results, setResults] = useState<Racer[]>([]);
  const [trackKey, setTrackKey] = useState(0);
  const [countdown, setCountdown] = useState<string | null>(null);
  const [leader, setLeader] = useState(-1);
  const [shake, setShake] = useState(0);
  /** Traits and odds are masked until the results are in. */
  const secret = statsOn && hideStats && results.length === 0;

  const runnerRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const bodyRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const dustRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const eventRefs = useRef<(HTMLSpanElement | null)[]>([]);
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

  /** New traits for everyone, and the odds that go with them. */
  function reroll(names: readonly string[], on = statsOn) {
    const rolled = rollTraits(names.length);
    const map = Object.fromEntries(names.map((n, i) => [n, rolled[i].id]));
    setTraitMap(map);
    updateOdds(names, map, on);
  }

  function updateOdds(names: readonly string[], map: Record<string, string>, on: boolean) {
    const traits = names.map((n) => (on ? traitById(map[n]) : PLAIN));
    const chances = on ? winOdds(traits, 1000) : traits.map(() => 1 / names.length);
    setOdds(Object.fromEntries(names.map((n, i) => [n, chances[i]])));
  }

  // First roll after mount: random values must not be part of the server-rendered HTML.
  const rosterKey = roster.join("\n");
  const rolledFor = useRef<string | null>(null);
  useEffect(() => {
    if (rolledFor.current === rosterKey) return;
    rolledFor.current = rosterKey;
    const names = rosterKey.split("\n");
    const rolled = rollTraits(names.length);
    const map = Object.fromEntries(names.map((n, i) => [n, rolled[i].id]));
    const chances = winOdds(names.map((n) => traitById(map[n])), 1000);
    setTraitMap(map);
    setOdds(Object.fromEntries(names.map((n, i) => [n, chances[i]])));
  }, [rosterKey]);

  const resetBoard = (names: readonly string[] = roster) => {
    setRanks([]);
    setResults([]);
    setLeader(-1);
    setTrackKey((k) => k + 1);
    setPhase("READY");
    reroll(names);
    rolledFor.current = names.join("\n");
    say(
      !statsOn
        ? "준비 완료! 경주 시작을 눌러 주세요."
        : hideStats
          ? "비밀 수식어를 뽑았어요! 누가 무엇을 받았는지는 골인 후에 공개돼요."
          : "새 수식어를 뽑았어요! 예상 승률을 보고 경주 시작을 눌러 주세요.",
    );
  };

  function toggleHidden(on: boolean) {
    setHideStats(on);
    say(on ? "수식어와 승률을 숨겼어요. 경주가 끝나면 공개돼요." : "수식어와 예상 승률을 보여 줘요.");
  }

  function toggleStats(on: boolean) {
    setStatsOn(on);
    updateOdds(roster, traitMap, on);
    say(on ? "능력치를 켰어요. 수식어가 승률에 영향을 줘요." : "능력치를 껐어요. 모두 같은 확률로 달려요.");
  }

  async function startRace() {
    if (busy) return;
    const field = racers;
    // Commentary must not give away hidden traits.
    const masked = statsOn && hideStats;
    const who = (r: Racer) => (masked ? `${ANIMAL_NAMES[r.animal]} ${r.name}` : `${traitTag(r.trait)} ${ANIMAL_NAMES[r.animal]} ${r.name}`);
    setBusy(true);
    setRanks([]);
    setResults([]);
    setLeader(-1);
    setTrackKey((k) => k + 1);
    const race = simulateRace(field.map((r) => r.trait));
    const { order, finish, events } = race;
    const msPerStep = WINNER_MS / finish[order[0]];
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
    let quietUntil = 0; // keep an event message on screen for a moment
    const finished = new Set<number>();
    const shown = new Set<RaceEvent>();
    const hop = field.map(() => Math.random() * Math.PI);
    const prev = field.map(() => 0);
    const lastFinish = Math.max(...finish);
    await new Promise<void>((resolve) => {
      const started = performance.now();
      let last = started;
      const frame = (now: number) => {
        if (!aliveRef.current) return resolve();
        const elapsed = now - started;
        const dt = Math.max(1, now - last);
        last = now;
        const step = elapsed / msPerStep;
        const positions = field.map((_, i) => positionAt(race, i, step));

        // Event bubbles and commentary.
        for (const e of events) {
          const active = step >= e.from && step < e.to;
          const el = eventRefs.current[e.racer];
          if (active && !shown.has(e)) {
            shown.add(e);
            if (el) el.textContent = EVENT_INFO[e.kind].emoji;
            say(`${who(field[e.racer])}, ${EVENT_TEXT[e.kind]}`);
            quietUntil = elapsed + 1100;
          } else if (!active && shown.has(e) && el && el.textContent === EVENT_INFO[e.kind].emoji && step >= e.to) {
            el.textContent = "";
          }
        }

        field.forEach((_, i) => {
          const el = runnerRefs.current[i];
          if (el) el.style.left = runnerLeft(reduced ? 0 : positions[i]);
          const body = bodyRefs.current[i];
          const dust = dustRefs.current[i];
          if (finished.has(i)) return;
          // Speed relative to an average runner: >1 is a sprint, <1 is tiring or stuck.
          const speed = ((positions[i] - prev[i]) / dt) * WINNER_MS * 1.1;
          prev[i] = positions[i];
          if (!reduced && body) {
            hop[i] += dt * (0.004 + 0.016 * Math.min(speed, 2));
            const lift = Math.abs(Math.sin(hop[i])) * (2 + 6 * Math.min(speed, 2));
            const tilt = Math.sin(hop[i] * 2) * 6 + Math.min(speed, 2) * -5;
            const grow = speed > 1.4 ? 1.12 : 1;
            body.style.transform = `translateY(${-lift}px) rotate(${tilt}deg) scale(${grow})`;
          }
          if (!reduced && dust) dust.style.opacity = String(Math.min(0.9, Math.max(0, (speed - 1.15) * 1.6)));
          if (step >= finish[i]) {
            finished.add(i);
            if (body) body.style.transform = "";
            if (dust) dust.style.opacity = "0";
            const bubble = eventRefs.current[i];
            if (bubble) bubble.textContent = "";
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
          if (finished.size === 0 && elapsed >= quietUntil) say(`${field[lead].name} 선두! 끝까지 지켜봐 주세요.`);
        }
        if (!winnerAnnounced && finished.size > 0) {
          winnerAnnounced = true;
          const w = field[order[0]];
          say(`🏁 ${masked ? w.name : `${traitTag(w.trait)} ${w.name}`} 1등으로 골인!`);
        }
        if (step >= lastFinish) resolve();
        else rafRef.current = requestAnimationFrame(frame);
      };
      rafRef.current = requestAnimationFrame(frame);
    });
    if (!aliveRef.current) return;
    runnerRefs.current.forEach((el) => el && (el.style.left = runnerLeft(1)));
    eventRefs.current.forEach((el) => el && (el.textContent = ""));
    setLeader(-1);
    setResults(order.map((id) => field[id]));
    setPhase("FINISH");
    const w = field[order[0]];
    const chance = odds[w.name];
    const upset = statsOn && chance !== undefined && chance < 0.8 / field.length;
    say(
      upset
        ? `🎉 대역전! 예상 승률 ${Math.round(chance * 100)}%였던 ${traitTag(w.trait)} ${w.name} 우승!`
        : masked
          ? `🏆 ${w.name} 우승! 비밀 수식어를 공개합니다 — 결승 순위를 확인해 주세요.`
          : `🏆 ${w.name} 우승! 전체 순위를 확인해 주세요.`,
    );
    setBusy(false);
    requestAnimationFrame(() => celebrate(firstResultRef.current));
  }

  const oddsReady = roster.every((n) => odds[n] !== undefined);

  return (
    <GameLayout
      panel={
        <Panel
          step="01 / 출전 준비"
          title="우리 팀의 동물은?"
          summary={racers.map((r) => `${MASCOTS[r.animal]} ${r.name}`).join("  ")}
          action={
            <Button
              variant="cta"
              className="h-12 w-full text-base"
              disabled={busy}
              onClick={results.length ? () => resetBoard() : startRace}
            >
              {results.length ? (statsOn ? "🎲 새 수식어로 한 판 더" : "↻ 한 판 더 준비") : "🏁 경주 시작!"}
            </Button>
          }
        >
          <RosterBox disabled={busy} onMessage={say} onChange={(names) => resetBoard(names)}>
            {({ remove, canRemove }) => (
              <div className="mt-4 grid gap-2">
                {racers.map((r) => (
                  <div
                    key={r.name}
                    className="grid gap-1 rounded-[10px] border border-border bg-field px-2 py-1.5 text-[13px]"
                  >
                    <div className="flex items-center justify-between gap-1.5">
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
                      {oddsReady && (
                        <span className="text-xs font-extrabold whitespace-nowrap text-primary">
                          {secret ? "?%" : `${Math.round(odds[r.name] * 100)}%`}
                        </span>
                      )}
                      <RemoveButton name={r.name} disabled={!canRemove} onClick={() => remove(r.name)} />
                    </div>
                    {secret && traitMap[r.name] && (
                      <p className="px-1 text-[11px] leading-snug text-muted-foreground">
                        <b className="text-foreground">❓ 비밀 수식어</b> · 골인 후에 공개돼요
                      </p>
                    )}
                    {!secret && statsOn && traitMap[r.name] && (
                      <p className="px-1 text-[11px] leading-snug text-muted-foreground">
                        <b className="text-foreground">{traitTag(r.trait)}</b> · {statLine(r.trait)}
                        <br />
                        {r.trait.note}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </RosterBox>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <label className="flex cursor-pointer items-center gap-2 text-[13px] font-bold">
                <Checkbox checked={statsOn} disabled={busy} onCheckedChange={(v) => toggleStats(v === true)} />
                능력치 켜기
              </label>
              {statsOn && (
                <label className="flex cursor-pointer items-center gap-2 text-[13px] font-bold">
                  <Checkbox checked={hideStats} disabled={busy} onCheckedChange={(v) => toggleHidden(v === true)} />
                  🙈 골인까지 비밀
                </label>
              )}
            </div>
            {statsOn && (
              <Button variant="outline" size="sm" disabled={busy} onClick={() => resetBoard()}>
                🎲 수식어 다시 뽑기
              </Button>
            )}
          </div>
          <Hint>
            수식어는 판마다 무작위로 뽑혀서, 뽑기 전에는 모두 같은 확률이에요. 오른쪽 %는 1,000번 미리 달려 본 예상
            승률이에요.
            <br />
            능력치를 끄면 수식어 없이 모두 똑같은 확률로 달려요. 「골인까지 비밀」을 켜면 수식어와 승률이 경주가
            끝난 뒤에 공개돼요.
          </Hint>
        </Panel>
      }
    >
      <Stage>
        <StageHeader step="02 / 끝까지 응원해요" title="두근두근 동물 운동회" aside={<PhaseBadge>{phase}</PhaseBadge>} />
        <StatusLine text={status.text} error={status.error} />

        {/* Keyed by `shake` so the start-gun shake replays on every race. */}
        <div key={shake} className={cn("mt-4", shake > 0 && "motion-safe:animate-race-shake")}>
          <div key={trackKey} className="relative overflow-hidden rounded-[14px] border border-border bg-well py-2">
            {racers.map((r, i) => {
              const rank = ranks[i];
              return (
                <div
                  key={r.name}
                  className={cn(
                    "grid min-h-[65px] grid-cols-[58px_1fr_40px] items-center gap-2 border-b border-dashed border-border px-2.5 transition-colors last:border-0 sm:grid-cols-[88px_1fr_48px] sm:gap-2.5 sm:px-3.5",
                    leader === i && !rank && "bg-primary-soft/60",
                    rank === 1 && "bg-warn-soft motion-safe:animate-race-flash",
                  )}
                >
                  <div className="min-w-0 text-xs font-bold break-words">
                    {r.name}
                    {r.rolled && (
                      <span
                        key={secret ? "secret" : "shown"}
                        className={cn(
                          "block text-[10px] font-semibold text-muted-foreground",
                          !secret && hideStats && "text-primary motion-safe:animate-race-pop",
                        )}
                      >
                        {secret ? "❓ 비밀" : traitTag(r.trait)}
                      </span>
                    )}
                  </div>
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
                      <span
                        ref={(el) => {
                          eventRefs.current[i] = el;
                        }}
                        aria-hidden
                        className="pointer-events-none absolute -top-3 -right-3 text-base"
                      />
                      {leader === i && !rank && (
                        <span aria-hidden className="absolute -top-3 text-sm motion-safe:animate-race-pop">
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
                          rank <= 3 ? "text-xl leading-none sm:text-2xl" : "text-xs",
                          rank === 1 ? "bg-warn text-warn-ink" : rank <= 3 ? "bg-primary-soft" : "bg-field",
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
              <div aria-hidden className="pointer-events-none absolute inset-0 z-10 grid place-items-center bg-stage/40">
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
              {rank < 3 ? MEDALS[rank] : `${rank + 1}위`} {r.rolled && `${traitTag(r.trait)} `}
              {MASCOTS[r.animal]} {r.name}
              {r.rolled && odds[r.name] !== undefined && (
                <span className="mt-0.5 block text-xs font-medium text-muted-foreground">
                  {statLine(r.trait)} · 예상 승률 {Math.round(odds[r.name] * 100)}%
                </span>
              )}
            </li>
          ))}
        </ol>
      </Stage>
    </GameLayout>
  );
}
