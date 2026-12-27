"use client";
import {useMatch,useReport,marksFor,describe,cue} from "@/lib/play";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { GameLayout, Panel, Stage } from "@/components/game-layout";
import { RosterBox } from "@/components/roster-box";
import { Button } from "@/components/ui/button";
import { useRoster } from "@/lib/roster";
import { randomInt, shuffled } from "@/lib/random";

type Game = "croc" | "reaction";
type Round = { players: string[]; restart: () => void };
const rules = {
  croc: "누르고 있는 동안 점수가 올라가요. 악어가 입을 닫기 전에 떼면 점수 확정! 표정에 속지 마세요. 물리면 0점이에요.",
  reaction:
    "한 사람씩 준비를 누르고 초록불에 화면을 누르세요. 미리 누르면 500ms가 추가되고 다시 도전해요. 가장 빠른 사람이 승리!",
};

export default function PassGame({ game }: { game: Game }) {
  const match=useMatch();const today=useRoster();const roster=match?.players??today;
  const [excluded, exclude] = useState<string[]>([]);
  const [round, bump] = useState(0);
  const [players, setPlayers] = useState<string[]>([]);
  const selected = roster.filter((n) => !excluded.includes(n));
  const playing = players.length > 0;
  const stage = useRef<HTMLDivElement>(null);
  const Play = { croc: Croc, reaction: Reaction }[game];
  function start() {
    bump((n) => n + 1);
    setPlayers(shuffled(playing ? players : selected));
    stage.current?.scrollIntoView({ block: "start" });
  }
  return (
    <GameLayout
      panel={
        <Panel
          title="이번 판 참가자"
          step="01 / 명단"
          summary={playing ? "진행 중 · " + players.length + "명" : selected.length + "명 선택"}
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
      <div ref={stage} className="min-w-0 scroll-mt-4">
        <Stage className="space-y-5 text-center [overflow-wrap:anywhere]">
          {playing ? (
            <>
              <Play key={round} players={players} restart={start} />
              <button
                className="min-h-11 text-sm text-subtle underline"
                onClick={() => {
                  if (confirm("이번 판을 끝내고 참가자를 다시 고를까요?")) setPlayers([]);
                }}
              >
                참가자 다시 선택
              </button>
            </>
          ) : (
            <>
              <h2 className="text-xl font-black">한 기기로 돌아가며 플레이</h2>
              <p className="mx-auto max-w-md text-sm leading-6">{rules[game]}</p>
              <div className="rounded-2xl bg-well p-4 text-sm font-bold">
                {selected.join(" · ") || "참가자를 선택하세요"}
              </div>
              <Button
                className="h-14 w-full text-base"
                variant="cta"
                disabled={selected.length < 2}
                onClick={start}
              >
                {selected.length < 2 ? "설정에서 2명 이상 선택하세요" : selected.length + "명 · 순서 섞고 시작"}
              </Button>
            </>
          )}
        </Stage>
      </div>
    </GameLayout>
  );
}

function Finish({ text, restart }: { text: string; restart: () => void }) {
  return (
    <div role="status" className="space-y-4 rounded-2xl bg-primary-soft p-4">
      <h2 className="text-xl font-black">{text}</h2>
      <Button variant="cta" className="h-12 w-full" onClick={restart}>
        한 판 더
      </Button>
    </div>
  );
}

function Reaction({ players, restart }: Round) {
 const report=useReport("reaction");
 const match=useMatch();
 const [triple,mode]=useState(false);
 const [samples,sample]=useState<number[]>([]);
 const [fake,flash]=useState(false);
 const flashTimer=useRef(0);
  const [times, save] = useState<number[]>([]);
  const [phase, change] = useState<"ready" | "wait" | "go">("ready");
  const [penalty, add] = useState(0);
  const timer = useRef<number>(0);
  const signal = useRef(0);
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
  function tap() {
    if (phase === "ready") {
      cue("tap");
      change("wait");
      if(triple&&randomInt(2))flashTimer.current=window.setTimeout(()=>flash(true),850);
      timer.current = window.setTimeout(
        () => {
          flash(false);signal.current = performance.now();
          cue("bell");
          change("go");
        },
        1500 + randomInt(3001),
      );
    } else if (phase === "wait") {
      clearTimeout(timer.current);
      clearTimeout(flashTimer.current);flash(false);add(penalty + 500);
      cue("bell");
      change("ready");
    } else {
      cue("tap");
      const values=[...samples,Math.round(performance.now()-signal.current)+penalty];
      if(triple&&values.length<3){sample(values);add(0);change("ready");return}
      sample([]);
      const next=[...times,Math.round(values.reduce((a,b)=>a+b,0)/values.length)];
      save(next);
      if(next.length===players.length){const marks=marksFor(players,next,true);report(describe(marks,"ms"),marks)}
      add(0);
      change("ready");
    }
  }
  const best = Math.min(...times);
  return (
    <>
      {times.length === players.length ? (
        <Finish
          text={"🏆 " + players.filter((_, i) => times[i] === best).join(" · ") + " 승리!"}
          restart={restart}
        />
      ) : (
        <>
          {!match&&!times.length&&!samples.length&&!penalty&&<button disabled={phase!=="ready"} className="rounded-xl bg-well p-3 text-sm" aria-pressed={triple} onClick={()=>mode(!triple)}>{triple?"✓ ":""}3회 평균 · 노란 가짜 신호 주의</button>}
          {triple&&<p>{samples.length+1}/3 · {samples.map(v=>v+"ms").join(" · ")}</p>}
          <h2 className="text-xl font-black">
            {players[times.length]} 님 차례 · {times.length + 1}/{players.length}
          </h2>
          <button
            className={
              "signal-pad h-[34vh] min-h-44 w-full touch-manipulation rounded-3xl border-2 border-ink text-3xl font-black " +
              (phase === "go"
                ? "bg-green-400 text-black"
                : phase === "wait"
                  ? fake?"bg-yellow-400 text-black":"bg-red-800 text-white"
                  : "bg-primary text-primary-foreground")
            }
            aria-live="polite"
            onPointerDown={(e) => {
              if (e.isPrimary && e.button === 0) tap();
            }}
            onClick={(e) => {
              if (!e.detail) tap();
            }}
          >
            {phase === "ready" ? "준비되면 탭" : phase === "wait" ? fake?"아직이에요!":"기다려요…" : "지금!"}
          </button>
          {penalty > 0 && <p role="status">너무 빨랐어요! 누적 페널티 +{penalty}ms</p>}
        </>
      )}
      <ol>
        {times.map((ms, i) => (
          <li className="score-arrival flex justify-between border-b border-border p-2" key={i}>
            <span>
              {ms === best && "🏅 "}
              {players[i]}
            </span>
            <strong>{ms}ms</strong>
          </li>
        ))}
      </ol>
    </>
  );
}

function Croc({ players, restart }: Round) {
  const report=useReport("croc");
  const [scores, save] = useState<number[]>([]);
  const [feint,blink]=useState(0);
  const [elapsed, tick] = useState(0);
  const [result, show] = useState<number | null>(null);
  const run = useRef<{ start: number; limit: number } | null>(null);
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  function finish() {
    const active = run.current;
    if (!active) return;
    run.current = null;
    cancelAnimationFrame(frame.current);
    const ms = performance.now() - active.start;
    const score = ms >= active.limit ? 0 : Math.max(1, Math.floor(ms / 10));
    tick(Math.min(ms, active.limit));
    show(score);
    if (score === 0) cue("bell");
    else cue("tap");
    const next=[...scores,score];save(next);
    if(next.length===players.length){const marks=marksFor(players,next);report(describe(marks,"점"),marks)}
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

  const done = scores.length === players.length;
  const best = Math.max(...scores);
  const unit = "점";
  const player = players[scores.length - (result === null ? 0 : 1)];
  const bitten = result === 0;
  return (
    <>
      <h2 className="text-xl font-black">
        {player} 님 · {result === null ? "도전 차례" : bitten ? "물렸어요! 0점" : result + unit}
      </h2>
      <div data-jaw={bitten?"bite":elapsed>1200 && result===null?"danger":"idle"} className="croc-frame overflow-hidden rounded-3xl bg-emerald-900 p-4 text-white">
        <div className="text-4xl">{bitten ? "😈" : elapsed>=feint&&elapsed<feint+190&&result===null&&elapsed>0?"😬":elapsed>2200?"😡":elapsed > 1200 ? "👀" : "🐊"}</div>
        <div className="mx-auto max-w-sm overflow-hidden rounded-3xl border-8 border-emerald-500 bg-rose-950">
          <div className="flex justify-around text-3xl">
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
          <div className="flex justify-around text-3xl">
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
      {done ? (
        <Finish
          text={
            best === 0
              ? "모두 물렸어요! 재도전!"
              : "🏆 " + players.filter((_, i) => scores[i] === best).join(" · ") + " 승리!"
          }
          restart={restart}
        />
      ) : result !== null ? (
        <Button
          className="h-16 w-full"
          variant="cta"
          onClick={() => {
            tick(0);
            show(null);
          }}
        >
          {players[scores.length]} 님에게 넘기기 →
        </Button>
      ) : (
        <button
          className="h-24 w-full touch-none select-none rounded-2xl border-2 border-ink bg-primary text-xl font-black text-primary-foreground active:scale-95"
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={(e) => {
            if (!e.isPrimary || e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            play();
          }}
          onPointerUp={(e) => {
            if (e.isPrimary) finish();
          }}
          onPointerCancel={(e) => {
            if (e.isPrimary) finish();
          }}
          onKeyDown={(e) => {
            if (e.key === " " || e.key === "Enter") {
              e.preventDefault();
              if (!e.repeat) play();
            }
          }}
          onKeyUp={(e) => {
            if (e.key === " " || e.key === "Enter") finish();
          }}
          onBlur={() => {
            finish();
          }}
        >
          {elapsed ? "떼면 점수 확정!" : "길게 누르기"}
        </button>
      )}
      <ol>
        {scores.map((v, i) => (
          <li className="flex justify-between border-b border-border p-2" key={i}>
            <span>{players[i]}</span>
            <strong>
              {v}
              {unit}
            </strong>
          </li>
        ))}
      </ol>
    </>
  );
}
