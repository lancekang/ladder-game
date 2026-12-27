"use client";
import {useReport, useMatch, cue, copyText} from "@/lib/play";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldLabel, GameLayout, Hint, HudGrid, Panel, PhaseBadge, Stage, StageHeader, StageOverlay, StatusLine } from "@/components/game-layout";
import { PlayerPicker } from "@/components/player-picker";
import { RankingBoard } from "@/components/ranking-board";
import { cn } from "@/lib/utils";
import { randomInt } from "@/lib/random";
import { celebrate, flashScreen, shockwave } from "@/lib/celebrate";
import { useRoster } from "@/lib/roster";
import { getActivePlayer, recordScore, resolveActivePlayer, useScores } from "@/lib/scores";

const TARGETS = [3000, 5000, 7770, 10000];
const sec = (ms: number) => (ms / 1000).toFixed(2);

/** 1000 points within ±15 ms, then −0.5 point per ms of error. */
export function timingScore(diffMs: number) {
  return diffMs <= 15 ? 1000 : Math.max(0, Math.round(1000 - diffMs * 0.5));
}

export default function TimingGame() {
 const report=useReport("timing");
 const match=useMatch();
  const roster = useRoster();
  const scores = useScores();
  const myTotal = scores.timing[resolveActivePlayer(scores, roster)]?.total ?? 0;

  const [hard,setHard]=useState(false);
  const [targetMs, setTargetMs] = useState(5000);
  const [running, setRunning] = useState(false);
  const [phase, setPhase] = useState("READY");
  const [clock, setClock] = useState({ text: "0.00초", blind: false });
  const [sub, setSub] = useState("버튼을 한 번 누르면 시작하고, 다시 누르면 멈춥니다.");
  const [lastScore, setLastScore] = useState<number | null>(null);
  const [status, setStatus] = useState({ text: "플레이어를 선택한 뒤 타이머를 시작해 주세요.", error: false });

  const st = useRef({ running: false, player: "", startedAt: 0, raf: 0 });
  const clockRef = useRef<HTMLDivElement>(null);
  useEffect(() => () => cancelAnimationFrame(st.current.raf), []);

  function stop() {
    st.current.running = false;
    cancelAnimationFrame(st.current.raf);
    setRunning(false);
  }

  function action() {
    const s = st.current;
    if (!s.running) {
      const player = match?.player??getActivePlayer();
      cue("tap");
      Object.assign(s, { running: true, player, startedAt: performance.now() });
      setRunning(true);
      setPhase("RUNNING");
      setStatus({ text: `${player} 님 진행 중… 감으로 목표 시간에 멈추세요!`, error: false });
      setSub("잠시 후 숫자가 가려집니다…");
      const blindAt = hard?0:targetMs * 0.4;
      const autoStopAt = targetMs * 2 + 3000;
      let blinded = false;
      const tick = (now: number) => {
        if (!s.running) return;
        const elapsed = now - s.startedAt;
        if (elapsed >= autoStopAt) {
          action();
          return;
        }
        if (elapsed >= blindAt) {
          if (!blinded) {
            blinded = true;
            setClock({ text: "🙈 ??.??초", blind: true });
            setSub(`목표 ${sec(targetMs)}초! 마음속으로 세어 보세요.`);
          }
        } else {
          setClock({ text: sec(elapsed) + "초", blind: false });
        }
        s.raf = requestAnimationFrame(tick);
      };
      s.raf = requestAnimationFrame(tick);
      return;
    }
    const elapsedMs = Math.round(performance.now() - s.startedAt);
    stop();
    const diffMs = Math.abs(elapsedMs - targetMs);
    const score = timingScore(diffMs);
    report(s.player+" · "+score+"점 · 오차 "+diffMs+"ms",[{name:s.player,value:score}]);
    if(match)return;
    const saved = recordScore("timing", s.player, score, { diffMs, targetMs });
    const sign = elapsedMs >= targetMs ? "+" : "-";
    const badge = score === 1000 ? "🎯 신의 손!" : score >= 900 ? "🔥 초정밀!" : score >= 700 ? "👍 나이스!" : "😅 조금 아쉽네요!";
    setClock({ text: sec(elapsedMs) + "초", blind: false });
    setLastScore(score);
    setPhase(score >= 900 ? "PERFECT!" : "FINISH");
    setSub(`오차 ${sign}${sec(diffMs)}초 (${diffMs}ms) · ${badge}`);
    setStatus({ text: `${s.player} 님 +${score.toLocaleString()}점 획득! (누적 ${saved.entry.total.toLocaleString()}점)`, error: false });
    if (score >= 900) {
      flashScreen("gold");
      shockwave(clockRef.current, "#ffd43b", 180);
      celebrate(clockRef.current, score === 1000 ? "fireworks" : "confetti");
    } else if (score >= 700) {
      shockwave(clockRef.current, "#63e6ff", 120);
    }
  }

  // Space bar starts / stops unless focus is on a control.
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    const tag = (document.activeElement?.tagName ?? "").toUpperCase();
    if (e.code === "Space" && !["INPUT", "TEXTAREA", "BUTTON", "SELECT"].includes(tag)) {
      e.preventDefault();
      // Holding Space must not start and then instantly stop the timer.
      if (!e.repeat) action();
    }
  });
  useEffect(() => {
    const h = (e: KeyboardEvent) => onKey(e);
    document.addEventListener("keydown", h);
    return () => document.removeEventListener("keydown", h);
  }, []);

  return (
    <GameLayout
      panel={
        <Panel
          step="01 / 플레이어 & 목표"
          title="정확히 멈춰 보세요"
          summary={`도전자: ${resolveActivePlayer(scores, roster)} · 목표 ${sec(targetMs)}초`}
        >
          <PlayerPicker game="timing" disabled={running} />
          <div className="play-actions mb-3">
            <button disabled={running} onClick={()=>{const ms=2000+randomInt(701)*10;setTargetMs(ms);setLastScore(null);setClock({ text: "0.00초", blind: false });setSub("목표 "+sec(ms)+"초!")}}>🎲 랜덤 목표</button>
            <button disabled={running} aria-pressed={hard} onClick={()=>setHard(!hard)}>처음부터 가리기</button>
          </div>
          <FieldLabel>목표 시간 선택</FieldLabel>
          <div className="mt-2 flex flex-wrap gap-2">
            {TARGETS.map((ms) => (
              <Button
                key={ms}
                variant="chip"
                size="sm"
                className="rounded-lg"
                aria-pressed={targetMs === ms}
                disabled={running}
                onClick={() => {
                  setTargetMs(ms);
                  setClock({ text: "0.00초", blind: false });
                  setSub(`목표 ${sec(ms)}초에 딱 맞춰 멈춰 보세요!`);
                }}
              >
                {sec(ms)}초
              </Button>
            ))}
          </div>
          <Hint>
            {hard?"시작과 동시에 시간이 가려져요.":"시작 후 목표 시간의 40%가 지나면 숫자가 가려집니다."}
            <br />
            오차가 작을수록 최대 1,000점을 획득합니다!
          </Hint>
        </Panel>
      }
    >
      <Stage>
        <StageHeader step="02 / 감각을 믿으세요" title="블라인드 정밀 타이밍" aside={<PhaseBadge>{phase}</PhaseBadge>} />
        <HudGrid
          items={[
            { label: "목표 시간", value: sec(targetMs) + "s" },
            { label: "이번 점수", value: lastScore === null ? "-" : lastScore.toLocaleString() + "점" },
            { label: match?"도전자":"내 누적 점수", value: match?.player??myTotal.toLocaleString() },
          ]}
        />
        <div className="relative mt-4 rounded-[18px] border-2 border-ink bg-well px-[18px] py-[26px] text-center">
          {!running && lastScore !== null && !match && (
            <StageOverlay
              title={`${lastScore.toLocaleString()}점 · ${phase === "PERFECT!" ? "초정밀!" : "완료!"}`}
              description={sub}
            >
              <Button variant="cta" className="min-h-12 px-6 text-base" onClick={action}>
                ⏱️ 다시 도전
              </Button>
              <Button
                variant="soft"
                className="min-h-12 px-4"
                onClick={() => copyText(`${st.current.player || resolveActivePlayer(scores, roster)} · ${lastScore}점 · ${sub}`)}
              >
                결과 복사
              </Button>
            </StageOverlay>
          )}
          <div
            ref={clockRef}
            className={cn(
              "timer-screen mt-2.5 mb-2 text-[clamp(42px,8vw,64px)] font-black tracking-[-2px] tabular-nums",
              lastScore !== null && !running && "score-arrival",
              clock.blind ? "text-primary" : "text-foreground",
            )}
          >
            {clock.text}
          </div>
          <p className="mb-[18px] min-h-[22px] text-[13px] text-subtle">{sub}</p>
          <button
            type="button"
            onClick={action}
            className={cn(
              "w-full max-w-[340px] touch-manipulation rounded-xl border-2 border-ink px-6 py-[18px] text-lg font-bold shadow-[0_5px_0_var(--color-ink-shadow)] transition-transform hover:-translate-y-0.5 active:translate-y-0.5",
              running ? "bg-hot text-hot-foreground" : "bg-accent text-accent-foreground",
            )}
          >
            {running ? "✋ 지금 정지!" : "⏱️ 타이머 시작!"}
          </button>
        </div>
        <StatusLine text={status.text} error={status.error} />
        {!match && <RankingBoard
          game="timing"
          title="🏆 랭킹"
          tabs={[
            { scope: "timing", mode: "total", label: "타이밍 누적" },
            { scope: "timing", mode: "best", label: "타이밍 최고" },
            { scope: "all", mode: "total", label: "표적 + 타이밍 누적" },
          ]}
          onReset={(msg) => setStatus({ text: msg, error: false })}
        />}
      </Stage>
    </GameLayout>
  );
}
