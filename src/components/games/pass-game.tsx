"use client";
import {useMatch,useReport,useGameOption,marksFor,describe,cue} from "@/lib/play";
import { celebrate, flashScreen, shake } from "@/lib/celebrate";

import { LiveBoard } from "@/components/live-board";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ActionBar, CopyResult, GameLayout, Panel, Stage } from "@/components/game-layout";
import { askConfirm } from "@/components/confirm-dialog";
import { Hand, TriangleAlert, Zap, Trophy } from "lucide-react";
import reaction from "./reaction.module.css";
import croc from "./croc.module.css";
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
  const quit = async (ask: boolean) => {
    if (
      !ask ||
      (await askConfirm({
        title: "이번 판을 끝낼까요?",
        description: "현재 진행 상태를 버리고 처음 화면으로 돌아갑니다.",
        confirmLabel: "처음으로",
        cancelLabel: "계속하기",
      }))
    ) {
      setPlayers([]);
    }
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
      <div ref={stage} className={`pass-stage flex min-w-0 flex-col scroll-mt-2 scroll-mb-3 ${game === "croc" && playing && !match ? croc.playing : ""}`}>
        <Stage className="flex-1 text-center [overflow-wrap:anywhere]">
          {playing ? (
            <Play key={round} players={players} triple={triple} restart={start} quit={quit} />
          ) : (
            <>
              <div className={game === "croc" ? "space-y-4 py-4" : "my-auto space-y-4 py-4"}>
                {game === "croc" ? <CrocFace mood="ready" /> : <Signals light="demo" />}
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

function Signals({ light }: { light: "demo" | "ready" | "wait" | "fake" | "go" }) {
  return (
    <span aria-hidden className={reaction.lights} data-light={light}>
      <span><Hand /></span>
      <span><TriangleAlert /></span>
      <span><Zap /></span>
    </span>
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
  const light = phase === "wait" && fake ? "fake" : phase;
  const instructions = {
    ready: penalty ? "다시 준비" : "준비되면 탭",
    wait: "기다려요…",
    fake: "아직이에요!",
    go: "지금!",
  };
  const last = records.at(-1);
  const winners = players.filter((_, i) => times[i] === best).join(" · ");
  return (
    <div className="grid flex-1 gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
      <div className={BOARD}>
        <h2 className={reaction.heading}>
          <span>{done ? "최종 결과" : `${players[times.length]} 님 차례`}</span>
          <small>{done ? (triple ? "3회 평균" : "단판") : `${times.length + 1} / ${players.length}명`}</small>
        </h2>
        {done ? (
          <div className={reaction.finish} role="status">
            <Trophy aria-hidden size={34} />
            <strong>{winners}</strong>
            <span>{best} ms</span>
            {!match && <CopyResult text={summary} tone="arena" />}
          </div>
        ) : (
          <button
            ref={padRef}
            type="button"
            className={reaction.pad}
            data-light={light}
            onPointerDown={(e) => {
              if (!done && e.isPrimary && e.button === 0) tap(performance.now());
            }}
            onClick={(e) => {
              if (!done && !e.detail) tap(performance.now());
            }}
          >
            <Signals light={light} />
            <strong>{instructions[light]}</strong>
            <span>{light === "go" ? "화면을 누르세요" : light === "fake" ? "노란불은 가짜 신호예요" : "초록불에만 누르세요"}</span>
          </button>
        )}
        {!done && (
          <div className={reaction.feedback}>
            {triple && <ol aria-label="회차별 기록">
              {[0, 1, 2].map(i => (
                <li key={i} aria-current={samples.length === i ? "step" : undefined}>
                  {i + 1}차 <b>{samples[i] === undefined ? "—" : `${samples[i]}ms`}</b>
                </li>
              ))}
            </ol>}
            <p role="status" aria-live="polite">
              {light === "go" ? <strong>초록불! 지금 탭하세요!</strong>
                : light === "fake" ? <strong>노란 가짜 신호예요! 누르지 마세요.</strong>
                : penalty > 0 ? <strong>조기 입력 · 이번 시도 +{penalty}ms</strong>
                : samples.length > 0 ? <span>직전 기록 · {samples.at(-1)}ms</span>
                : last ? <span>{last.name} 님 {triple ? "평균" : "기록"} · {last.value}ms</span>
                : <span>미리 누르면 500ms가 추가돼요.</span>}
            </p>
          </div>
        )}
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
                label: instructions[light],
                className: light === "go" ? reaction.goButton : undefined,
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

function CrocFace({ mood, elapsed = 0, feint = 0, preview = true }: {
  mood: "ready" | "hold" | "blink" | "danger" | "bite" | "safe";
  elapsed?: number;
  feint?: number;
  preview?: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const scalesId = `${uid}-scales`;
  const fangId = `${uid}-fang`;
  const gulletId = `${uid}-gullet`;
  const toothId = `${uid}-tooth`;
  // The bluff and approach use elapsed time only, never the hidden bite deadline.
  const bluff = mood === "blink" ? Math.sin(Math.PI * (elapsed - feint) / 190) : 0;
  const approach = mood === "safe" ? 0 : 1 - Math.exp(-elapsed / 1450);
  const tremor = approach * (Math.sin(elapsed / 54) * 3 + Math.sin(elapsed / 93) * 4);
  const grip = mood === "bite" ? 56 : 34 * approach + 17 * bluff + tremor;
  const depth = 106 * approach + 22 * bluff;
  return (
    <div aria-hidden className={croc.scene} data-mood={mood} data-preview={preview}>
      <div className={croc.face} style={{
        "--depth": `${depth}px`, "--gap": 1 - grip / 85, "--grip": `${grip / 3}%`,
      } as React.CSSProperties}>
        <svg viewBox="0 0 340 300" width="100%" height="100%" overflow="visible">
          <defs>
            <linearGradient id={scalesId} x2="0" y2="1">
              <stop stopColor="#9ccf65"/><stop offset=".25" stopColor="#359873"/>
              <stop offset=".8" stopColor="#136353"/><stop offset="1" stopColor="#093832"/>
            </linearGradient>
            <linearGradient id={fangId} x2=".25" y2="1">
              <stop stopColor="#b59466"/><stop offset=".38" stopColor="#fff8da"/><stop offset="1" stopColor="#f4bf71"/>
            </linearGradient>
            <radialGradient id={gulletId}>
              <stop stopColor="#0b0517"/><stop offset=".7" stopColor="#350b26"/><stop offset="1" stopColor="#a22740"/>
            </radialGradient>
            <g id={toothId}>
              <path d="M-12 0 Q-11 27 3 40 Q4 15 12 0Z" fill={`url(#${fangId})`} stroke="#371c23" strokeWidth="2"/>
              <path d="M-8 6 Q-7 19 0 30 L-4 6Z" fill="#fff" opacity=".8"/>
            </g>
          </defs>
          <rect className={croc.throat} x="28" y="91" width="284" height="171" rx="65" fill={`url(#${gulletId})`} stroke="#102c2e" strokeWidth="10"/>
          <g className={croc.lower}>
            <path d="M36 223Q170 276 304 223L293 262Q276 297 170 296T47 262Z" fill={`url(#${scalesId})`} stroke="#061d26" strokeWidth="6"/>
            <path d="M48 244Q170 286 292 244Q255 284 170 283T48 244" fill="#adce65"/>
            {Array.from({length:9},(_,i)=><use key={i} href={`#${toothId}`} transform={`translate(${58+i*28} ${256-Math.abs(i-4)**2}) rotate(180) scale(1 ${i===1||i===7?1.35:.75})`}/>)}
          </g>
          <g className={croc.upper}>
            <path d="M22 98L30 45L15 5L101 22L136 12L170 26L204 12L239 22L325 5L310 45L318 98Z" fill={`url(#${scalesId})`} stroke="#061d26" strokeWidth="6" strokeLinejoin="round"/>
            {[0,1].map(side=><g key={side} transform={side?"translate(340 0) scale(-1 1)":undefined}>
              <path d="M32 18L149 56Q61 119 32 18Z" fill="#05131c"/>
              <g className={croc.iris}>
                <path d="M48 32L133 58Q73 97 48 32Z" fill="currentColor"/>
                <path d="M91 44Q105 58 92 71Q79 54 91 44" fill="#150e18"/>
                <circle cx="84" cy="51" r="4" fill="white"/>
              </g>
              <path d="M25 9L140 46L66 13Z" fill="#cced79"/>
            </g>)}
            {Array.from({length:10},(_,i)=><use key={i} href={`#${toothId}`} transform={`translate(${44+i*28} ${109-Math.abs(i-4.5)}) scale(1 ${i===1||i===8?1.6:.85})`}/>)}
            <path d="M14 106Q1 71 47 65L119 70Q170 48 221 70L293 65Q339 71 326 106Q309 122 280 111Q170 122 60 111Q31 122 14 106Z" fill={`url(#${scalesId})`} stroke="#051e26" strokeWidth="6"/>
            <path d="M25 85Q32 65 115 76L41 80ZM315 85Q308 65 225 76L299 80Z" fill="#aeec8b"/>
            {[0,1].map(side=><g key={side} transform={side?"translate(340 0) scale(-1 1)":undefined}>
              <ellipse cx="137" cy="90" rx="16" ry="8" transform="rotate(19 137 90)" fill="#061e20" stroke="#679a55" strokeWidth="3"/>
              <path d="M44 92l10-7 10 7-10 6ZM70 97l7-5 7 5-7 5ZM87 86l6-4 6 4-6 4Z" fill="#0d463f"/>
            </g>)}
          </g>
        </svg>
      </div>
      {mood === "bite" && Array.from({ length: 18 }, (_, i) => (
        <i key={i} className={croc.drop} style={{
          "--drift": `${(i % 2 ? 1 : -1) * (24 + i * 4)}px`,
          "--rise": `${60 + (i * 41) % 112}px`,
          animationDelay: `${i * 5}ms`,
        } as React.CSSProperties} />
      ))}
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
      shake(jawRef.current?.firstElementChild, 1.2);
    } else {
      cue("tap");
      celebrate(jawRef.current, "spark");
    }
    const next=[...scores,score];save(next);
    if(next.length===players.length){
      const bestScore=Math.max(...next);
      if(bestScore>0 && score>0)celebrate(jawRef.current,"fireworks");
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
  const mood = result !== null ? (bitten ? "bite" : "safe")
    : elapsed === 0 ? "ready"
    : elapsed >= feint && elapsed < feint + 190 ? "blink"
    : elapsed >= 1200 ? "danger" : "hold";
  return (
    <div className="grid flex-1 gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
      <div className={BOARD}>
        <h2 className={croc.heading}>
          <span>{player} 님</span>
          <small>{scores.length + Number(result === null)} / {players.length}번째</small>
        </h2>
        <div ref={jawRef} className={croc.board} data-mood={mood} data-tense={elapsed >= 1200 && result === null}>
          <CrocFace mood={mood} elapsed={elapsed} feint={feint} preview={false} />
          {bitten && <span aria-hidden className={croc.snap}>콱!</span>}
          <div className={croc.score}>
            <strong>{result ?? Math.floor(elapsed / 10)}점</strong>
            <small>{scores.length ? `현재 최고 ${best}점` : "0.1초마다 10점"}</small>
          </div>
          <p role="status">
            {result !== null
              ? bitten
                ? "콱! 물렸어요 · 0점"
                : `무사히 탈출! ${result}점 확정`
              : elapsed >= 1200
                ? "조심! 언제든 입이 닫혀요"
                : elapsed ? "지금 떼면 점수 확정!" : "아래 버튼을 길게 누르세요"}
          </p>
        </div>
        {done && !match && (
          <div className={croc.result} role="status">
            <strong>{best === 0 ? "모두 물렸어요!" : `🏆 ${players.filter((_, i) => scores[i] === best).join(" · ")} · ${best}점`}</strong>
            <CopyResult text={summary} />
          </div>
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
                  className: `bar-hold touch-none select-none ${croc.hold}`,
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
