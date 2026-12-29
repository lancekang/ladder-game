"use client";
import {useMatch,useReport,useGameOption,marksFor,describe,cue} from "@/lib/play";
import { celebrate, flashScreen, shake, shockwave } from "@/lib/celebrate";

import { LiveBoard } from "@/components/live-board";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ActionBar, GameLayout, Panel, Stage, StageOverlay } from "@/components/game-layout";
import { RosterBox } from "@/components/roster-box";
import { Button } from "@/components/ui/button";
import { useRoster } from "@/lib/roster";
import { randomInt, shuffled } from "@/lib/random";

type Game = "croc" | "reaction";
type Round = { players: string[]; triple: boolean; restart: () => void; quit: (ask: boolean) => void };
/** Same height in every state, so the action bar under it never moves. */
const BOARD = "relative flex min-h-[316px] min-w-0 rounded-2xl scroll-mt-4 scroll-mb-3 flex-col gap-4";
const rules = {
  croc: "누르고 있는 동안 점수가 올라가요. 악어가 입을 닫기 전에 떼면 점수 확정! 표정에 속지 마세요. 물리면 0점이에요.",
  reaction:
    "한 사람씩 준비를 누르고 초록불에 화면을 누르세요. 미리 누르면 500ms가 추가되고 다시 도전해요. 가장 빠른 사람이 승리!",
};

export default function PassGame({ game }: { game: Game }) {
  const match=useMatch();const today=useRoster();const roster=match?.players??today;
  const [excluded, exclude] = useState<string[]>([]);
  const [triple, setTriple] = useGameOption("triple", false);
  const [round, bump] = useState(0);
  const [players, setPlayers] = useState<string[]>([]);
  const selected = roster.filter((n) => !excluded.includes(n));
  const playing = players.length > 0;
  const stage = useRef<HTMLDivElement>(null);
  const Play = { croc: Croc, reaction: Reaction }[game];
  // Measure after mounting the scoreboard, when the page is tall enough to scroll.
  useLayoutEffect(() => {
    if (playing) stage.current?.scrollIntoView({block: "start"});
  }, [playing, round]);
  function start() {
    bump((n) => n + 1);
    setPlayers(shuffled(playing ? players : selected));
  }
  const quit = (ask: boolean) => {
    if (!ask || confirm("이번 판을 끝내고 처음으로 돌아갈까요?")) setPlayers([]);
  };
  const options = game === "reaction" && (
    <div className="play-actions">
      <button type="button" disabled={playing || match?.optionsLocked} aria-pressed={triple} onClick={() => setTriple(!triple)}>
        {triple ? "✓ " : ""}3회 평균 · 노란 가짜 신호 주의
      </button>
    </div>
  );
  return (
    <GameLayout
      cupOptions={options}
      panel={
        <Panel
          title="이번 판 참가자"
          step="01 / 명단"
          summary={playing ? "진행 중 · " + players.length + "명" : selected.length + "명 선택"}
          resetDisabled={playing}
          onReset={() => {
            exclude([]);
            setTriple(false);
          }}
        >
          <p className="mb-3 text-sm">이름을 눌러 이번 판에서만 빼거나 넣어요.</p>
          <div className="mb-4 flex flex-wrap gap-2">
            {roster.map((n) => (
              <Button
                key={n}
                disabled={playing}
                aria-pressed={selected.includes(n)}
                variant={selected.includes(n) ? "soft" : "outline"}
                className="h-auto min-h-11 max-w-full whitespace-normal break-all"
                onClick={() => exclude(selected.includes(n) ? [...excluded, n] : excluded.filter((x) => x !== n))}
              >
                {selected.includes(n) && "✓ "}
                {n}
              </Button>
            ))}
          </div>
          {options && <div className="mb-4">{options}</div>}
          <details>
            <summary className="mb-2 cursor-pointer text-sm font-bold">전체 게임 공통 명단 관리</summary>
            <RosterBox
              disabled={playing}
              onMessage={(msg, error) => (error ? toast.error(msg) : toast.success(msg))}
            />
          </details>
        </Panel>
      }
    >
      <div ref={stage} className="pass-stage flex min-w-0 flex-col scroll-mt-2 scroll-mb-3">
        <Stage className="flex-1 text-center [overflow-wrap:anywhere]">
          {playing ? (
            <Play key={round} players={players} triple={triple} restart={start} quit={quit} />
          ) : (
            <>
              <div className="my-auto space-y-4 py-4">
                <div aria-hidden className="text-6xl">{game === "croc" ? "🐊" : "🚦"}</div>
                <h2 className="text-xl font-black">{game === "croc" ? "물리기 전에 손을 떼세요!" : "초록불이 켜지면 탭!"}</h2>
                <p className="mx-auto max-w-md text-sm leading-relaxed text-subtle">{rules[game]}</p>
                <div className="flex flex-wrap justify-center gap-2">
                  {selected.length ? selected.map(name => <span key={name} className="rounded-sm bg-secondary px-3 py-1.5 text-sm font-bold text-secondary-foreground">{name}</span>) : "참가자를 선택하세요"}
                </div>
              </div>
              <ActionBar
                lockKey="start"
                left={{ label: "↺ 처음부터", disabled: true }}
                main={{
                  label: selected.length < 2 ? "2명 이상 선택하세요" : selected.length + "명 · 순서 섞고 시작",
                  disabled: selected.length < 2,
                  onClick: start,
                }}
              />
            </>
          )}
        </Stage>
      </div>
    </GameLayout>
  );
}

