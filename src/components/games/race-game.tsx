"use client";
import {useMatch,useReport,useGameOption,marksFor,describe,cue} from "@/lib/play";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ActionBar, CopyResult, GameLayout, Hint, Panel, PhaseBadge, Stage, StageHeader, StatusLine, showBoard } from "@/components/game-layout";
import { RemoveButton, RosterBox } from "@/components/roster-box";
import { cn } from "@/lib/utils";
import { ANIMAL_NAMES, MASCOTS, COLORS } from "@/lib/constants";
import { celebrate, flashScreen } from "@/lib/celebrate";
import { prefersReducedMotion, randomInt } from "@/lib/random";
import { useRoster } from "@/lib/roster";

import { BASE_STEPS, EVENT_INFO, positionAt, rollTraits, simulateRace } from "@/lib/race-sim";
import styles from "./race.module.css";
// Columns are sprint, middle distance and endurance. Each row has zero net advantage.
const traits = [
  [-3, -1, 4],
  [4, 0, -4],
  [1, 3, -4],
  [3, -2, -1],
  [-4, 1, 3],
  [0, 4, -4],
  [-2, -1, 3],
  [-4, 2, 2],
  [-2, 3, -1],
  [4, -3, -1],
];
const courses = [
  { name: "단거리", laps: 1, ms: 10500 },
  { name: "중거리", laps: 2, ms: 17500 },
  { name: "장거리", laps: 4, ms: 28500 },
];
type Racer = { name: string; animal: number };
const bonus = (value: number) => (value > 0 ? "+" : "") + value + "%";
const MEDALS = ["🥇", "🥈", "🥉"];

const skills = [
  { name: "🚀 출발 가속", start: 0 },
  { name: "⚡ 중반 돌파", start: 0.375 },
  { name: "🔥 막판 질주", start: 0.75 },
];
const windowSize = 0.25;
const boostPerPoint = 4;

const events = {
  storm: "폭풍 질주",
  gas: "방귀 추진",
  butterfly: "한눈팔기",
  ice: "빙결",
  rival: "승부욕",
  tired: "방전",
  shield: "보호막",
  block: "방어 성공",
  boost: "부스터",
  trip: "꽈당",
  nap: "꾸벅",
  slip: "미끄러짐",
  flinch: "움찔",
};

function racePlan(field: Racer[], course: number) {
  const rng = () => randomInt(1000000) / 1000000;
  const personalities = rollTraits(field.length, rng);
  const weather=randomInt(3);
  const entries = field.map(({ animal }, i) => ({
    weather,personality: personalities[i],
    strength: traits[animal][course],
    condition: (randomInt(1801) - 900) / 100,
    skill: skills[randomInt(skills.length)],
    power: 1 + randomInt(5),
  }));
  const simulation = simulateRace(personalities, rng, (i, progress) => {
    const { skill, power, strength, condition } = entries[i];
    const active = progress >= skill.start && progress < skill.start + windowSize;
    const terrain=weather===1?(progress<.4?.96:1):weather===2?(progress>.65?1.07:1):1;
    return terrain*(1 + (strength + condition) / 100) * (active ? 1 + (power * boostPerPoint) / 100 : 1);
  });
  const stepMs = courses[course].ms / BASE_STEPS;
  return entries.map((entry, i) => ({
    ...entry,
    simulation,
    stepMs,
    finish: simulation.finish[i] * stepMs,
    events: simulation.events.filter((e) => e.racer === i),
  }));
}
type Plans = ReturnType<typeof racePlan>;

// Equal lap progress on concentric lanes. Start at the middle of the near straight.
function locationOnTrack(laps: number, lane: number) {
  const r = 146 + lane * 56;
  const arc = Math.PI * 202;
  const d = (((laps % 1) + 1) % 1) * (800 + 2 * arc);
  if (d < 200) return [500 + d, 300 + r];
  if (d < 200 + arc) {
    const a = (d - 200) / 202;
    return [700 + r * Math.sin(a), 300 + r * Math.cos(a)];
  }
  if (d < 600 + arc) return [700 - (d - 200 - arc), 300 - r];
  if (d < 600 + 2 * arc) {
    const a = (d - 600 - arc) / 202;
    return [300 - r * Math.sin(a), 300 - r * Math.cos(a)];
  }
  return [300 + d - 600 - 2 * arc, 300 + r];
}

