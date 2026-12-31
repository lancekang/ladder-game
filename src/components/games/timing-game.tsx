"use client";
import {useReport, useMatch, useGameOption, cue} from "@/lib/play";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import styles from "./timing.module.css";
import { ActionBar, CopyResult, FieldLabel, GameLayout, Hint, Panel, PhaseBadge, Stage, StageHeader, StatusLine, showBoard } from "@/components/game-layout";
import { PlayerPicker, getActiveChallenger, selectNextPlayer, useScoreChallenge } from "@/components/player-picker";
import { askConfirm } from "@/components/confirm-dialog";
import { RankingBoard } from "@/components/ranking-board";
import { cn } from "@/lib/utils";
import { randomInt } from "@/lib/random";
import { celebrate, flashScreen, shockwave } from "@/lib/celebrate";
import { recordOfficialPersonalScore } from "@/lib/personal-ranking";
import { recordScore } from "@/lib/scores";

const DEFAULT_TARGET = 5000;
const TARGETS = [3000, 5000, 7770, 10000];
const sec = (ms: number) => (ms / 1000).toFixed(2);

/** 1000 points within ±15 ms, then −0.5 point per ms of error. */
export function timingScore(diffMs: number) {
  return diffMs <= 15 ? 1000 : Math.max(0, Math.round(1000 - diffMs * 0.5));
}