function Reaction({ players, triple, restart, quit }: Round) {
 const report=useReport("reaction");
 const match=useMatch();
 const [samples,sample]=useState<number[]>([]);
 const [fake,flash]=useState(false);
 const flashTimer=useRef(0);
  const [records, save] = useState<{ name: string; value: number; detail?: string }[]>([]);
  const times = records.map(m => m.value);
  const [penalties, setPenalties] = useState(0);
  const [phase, change] = useState<"ready" | "wait" | "go">("ready");
  const [penalty, add] = useState(0);
  const timer = useRef<number>(0);
  const signal = useRef(0);
  const padRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    function cancel() {
      if (document.hidden) {
        clearTimeout(flashTimer.current);flash(false);clearTimeout(timer.current);
        change("ready");
      }
    }
    document.addEventListener("visibilitychange", cancel);
    return () => {
      clearTimeout(timer.current);
      clearTimeout(flashTimer.current);document.removeEventListener("visibilitychange", cancel);
    };
  }, []);
  function tap(now: number) {
    if (phase === "ready") {
      padRef.current?.parentElement?.scrollIntoView({block: "nearest"});
      cue("tap");
      change("wait");
      if(triple&&randomInt(2))flashTimer.current=window.setTimeout(()=>flash(true),850);
      timer.current = window.setTimeout(
        () => {
          flash(false);signal.current = performance.now();
          cue("bell");
          shockwave(padRef.current, "#4ade80", 170);
          change("go");
        },
        1500 + randomInt(3001),
      );
    } else if (phase === "wait") {
      clearTimeout(timer.current);
      clearTimeout(flashTimer.current);flash(false);add(penalty + 500);
      cue("bell");
      flashScreen("boom");
      shake(padRef.current, 1.1);
      change("ready");
    } else {
      cue("tap");
      celebrate(padRef.current, "spark");
      const values=[...samples,Math.round(now-signal.current)+penalty];
      if(triple&&values.length<3){sample(values);setPenalties(penalties + penalty);add(0);change("ready");return}
      sample([]);
      const next=[...times,Math.round(values.reduce((a,b)=>a+b,0)/values.length)];
      const totalPenalty = penalties + penalty;
      const detail = [
        triple && "3회 평균 · " + values.join(" / ") + "ms",
        totalPenalty && "페널티 +" + totalPenalty + "ms 포함",
      ].filter(Boolean).join(" · ");
      save([...records, {name: players[times.length], value: next[next.length-1], detail}]);
      setPenalties(0);
      if(next.length===players.length){
        celebrate(padRef.current, "fireworks");
        const marks=marksFor(players,next,true);report(describe(marks,"ms"),marks)
      }
      add(0);
      change("ready");
    }
  }
  const best = Math.min(...times);
  const done = times.length === players.length;
  const summary = done ? describe(marksFor(players, times, true), "ms") : "";
  return (
    <div className="grid flex-1 gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
      <div className={BOARD}>
        {done && !match && (
          <StageOverlay
            title={"🏆 " + players.filter((_, i) => times[i] === best).join(" · ") + " 승리!"}
            description={best + "ms"}
            copy={summary}
          />
        )}
        <h2 className="grid min-h-9 place-items-center text-lg font-black">
          {done ? "모든 도전 완료!" : `${players[times.length]} 님 차례 · ${times.length + 1}/${players.length}`}
        </h2>
        <button
          ref={padRef}
          disabled={done}
          className={
            "signal-pad min-h-56 w-full flex-1 touch-manipulation rounded-2xl border-2 border-ink text-3xl font-black " +
            (phase === "go"
              ? "bg-green-400 text-black"
              : phase === "wait"
                ? fake?"bg-yellow-400 text-black":"bg-red-800 text-white"
                : "bg-primary text-primary-foreground")
          }
          aria-live="polite"
          onPointerDown={(e) => {
            if (!done && e.isPrimary && e.button === 0) tap(performance.now());
          }}
          onClick={(e) => {
            if (!done && !e.detail) tap(performance.now());
          }}
        >
          {done ? "🏆 " + players.filter((_, i) => times[i] === best).join(" · ") + " " + best + "ms" : phase === "ready" ? "준비되면 탭" : phase === "wait" ? fake?"아직이에요!":"기다려요…" : "지금!"}
        </button>
        <p role="status" className="min-h-6 text-sm">
          {done ? "" : [triple && `${samples.length + 1}/3회 ${samples.map((v) => v + "ms").join(" · ")}`, penalty > 0 && `너무 빨랐어요! 누적 페널티 +${penalty}ms`].filter(Boolean).join(" · ")}
        </p>
      </div>
      <ActionBar
        guardMount
        lockKey={done ? "done" : "play"}
        tone={phase === "ready" ? "accent" : "hot"}
        left={{ label: "↺ 처음부터", onClick: () => quit(!done) }}
        main={
          done
            ? { label: "↻ 한 판 더", onClick: restart }
            : {
                label: phase === "ready" ? "준비되면 탭" : phase === "wait" ? "기다려요…" : "지금!",
                onPointerDown: (e) => {
                  if (e.isPrimary && e.button === 0) tap(performance.now());
                },
                onClick: (e) => {
                  if (!e.detail) tap(performance.now());
                },
              }
        }
      />
      <LiveBoard players={players} marks={records} unit="ms"
        active={players[times.length]} latest={players[times.length - 1]} />
    </div>
  );
}