type Heat = { field: Racer[]; plans: Plans; course: number; reduced: boolean };
function AwardLights() {
  return (
    <svg className={styles.lights} aria-hidden="true" viewBox="0 0 500 300">
      <path fill="#fff5d324" d="M45 0h17l216 245H130zM455 0h-17L222 245h148z" />
      {Array.from({ length: 52 }, (_, i) => {
        const x = ((i * 137) % 480) + 10,
          y = ((i * 79) % 260) + 10;
        const color = ["#ffe790", "#6eedff", "#fc95c5", "#fff", "#bdabff"][i % 5];
        return (
          <g key={i} transform={`translate(${x} ${y}) rotate(${i * 47})`} fill={color}>
            {i % 4 === 0 ? (
              <path d="M0 -8Q1 -1 6 0Q1 1 0 8Q-1 1 -6 0Q-1 -1 0 -8" />
            ) : (
              <rect x="-1.5" y="-4" width="3" height="8" rx="1" />
            )}
          </g>
        );
      })}
    </svg>
  );
}

function Circuit({
  racers,
  heat,
  onFinish,
  preview,
  boardRef,
  idle,
  bar,
  copy,
}: {
  /** Waiting for an action: shows the course or the podium over the track. */
  idle: boolean;
  /** Action bar, placed right under the track. */
  bar: React.ReactNode;
  copy?: string;
  preview: boolean;
  boardRef: React.Ref<HTMLDivElement>;
  racers: Racer[];
  heat: Heat | null;
  onFinish: () => void;
}) {
  const [elapsed, setElapsed] = useState(-2400);
  const course = heat && courses[heat.course];
  const times = heat?.plans.map((p) => p.finish).sort((a, b) => a - b) ?? [];
  const gap = times[1] - times[0];
  const close = gap <= 350;
  const slowStart = times[0] - 550;
  const slowSpan = heat && !heat.reduced && close ? 550 + gap : 0;
  const end = heat ? Math.max(...heat.plans.map((p) => p.finish)) : 0;
  const finishEvent = useEffectEvent(onFinish);
  useEffect(() => {
    if (!heat || preview) return;
    const start = performance.now() + 2400;
    let last = -Infinity;
    let frame = 0;
    function update(t: number) {
      const real = t - start;
      // Stretch only playback. Recorded times and positions stay on the simulation clock.
      const time = real - (Math.min(slowSpan * 3, Math.max(0, real - slowStart)) * 2) / 3;
      if (time >= end) {
        setElapsed(end);
        finishEvent();
        return;
      }
      if (time - last >= (heat?.reduced ? 200 : 30)) {
        setElapsed(time);
        last = time;
      }
      frame = requestAnimationFrame(update);
    }
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [heat, end, preview, slowStart, slowSpan]);

  const started = elapsed >= 0;
  const done = started && elapsed >= end;
  const rows = racers
    .map((r, i) => {
      const plan = heat?.plans[i];
      const step = plan ? Math.max(0, elapsed) / plan.stepMs : 0;
      const progress = plan ? (elapsed >= plan.finish ? 1 : positionAt(plan.simulation, i, step)) : 0;
      const event = plan?.events.find((e) => step >= e.from - 1 && step < e.to - 1);
      const skillActive = plan && progress >= plan.skill.start && progress < plan.skill.start + windowSize;
      const action = started && progress < 1 ? (event?.kind ?? (skillActive ? "skill" : undefined)) : undefined;
      const passStep = Math.max(0, step - 420 / (plan?.stepMs ?? 1));
      const passed =
        plan &&
        started &&
        progress < 1 &&
        step > 3 &&
        racers.some(
          (_, j) =>
            i !== j &&
            positionAt(plan.simulation, j, passStep) > positionAt(plan.simulation, i, passStep) &&
            positionAt(plan.simulation, j, step) < progress,
        );
      const cue =
        action && plan
          ? action === "skill"
            ? plan.skill.name
            : EVENT_INFO[action].emoji + " " + events[action]
          : "";
      return {
        ...r,
        i,
        progress,
        action,
        passed,
        cue,
        plan,
        time: plan?.finish ?? 0,
      };
    })
    .sort((a, b) => b.progress - a.progress || (started ? a.time - b.time : 0));
  const lead = rows[0];
  const laps = course?.laps ?? 1;
  // Space the miniature markers in each lane without changing the race clock or ranking.
  const behind = [Infinity, Infinity, Infinity];
  const markers = rows.map(({ i, progress }) => {
    if (progress === 1) return null;
    const lane = i % 3;
    const travel = heat?.reduced ? 0 : progress;
    const gap = (lane === 0 ? 98 : 78) / 2070;
    const offset = (Math.floor(i / 3) * 98 + 35) * (1 - Math.min(travel * 8, 1));
    const position = Math.min(travel * laps - offset / 2070, behind[lane] - gap);
    behind[lane] = position;
    return locationOnTrack(position, lane);
  });
  const count = Math.ceil(-elapsed / 800);
  const distance = 400 * laps;
  const finalLap = started && lead.progress >= 1 - 1 / laps;
  const slow = slowSpan > 0 && elapsed >= slowStart && elapsed < times[1];
  const featured = rows.find((r) => r.action && r.action !== "skill");
  const commentary = !started
    ? ""
    : lead.progress === 1
      ? close
        ? "📸 " + Math.round(gap) + "ms 차이!"
        : "🏁 " + lead.name + " 우승!"
      : slow
        ? "📸 초접전!"
        : elapsed < 700
          ? "출발!"
          : lead.passed
            ? lead.name + " 선두!"
            : featured
              ? featured.name + " " + featured.cue
              : "👑 " + lead.name + " 선두";
  const caption = !course
    ? "거리 추첨"
    : done
      ? "FINISH"
      : !started
        ? course.name
        : lead.progress === 1
          ? "결승선"
          : finalLap
            ? `남은 거리 ${Math.ceil((1 - lead.progress) * distance)}m`
            : Math.floor(lead.progress * laps) + 1 + " / " + laps + " 바퀴";
  const display = !course
    ? "1 · 2 · 4 바퀴"
    : done
      ? "🏆 " + lead.name
      : !started
        ? distance + "m" + (preview ? "" : " · " + count)
        : Math.floor(lead.progress * distance) + " m";
  return (
    <>
      <div ref={boardRef} className={cn(styles.stadium, "scroll-mt-4 scroll-mb-3")}>
        {heat && heat.plans[0].weather === 1 && <div aria-hidden="true" className="weather-overlay weather-rain" />}
        {heat && heat.plans[0].weather === 2 && <div aria-hidden="true" className="weather-overlay weather-wind" />}
        <svg viewBox="0 0 1000 600" aria-hidden="true" className={styles.track}>
          <defs>
            <linearGradient id="clay" x2="0" y2="1">
              <stop stopColor="#b34238" />
              <stop offset=".55" stopColor="#ef845b" />
              <stop offset="1" stopColor="#d65c3f" />
            </linearGradient>
            <pattern id="finish" patternUnits="userSpaceOnUse" width="24" height="24">
              <rect width="24" height="24" fill="white" />
              <path d="M0 0h12v12H0zM12 12h12v12H12z" fill="#28243c" />
            </pattern>
          </defs>
          <rect x="98" y="110" width="804" height="404" rx="202" stroke="#752f26" strokeWidth="174" fill="none" />
          <rect
            x="98"
            y="98"
            width="804"
            height="404"
            rx="202"
            stroke="url(#clay)"
            strokeWidth="168"
            fill="none"
          />
          {[118, 174, 230, 286].map((r) => (
            <rect
              key={r}
              x={300 - r}
              y={300 - r}
              width={400 + r * 2}
              height={r * 2}
              rx={r}
              stroke="#fff5d9"
              strokeWidth="4"
              fill="none"
            />
          ))}
          <path d="M488 418h24v168h-24z" fill="url(#finish)" />
          {[0, 1, 2].map((i) => (
            <path key={i} d={`M${580 + i * 42} 81 l-14 15 14 15`} stroke="#fff6" strokeWidth="8" fill="none" />
          ))}
        </svg>
        {!idle && finalLap && lead.progress > 0.93 && (
          <div aria-hidden className={styles.tape} data-broken={lead.progress === 1}>
            <i />
            <i />
          </div>
        )}
        {!idle && (
          <div className={styles.infield}>
            {!started && (
              <span className={styles.signals} aria-hidden>
                {[3, 2, 1].map((n) => (
                  <i key={n} data-lit={count <= n} />
                ))}
              </span>
            )}
            <span>{caption}</span>
            <strong className={styles.message}>{commentary || display}</strong>
          </div>
        )}
        {idle && (
          <div className={cn(styles.dim, done && styles.ceremony)}>
            {done && <AwardLights />}
            {done ? (
              <>
              <p className="sr-only" role="status" aria-live="polite">
                {`경주 완료! 1위 ${rows[0].name} ${(rows[0].time / 1000).toFixed(2)}초`}
              </p>
              <ol aria-label="시상대" className={styles.podium}>
                {rows.slice(0, 3).map(({ name, animal, time }, index) => (
                  <li key={name} aria-label={`${index + 1}위 ${name} ${(time / 1000).toFixed(2)}초`}>
                    <span aria-hidden="true">
                      {MASCOTS[animal]}
                      {index === 0 && <i>👑</i>}
                    </span>
                    <b title={name}>{name}</b>
                    <small>{(time / 1000).toFixed(2)}초</small>
                    <div className={styles.plinth} aria-hidden="true">
                      <svg viewBox="0 0 90 34">
                        {[false, true].map((mirror) => (
                          <g key={String(mirror)} transform={mirror ? "translate(90) scale(-1 1)" : undefined}>
                            <path d="M34 31 Q15 24 19 5" stroke="currentColor" fill="none" strokeWidth="1.6" />
                            {[0, 1, 2, 3].map((n) => (
                              <path
                                key={n}
                                transform={`translate(${[19, 20, 23, 28][n]} ${8 + n * 6}) rotate(${-15 * n})`}
                                d="M0 2Q-7 0 -6 -6Q0 -4 0 2 M0 2Q6 0 6 -6Q0 -4 0 2"
                              />
                            ))}
                          </g>
                        ))}
                      </svg>
                      {index + 1}
                    </div>
                  </li>
                ))}
              </ol>
              </>
            ) : (
              <strong aria-live="polite">
                {course ? course.name + " · " + distance + "m · " + laps + "바퀴" : "어떤 코스를 달릴까요?"}
              </strong>
            )}
          </div>
        )}
        {rows.map(({ i, name, animal, action, cue, passed }, index) => {
          const marker = markers[index];
          if (!marker) return null;
          const [x, y] = marker;
          const [px, py] = locationOnTrack(rows[index].progress * laps - 0.008, i % 3);
          const [tx, ty] = locationOnTrack(rows[index].progress * laps, i % 3);
          return (
            <span
              key={name}
              className={styles.runner}
              data-action={action}
              data-surge={passed || (started && elapsed < 600)}
              aria-label={name + " · " + ANIMAL_NAMES[animal]}
              style={{
                left: x / 10 + "%",
                top: y / 6 + "%",
                zIndex: Math.round(y),
                backgroundColor: COLORS[i],
                transform: "translate(-50%,-62%) scale(" + (0.82 + y / 1800) + ")",
              }}
            >
              <span className={started ? styles.stride : undefined}>{MASCOTS[animal]}</span>
              {started && index === 0 && (
                <i className={styles.crown} aria-label="선두">
                  👑
                </i>
              )}
              {passed && !heat?.reduced && (
                <small
                  aria-hidden
                  className={styles.trail}
                  style={{ transform: "rotate(" + Math.atan2(ty - py, tx - px) + "rad)" }}
                />
              )}
              <b>{i + 1}</b>
              {cue && index === 0 && <em aria-hidden="true">{cue.split(" ")[0]}</em>}
            </span>
          );
        })}
      </div>
      {bar}
      <div className="mt-4 flex min-h-10 flex-wrap items-center justify-between gap-2 text-sm font-bold">
        <h3 className="flex items-center gap-1">
          {done ? "🏆 결승 순위" : started ? "실시간 순위" : "출전 명단"}
          {done && copy && <CopyResult text={copy} />}
        </h3>
        <span>
          {done && close
            ? "📸 " + Math.round(gap) + "ms 차이"
            : course
              ? course.name +
                " · " +
                (started && !done ? Math.floor(lead.progress * distance) + "/" : "") +
                distance +
                "m"
              : "단거리 / 중거리 / 장거리"}
        </span>
      </div>
      <ol className={styles.list}>
        {rows.map(({ name, i, animal, progress, time, plan, cue, passed }, rank) => {
          const row = (
            <>
              {started && (
                <span className={styles.rank}>
                  <span aria-hidden="true">{done && MEDALS[rank] ? MEDALS[rank] : rank + 1 + "위"}</span>
                  <span className="sr-only">{rank + 1}위</span>
                </span>
              )}
              <span className={styles.bib} style={{ borderColor: COLORS[i] }}>
                {i + 1}
              </span>
              <span className={styles.name}>
                <span>{MASCOTS[animal]}</span>
                {name}
              </span>
              {started && (
                <span className={styles.record}>
                  {!done && <small className={styles.cue}>{passed ? "↑ 추월" : cue}</small>}
                  {progress === 1 ? (time / 1000).toFixed(2) + "초" : Math.floor(progress * distance) + "m"}
                </span>
              )}
              {started && !done && (
                <span className={styles.meter} style={{ width: progress * 100 + "%", background: COLORS[i] }} />
              )}
            </>
          );
          return (
            <li key={name} className={cn(styles.entry, started && !rank && styles.first)}>
              {done && heat && plan ? (
                <details>
                  <summary className={cn(styles.row, styles.ranked)}>{row}</summary>
                  <span className={styles.stats}>
                    <span className={styles.trait}>
                      {plan.personality.emoji} {plan.personality.label} · {plan.personality.note}
                    </span>
                    <span>
                      거리 적성 <b>{bonus(traits[animal][heat.course])}</b>
                    </span>
                    <span>
                      컨디션 <b>{bonus(plan.condition)}</b>
                    </span>
                    <span>
                      {plan.skill.name}{" "}
                      <b>
                        {plan.power}P · +{plan.power * boostPerPoint}%
                      </b>
                    </span>
                  </span>
                </details>
              ) : (
                <div className={cn(styles.row, started && styles.ranked)}>{row}</div>
              )}
            </li>
          );
        })}
      </ol>
    </>
  );
}

export default function RaceGame() {
 const report=useReport("race");
 const match=useMatch();
  const today=useRoster();
 const roster=match?.players??today;
  const [animalMap, setAnimalMap] = useGameOption<Record<string, number>>("animals", {});
  const racers = roster.map((name, i) => ({ name, animal: animalMap[name] ?? i % ANIMAL_NAMES.length }));

  const [round, setRound] = useState(0);
  const [heat, setHeat] = useState<Heat | null>(null);
  const [done, setDone] = useState(false);
  const [preview, setPreview] = useState(false);
  const busy = !!heat && !done && !preview;
  const [status, setStatus] = useState({ text: "", error: false });
  const board = useRef<HTMLDivElement>(null);
  const say = (text: string, error = false) => setStatus({ text, error });
  const resetBoard = (message = "출전 명단이 바뀌었어요. 다시 추첨해 주세요.") => {
    setHeat(null);
    setPreview(false);
    setDone(false);
    setReplay(false);
    say(message);
  };
  const [replay, setReplay] = useState(false);
  function finish() {
    setDone(true);
    const times = heat?.plans.map((p) => p.finish).sort((a, b) => a - b) ?? [];
    if (!heat?.reduced && times.length >= 2 && times[1] - times[0] <= 350) {
      flashScreen("white");
    }
    if (!heat?.reduced) celebrate(board.current, "fireworks");
    if (heat && !replay) {
      const marks = marksFor(
        heat.field.map((r) => r.name),
        heat.plans.map((p) => p.finish / 1000),
        true,
      );
      report(courses[heat.course].name + " · " + describe(marks, "초"), marks);
    } else if (heat && replay) {
      cue("win");
    }
  }
  function drawRace() {
    if (busy) return;
    const course =
      preview && heat
        ? (heat.course + 1 + randomInt(courses.length - 1)) % courses.length
        : randomInt(courses.length);
    setDone(false);
    setReplay(false);setPreview(true);
    setRound((n) => n + 1);
    setHeat({ field: racers, course, plans: racePlan(racers, course), reduced: prefersReducedMotion() });
    say("");
    if (!preview) showBoard(board.current);
  }
  const optionsDisabled = busy || Boolean(match?.optionsLocked);
  const animalSelect = (r: Racer) => (
    <Select
      value={String(r.animal)}
      disabled={optionsDisabled}
      onValueChange={(v) => {
        setAnimalMap({ ...animalMap, [r.name]: Number(v) });
        resetBoard("동물이 바뀌었어요. 다시 추첨해 주세요.");
      }}
    >
      <SelectTrigger className="h-10! w-[118px] bg-field" aria-label={`${r.name} 동물 선택`}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {ANIMAL_NAMES.map((a, j) => (
          <SelectItem key={a} value={String(j)}>
            <span>
              {MASCOTS[j]} {a}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
  const summary =
    done && heat
      ? courses[heat.course].name +
        " · " +
        describe(
          marksFor(
            heat.field.map((r) => r.name),
            heat.plans.map((p) => p.finish / 1000),
            true,
          ),
          "초",
        )
      : undefined;
  return (
    <GameLayout
      cupOptions={
        <div className="flex flex-wrap gap-2">
          {racers.map((r) => (
            <div key={r.name} className="flex items-center gap-2 text-[13px] font-bold">
              {animalSelect(r)}
              {r.name}
            </div>
          ))}
        </div>
      }
      panel={
        <Panel
          step="01 / 출전 준비"
          title="우리 팀의 동물은?"
          summary={`참가자 ${racers.length}명 · 동물 선택`}
          resetDisabled={busy}
          onReset={() => {
            setAnimalMap({});
            resetBoard("동물 선택을 기본으로 되돌렸어요.");
          }}
        >
          <RosterBox disabled={busy} onMessage={say} onChange={() => resetBoard()}>
            {({ remove, canRemove }) => (
              <div className="mt-4 grid gap-2">
                {racers.map((r) => (
                  <div
                    key={r.name}
                    className="flex items-center justify-between gap-1.5 rounded-lg border border-border bg-field px-2 py-1.5 text-[13px]"
                  >
                    {animalSelect(r)}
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
            단거리 400m · 중거리 800m · 장거리 1,600m. 다시 뽑으면 거리와 참가자별 컨디션, 특수 능력을 모두 새로
            추첨해요.
          </Hint>
        </Panel>
      }
    >
      <Stage>
        <div>
          <StageHeader
            title={heat?["☀️ 맑음","🌧️ 비 · 초반 감속","🌬️ 순풍 · 후반 가속"][heat.plans[0].weather]:"타원 트랙 레이스"}
            aside={<PhaseBadge>{done ? "FINISH" : heat ? courses[heat.course].name : "READY"}</PhaseBadge>}
          />
          <Circuit
            idle={!busy}
            copy={match ? undefined : summary}
            bar={
              <ActionBar
                guardMount={preview}
                lockKey={preview ? "preview" : busy ? "run" : done ? "done" : "ready"}
                left={{ label: "↺ 처음부터", disabled: !heat || busy, onClick: () => resetBoard("") }}
                main={
                  preview
                    ? { label: "🏁 경주 시작!", onClick: () => { cue("count"); setPreview(false); showBoard(board.current); } }
                    : busy
                      ? { label: "🏁 경주 중…", disabled: true }
                      : { label: done ? "↻ 새 경주 추첨" : "🎲 경주 추첨", onClick: drawRace }
                }
                right={
                  preview
                    ? { label: "🎲 다시 뽑기", onClick: drawRace }
                    : done && !match
                      ? { label: "▶ 리플레이", onClick: () => { setReplay(true); setRound((n) => n + 1); setDone(false); } }
                      : { label: done ? "▶ 리플레이" : "🎲 다시 뽑기", disabled: true }
                }
              />
            }
            preview={preview}
            key={heat ? round : "ready"}
            racers={heat?.field ?? racers}
            heat={heat}
            onFinish={finish}
            boardRef={board}
          />
          {status.text && <StatusLine text={status.text} error={status.error} />}
        </div>
      </Stage>
    </GameLayout>
  );
}