export default function TimingGame() {
 const report=useReport("timing");
 const match=useMatch();
  const { challenger, isOfficial } = useScoreChallenge("timing");

  const [hard,setHard]=useGameOption("hard",false);
  const [targetMs, setTargetMs] = useGameOption("targetMs", DEFAULT_TARGET);
  const [running, setRunning] = useState(false);
  const [phase, setPhase] = useState("READY");
  const [clock, setClock] = useState({ text: "0.00초", blind: false });
  const [sub, setSub] = useState("버튼을 한 번 누르면 시작하고, 다시 누르면 멈춥니다.");
  const [personalBest, setPersonalBest] = useState(false);
  const [lastScore, setLastScore] = useState<number | null>(null);
  const [lastRatio, setLastRatio] = useState<number | null>(null);
  const [status, setStatus] = useState({ text: "목표에 가까울수록 높은 점수를 받아요. 최대 1,000점!", error: false });

  const st = useRef({ running: false, player: "", official: false, startedAt: 0, raf: 0 });
  const boardRef = useRef<HTMLDivElement>(null);
  const clockRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  useEffect(() => () => cancelAnimationFrame(st.current.raf), []);

  function stop() {
    st.current.running = false;
    cancelAnimationFrame(st.current.raf);
    setRunning(false);
  }

  /** Drops the current attempt (nothing is recorded) and returns to the start. */
  function reset(ms = targetMs) {
    stop();
    setLastScore(null);
    setLastRatio(null);
    if (barRef.current) barRef.current.style.transform = "scaleX(0)";
    setStatus({ text: "준비되면 타이머를 시작하세요.", error: false });
    setPhase("READY");
    setClock({ text: "0.00초", blind: false });
    setSub(`목표 ${sec(ms)}초에 딱 맞춰 멈춰 보세요!`);
  }

  function action() {
    const s = st.current;
    if (match?.next) return;
    if (!s.running) {
      const who = getActiveChallenger();
      const player = match?.player ?? who.name;
      cue("tap");
      Object.assign(s, { running: true, player, official: !match && who.isOfficial, startedAt: performance.now() });
      setRunning(true);
      showBoard(boardRef.current);
      setLastScore(null);
      setLastRatio(null);
      if (barRef.current) barRef.current.style.transform = "scaleX(0)";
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
            setClock({ text: "??.??초", blind: true });
            setSub(`목표 ${sec(targetMs)}초! 마음속으로 세어 보세요.`);
          }
        } else {
          setClock({ text: sec(elapsed) + "초", blind: false });
          if (barRef.current) {
            barRef.current.style.transform = `scaleX(${Math.min(1, elapsed / (targetMs * 1.35))})`;
          }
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
    const officialSaved = !match && s.official ? recordOfficialPersonalScore("timing", score, { diffMs, targetMs, hard }) : null;
    const localSaved = !match && !s.official ? recordScore("timing", s.player, score, { diffMs, targetMs }) : null;
    const isNewBest = Boolean(officialSaved?.isNewBest ?? localSaved?.isNewBest);
    const totalPoints = officialSaved?.total ?? localSaved?.entry.total;
    const sign = elapsedMs >= targetMs ? "+" : "-";
    const badge = score === 1000 ? "🎯 신의 손!" : score >= 900 ? "🔥 초정밀!" : score >= 700 ? "👍 나이스!" : "😅 조금 아쉽네요!";
    setClock({ text: sec(elapsedMs) + "초", blind: false });
    setLastScore(score);
    setLastRatio(Math.max(0, Math.min(1, elapsedMs / (targetMs * 1.35))));
    setPersonalBest(isNewBest);
    setPhase(score >= 900 ? "PERFECT!" : "FINISH");
    setSub(`${badge} · 오차 ${sign}${diffMs}ms`);
    setStatus({
      text:
        totalPoints !== undefined
          ? `${s.player} 님 · ${s.official ? "공식 랭킹 기록 (이달 누적" : "로컬 누적"} ${totalPoints.toLocaleString()}점)`
          : "",
      error: false,
    });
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
    if (e.code === "Space" && !e.defaultPrevented && !["INPUT", "TEXTAREA", "BUTTON", "SELECT", "SUMMARY", "A"].includes(tag)) {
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

  const finished = lastScore !== null && !running;
  const optionsDisabled = running || Boolean(match?.optionsLocked);
  const chooseTarget = (ms: number) => {
    setTargetMs(ms);
    reset(ms);
  };
  const options = (
    <>
      <div className="play-actions mb-3 *:flex-1 *:whitespace-nowrap *:px-2!">
        <button disabled={optionsDisabled} onClick={() => chooseTarget(2000 + randomInt(701) * 10)}>🎲 랜덤 목표</button>
        <button disabled={optionsDisabled} aria-pressed={hard} onClick={() => setHard(!hard)}>처음부터 가리기</button>
      </div>
      <FieldLabel className="mt-3">목표 시간 선택</FieldLabel>
      <div className="mt-2 grid grid-cols-4 gap-1.5">
        {TARGETS.map((ms) => (
          <Button
            key={ms}
            variant="chip"
            size="sm"
            className="min-h-10 rounded-lg px-1"
            aria-pressed={targetMs === ms}
            disabled={optionsDisabled}
            onClick={() => chooseTarget(ms)}
          >
            {sec(ms)}초
          </Button>
        ))}
      </div>
    </>
  );

  return (
    <GameLayout
      cupOptions={match?.optionsLocked ? null : options}
      panel={
        <Panel
          step="01 / 플레이어 & 목표"
          title="정확히 멈춰 보세요"
          summary={`도전자: ${challenger}`}
          resetDisabled={running}
          onReset={() => {
            setHard(false);
            chooseTarget(DEFAULT_TARGET);
          }}
        >
          <PlayerPicker game="timing" disabled={running} onSelect={() => reset()} onRosterChange={() => reset()} />
          {options}
          <Hint>
            {hard?"시작과 동시에 시간이 가려져요.":"시작 후 목표 시간의 40%가 지나면 숫자가 가려집니다."}
            <br />
            오차가 작을수록 최대 1,000점을 획득합니다!
          </Hint>
        </Panel>
      }
    >
      <Stage>
        <StageHeader step={hard ? "처음부터 가리기" : "목표 시간의 40%부터 가리기"} title={"목표 " + sec(targetMs) + "초"} aside={<PhaseBadge>{phase}</PhaseBadge>} />
        <div ref={boardRef} className="relative mt-4 flex flex-1 flex-col justify-center scroll-mt-4 scroll-mb-3 rounded-2xl border-2 border-ink bg-well px-4 py-4 text-center">
          <div
            ref={clockRef}
            className={cn(
              "timer-screen mt-1 mb-2 text-[clamp(42px,8vw,64px)] font-black tracking-[-2px] tabular-nums",
              finished && "score-arrival",
              clock.blind ? "text-(--arena-muted)" : "text-(--arena-ink)",
            )}
          >
            <div className="flex min-h-[104px] flex-col justify-center">
              {finished ? (
                <div role="status" className="space-y-1 tracking-normal">
                  <p className="text-sm font-bold text-(--arena-muted)">{personalBest ? "🏆 개인 최고 기록 갱신!" : "도전 완료"}</p>
                  <p className="leading-tight text-(--arena-gold)">{lastScore.toLocaleString()}점</p>
                  <p className="text-base text-(--arena-ink)">{sub}</p>
                </div>
              ) : clock.blind ? (
                <span className="inline-flex items-center justify-center gap-2.5">
                  <EyeOff className="size-[0.72em] shrink-0 text-(--arena-gold)" aria-hidden />
                  <span>{clock.text}</span>
                </span>
              ) : clock.text}
            </div>
            <div className={styles.dialWrap} aria-hidden>
              <div className={styles.track}>
                <div
                  ref={barRef}
                  className={styles.fill}
                  style={finished && lastRatio !== null ? { transform: `scaleX(${lastRatio})` } : undefined}
                />
                <div className={styles.ticks} />
                {clock.blind && (
                  <div className={styles.blindMask}>
                    <i /><i /><i /><i />
                  </div>
                )}
              </div>
              {!hard && <span className={`${styles.marker} ${styles.markerBlind}`} />}
              <span className={`${styles.marker} ${styles.markerTarget}`} />
              {finished && lastRatio !== null && (
                <span
                  className={styles.resultPin}
                  data-grade={lastScore !== null && lastScore >= 900 ? "perfect" : "normal"}
                  style={{ left: `${lastRatio * 100}%` }}
                />
              )}
              <div className={styles.labels}>
                <span className={styles.labelStart}>0초</span>
                {!hard && <span className={styles.labelBlind}>가림</span>}
                <span className={styles.labelTarget}>목표 {sec(targetMs)}초</span>
                <span className={styles.labelEnd}>{sec(targetMs * 1.35)}초</span>
              </div>
            </div>
          </div>
          <p className="min-h-[22px] text-sm text-subtle">{finished ? "기록 " + clock.text : sub}</p>
          <div className={match ? "" : "h-11"}>
            {finished && !match && (
              <CopyResult text={`${st.current.player || challenger} · ${lastScore}점 · 목표 ${sec(targetMs)}초 · 기록 ${clock.text} · ${sub}`} />
            )}
          </div>
        </div>
        <ActionBar
          lockKey={running ? "run" : finished ? "done" : "idle"}
          immediate={running}
          tone={running ? "hot" : "accent"}
          left={{
            label: "↺ 처음부터",
            disabled: !running && lastScore === null,
            onClick: async () => {
              if (
                !running ||
                (await askConfirm({
                  title: "이번 도전을 끝낼까요?",
                  description: "현재 진행 중인 기록은 저장되지 않고 처음으로 돌아갑니다.",
                  confirmLabel: "끝내기",
                  cancelLabel: "계속하기",
                }))
              ) {
                reset();
              }
            },
          }}
          main={{
            label: running ? "✋ 지금 정지!" : lastScore === null ? "⏱️ 타이머 시작!" : "⏱️ 다시 도전",
            onClick: action,
          }}
          right={match || isOfficial ? undefined : {
            label: "다음 차례",
            disabled: running,
            onClick: () => {
              const next = selectNextPlayer();
              reset();
              setStatus({ text: `${next} 님 차례로 바꿨어요.`, error: false });
            },
          }}
        />
        {!match && <StatusLine text={status.text || "목표에 가까울수록 높은 점수를 받아요. 최대 1,000점!"} error={status.error} />}
      </Stage>
      {!match && <RankingBoard
          game="timing"
          title="🏆 함께 하기 순위"
          tabs={[
            { scope: "timing", mode: "total", label: "타이밍 누적" },
            { scope: "timing", mode: "best", label: "타이밍 최고" },
            { scope: "all", mode: "total", label: "표적 + 타이밍 누적" },
          ]}
          onReset={(msg) => setStatus({ text: msg, error: false })}
        />}
    </GameLayout>
  );
}