function Croc({ players, restart, quit }: Round) {
  const report = useReport("croc");
  const match = useMatch();
  const [scores, save] = useState<number[]>([]);
  const [feint,blink]=useState(0);
  const [elapsed, tick] = useState(0);
  const [result, show] = useState<number | null>(null);
  const run = useRef<{ start: number; limit: number } | null>(null);
  const frame = useRef(0);
  const jawRef = useRef<HTMLDivElement>(null);
  useEffect(
    () => () => {
      run.current = null;
      cancelAnimationFrame(frame.current);
    },
    [],
  );

  function finish() {
    const active = run.current;
    if (!active) return;
    run.current = null;
    cancelAnimationFrame(frame.current);
    const ms = performance.now() - active.start;
    const score = ms >= active.limit ? 0 : Math.max(1, Math.floor(ms / 10));
    tick(Math.min(ms, active.limit));
    show(score);
    if (score === 0) {
      cue("bell");
      flashScreen("boom");
      shake(jawRef.current, 1.7);
      celebrate(jawRef.current, "boom");
    } else {
      cue("tap");
      celebrate(jawRef.current, "spark");
    }
    const next=[...scores,score];save(next);
    if(next.length===players.length){
      const bestScore=Math.max(...next);
      if(bestScore>0)celebrate(jawRef.current,"fireworks");
      const marks=marksFor(players,next);report(describe(marks,"점"),marks)
    }
  }

  function animate() {
    const active = run.current;
    if (!active) return;
    const ms = performance.now() - active.start;
    if (ms >= active.limit) return finish();
    tick(ms);
    frame.current = requestAnimationFrame(animate);
  }

  function play() {
    if (result !== null) return;
    if (!run.current) {
      blink(600+randomInt(900));
      run.current = { start: performance.now(), limit: 1400 + randomInt(2601) };
      frame.current = requestAnimationFrame(animate);
    }
  }

  const marks = useMemo(() => scores.map((value, i) => ({
    name: players[i], value, detail: value === 0 ? "🐊 물렸어요" : undefined,
  })), [players, scores]);
  const done = scores.length === players.length;
  const best = Math.max(...scores);
  const unit = "점";
  const summary = done ? describe(marksFor(players, scores), unit) : "";
  const player = players[scores.length - (result === null ? 0 : 1)];
  const bitten = result === 0;
  return (
    <div className="grid flex-1 gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
      <div className={BOARD}>
        <h2 className="grid min-h-9 place-items-center text-lg font-black">
          {player} 님 · {result === null ? "도전 차례" : bitten ? "물렸어요! 0점" : result + unit}
        </h2>
        <div ref={jawRef} data-jaw={bitten?"bite":elapsed>1200 && result===null?"danger":"idle"} className="croc-frame relative flex min-h-[286px] flex-1 flex-col justify-center overflow-hidden rounded-2xl bg-emerald-900 p-4 text-white">
          <div className="text-4xl">{bitten ? "😈" : elapsed>=feint&&elapsed<feint+190&&result===null&&elapsed>0?"😬":elapsed>2200?"😡":elapsed > 1200 ? "👀" : "🐊"}</div>
          <div className="mx-auto w-full max-w-sm overflow-hidden rounded-2xl border-8 border-emerald-500 bg-rose-950">
            <div className="flex justify-around text-[clamp(20px,7vw,30px)]">
              {Array.from({ length: 7 }, (_, i) => (
                <span key={i}>▼</span>
              ))}
            </div>
            <div
              className="overflow-hidden text-3xl font-black tabular-nums"
              style={{
                height: bitten ? 0 : 112 - Math.min(elapsed / 65, 60),
                lineHeight: 112 - Math.min(elapsed / 65, 60) + "px",
              }}
            >
              {result ?? Math.floor(elapsed / 10)}점
            </div>
            <div className="flex justify-around text-[clamp(20px,7vw,30px)]">
              {Array.from({ length: 7 }, (_, i) => (
                <span key={i}>▲</span>
              ))}
            </div>
          </div>
          <p className="mt-3 font-bold">
            {result !== null
              ? bitten
                ? "콱!"
                : "무사히 탈출!"
              : elapsed >= 1200
                ? "언제든 닫힐 수 있어요!"
                : "오래 버틸수록 높은 점수"}
          </p>
        </div>
        {done && !match && (
          <StageOverlay
            title={
              best === 0
                ? "모두 물렸어요! 재도전!"
                : "🏆 " + players.filter((_, i) => scores[i] === best).join(" · ") + " 승리!"
            }
            description={best + "점"}
            copy={summary}
          />
        )}
      </div>
      <ActionBar
        guardMount
        lockKey={done ? "done" : result !== null ? "result" : "play"}
        left={{ label: "↺ 처음부터", onClick: () => quit(!done) }}
        main={
          done
            ? { label: "↻ 한 판 더", onClick: restart }
            : result !== null
              ? {
                  label: players[scores.length] + " 님에게 넘기기 →",
                  onClick: () => {
                    jawRef.current?.parentElement?.scrollIntoView({block: "nearest"});
                    tick(0);
                    show(null);
                  },
                }
              : {
                  label: elapsed ? "떼면 점수 확정!" : "길게 누르기",
                  className: "bar-hold touch-none select-none",
                  onContextMenu: (e) => e.preventDefault(),
                  onPointerDown: (e) => {
                    if (!e.isPrimary || e.button !== 0) return;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    play();
                  },
                  onPointerUp: (e) => {
                    if (e.isPrimary) finish();
                  },
                  onPointerCancel: (e) => {
                    if (e.isPrimary) finish();
                  },
                  onKeyDown: (e) => {
                    if (e.key === " " || e.key === "Enter") {
                      e.preventDefault();
                      if (!e.repeat) play();
                    }
                  },
                  onKeyUp: (e) => {
                    if (e.key === " " || e.key === "Enter") finish();
                  },
                  onBlur: finish,
                }
        }
      />
      <LiveBoard players={players} marks={marks} unit="점"
        active={result === null ? player : undefined} latest={players[scores.length - 1]} />
    </div>
  );
}
