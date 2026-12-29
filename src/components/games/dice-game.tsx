"use client";
import {useReport, useMatch, cue} from "@/lib/play";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  ActionBar,
  CopyResult,
  GameLayout,
  Hint,
  Panel,
  PhaseBadge,
  Stage,
  StageHeader,
  StatusLine,
  showBoard,
} from "@/components/game-layout";
import { PlayerPicker, selectNextPlayer, useActivePlayer } from "@/components/player-picker";
import { RankingBoard } from "@/components/ranking-board";
import { cn } from "@/lib/utils";
import { celebrate, flashScreen, shockwave } from "@/lib/celebrate";
import { prefersReducedMotion, randomInt } from "@/lib/random";
import { getActivePlayer, recordScore } from "@/lib/scores";

import styles from "./dice.module.css";
import type { CSSProperties } from "react";

const pips = [[4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
const angles = [
  [0, 0],
  [0, -90],
  [-90, 0],
  [90, 0],
  [0, 90],
  [0, 180],
];

function Cube({ die }: { die: DieState }) {
  const [rx, ry] = angles[die.face - 1];
  return (
    <div aria-hidden="true" className={styles.scene} data-rolling={die.state === "rolling"}>
      <div className={styles.shadow} />
      <div className={styles.bounce}>
        <div className={styles.cube} style={{ "--rx": rx + "deg", "--ry": ry + "deg" } as CSSProperties}>
          {pips.map((dots, i) => (
            <div key={i} className={styles.face} data-value={i + 1}>
              {Array.from({ length: 9 }, (_, j) => (
                <span key={j} className={styles.pip} data-on={dots.includes(j)} />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
type DieState = { face: number; label: string; state: "idle" | "rolling" | "done" };
const freshDice = (): [DieState, DieState] => [
  { face: 1, label: "1번째", state: "idle" },
  { face: 5, label: "2번째", state: "idle" },
];

export default function DiceGame() {
 const report=useReport("dice");
 const match=useMatch();
  const individual=useActivePlayer();
 const activePlayer=match?.player??individual;
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [values, setValues] = useState<[number | null, number | null]>([null, null]);
  const [dice, setDice] = useState(freshDice);
  const [risk,setRisk]=useState(false);
  const [rolling, setRolling] = useState(false);
  const playerLocked = rolling || step === 1 || (risk && step === 0);
  const [phase, setPhase] = useState("READY");
  const [sub, setSub] = useState("두 번 굴린 합계로 순위를 겨뤄요.");
  const [status, setStatus] = useState({
    text: "",
    error: false,
  });

  // Who rolled the first die of the current round: the second die only completes their round.
  const roundOwner = useRef<string | null>(null);
  const timers = useRef<{ timeout?: ReturnType<typeof setTimeout> }>({});
  const boardRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(
    () => () => {
      clearTimeout(timers.current.timeout);
    },
    [],
  );

  const setDie = (idx: 0 | 1, patch: Partial<DieState>) =>
    setDice((d) => {
      const next: [DieState, DieState] = [{ ...d[0] }, { ...d[1] }];
      next[idx] = { ...next[idx], ...patch };
      return next;
    });

  function resetRound() {
    roundOwner.current = null;
    setRisk(false);
    setStatus({text:"",error:false});
    setStep(0);
    setValues([null, null]);
    setDice(freshDice());
    setPhase("READY");
    setSub("두 번 굴린 합계로 순위를 겨뤄요.");
  }

  function roll() {
    if (rolling || match?.next) return;
    const player = match?.player ?? getActivePlayer();
    // A half-finished round belongs to whoever rolled its first die; anyone else starts fresh.
    const resume = step === 1 && roundOwner.current === player;
    if (step !== 0 && !resume) resetRound();
    const current = resume ? 1 : 0;
    if (current === 0) roundOwner.current = player;
    const which = (current + 1) as 1 | 2;
    const idx = (which - 1) as 0 | 1;
    const result = 1 + randomInt(6);
    const first = current === 1 ? values[0]! : null;
    cue("roll");setRolling(true);
    showBoard(boardRef.current);
    setPhase(`${which}차 굴림`);
    setStatus({ text: "", error: false });
    setDie(idx, { state: "rolling", face: result, label: "굴리는 중…" });

    const finishRoll = () => {
      setRolling(false);
      setDie(idx, { state: "done", face: result, label: result + "점" });
      if (which === 1) {
        setValues([result, null]);
        setStep(1);
        setPhase("1차 완료");
        setSub("두 번째 주사위를 굴려 합계를 확인하세요.");
        return;
      }
      const d1 = first ?? 0;
      const sum = d1 + result;
      const isDouble = d1 === result;
      setValues([d1, result]);
      setStep(2);
      setPhase(isDouble ? "DOUBLE!" : "FINISH");

      report(player+" · "+d1+" + "+result+" = "+sum+"점",[{name:player,value:sum}]);
      const saved = match ? null : recordScore("dice", player, sum, { roll: [d1, result] });
      setStatus({
        text: saved ? `개인 최고 ${saved.entry.best}점 · 누적 ${saved.entry.total}점` : "",
        error: false,
      });
      if (sum >= 10 || isDouble) {
        flashScreen("gold");
        shockwave(cardRefs.current[1], "#ffd43b", 150);
        celebrate(cardRefs.current[1], "coins");
      } else {
        celebrate(cardRefs.current[idx], "spark");
      }
    };

    if (prefersReducedMotion()) {
      finishRoll();
      return;
    }
    timers.current.timeout = setTimeout(finishRoll, 1200);
  }

  function nextPlayer() {
    if (playerLocked) return;
    selectNextPlayer();
    resetRound();
  }

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    const tag = (document.activeElement?.tagName ?? "").toUpperCase();
    if (e.code === "Space" && !e.defaultPrevented && !["INPUT", "TEXTAREA", "BUTTON", "SELECT", "SUMMARY", "A"].includes(tag)) {
      e.preventDefault();
      if (!e.repeat) roll();
    }
  });
  useEffect(() => {
    const h = (e: KeyboardEvent) => onKey(e);
    document.addEventListener("keydown", h);
    return () => document.removeEventListener("keydown", h);
  }, []);

  const sum = values[0] !== null && values[1] !== null ? values[0] + values[1] : null;
  const rollLabel = rolling
    ? "🎲 굴리는 중…"
    : step === 1
      ? "🎲 두 번째 굴리기"
      : step === 2
        ? "🎲 한 판 더"
        : "🎲 첫 굴리기";

  return (
    <GameLayout
      panel={
        <Panel step="01 / 플레이어 선택" title="주사위 2번 합계 승부!" summary={`도전자: ${activePlayer}`}>
          {/* Picking a player starts a fresh round for them. */}
          <PlayerPicker game="dice" disabled={playerLocked} onSelect={resetRound} onRosterChange={resetRound} />
          <Hint>
            주사위를 <strong>2번 굴려 합친 숫자(2~12)</strong>가 클수록 높은 순위가 됩니다.
            <br />
            같은 눈이 두 번 나오면 <strong>✨ 더블!</strong>
            <br />
            차례대로 이름을 눌러가며 한 번씩 굴려 보세요.
          </Hint>
        </Panel>
      }
    >
      <Stage>
        <StageHeader title={match ? "주사위 두 눈의 합계" : activePlayer + (sum === null ? " 님 차례" : " 님 결과")} aside={<PhaseBadge>{phase}</PhaseBadge>} />
        <div ref={boardRef} className="relative mt-4 flex flex-1 flex-col justify-center scroll-mt-4 scroll-mb-3 rounded-2xl border-2 border-ink bg-well px-3 py-3 sm:px-4 sm:py-5 text-center">
          <div className="mb-2 flex justify-evenly gap-3 pt-4 sm:pt-6">
            {dice.map((d, i) => (
              <div
                key={i}
                ref={(el) => {
                  cardRefs.current[i] = el;
                }}
                className={cn("flex min-w-0 flex-col items-center gap-4", step === 1 && d.state === "idle" && "opacity-60")}
              >
                <Cube die={d} />
                <span data-arrived={d.state==="done"} className="text-xs font-black text-subtle">{d.state === "idle" ? d.label + " 대기" : d.label}</span>
              </div>
            ))}
          </div>
          <p className={cn("grid min-h-[72px] place-items-center text-sm text-subtle", sum !== null && "score-arrival rounded-2xl border border-warn-line bg-warn-soft px-2 py-2 text-xl font-black text-warn-ink sm:text-2xl")}>
            {sum === null ? sub : <span role="status">{values[0] === values[1] ? "✨ 더블!" : "🎲 도전 완료"} <strong className="text-3xl">{sum}점</strong><small className="block text-sm">{values[0]} + {values[1]}</small></span>}
          </p>
          {/* Reserve room for the reroll or copy action. */}
          <div className={match ? "hidden" : "flex h-11 items-center justify-center"}>
            {sum !== null && !match ? (
              <CopyResult text={`${activePlayer} · ${values[0]} + ${values[1]} = ${sum}점`} />
            ) : (
              !match && step===1 && !risk && !rolling && <button type="button" className="min-h-11 rounded-lg border border-control bg-field px-3 text-sm font-bold" onClick={()=>{roundOwner.current=null;setStep(0);setRisk(true);setDice(freshDice());setValues([null,null]);setSub("첫 눈을 포기했어요. 한 번만 다시 굴려요!");setPhase("RETRY")}}>첫 눈 포기 · 한 번 다시 굴리기</button>
            )}
          </div>
        </div>
        <ActionBar
          lockKey={step === 2 ? "done" : "play"}
          tone={step === 1 ? "hot" : "accent"}
          left={{ label: "↺ 초기화", disabled: rolling || (step === 0 && !risk), onClick: () => { if (step !== 1 || confirm("첫 번째 눈을 버리고 다시 시작할까요?")) resetRound(); } }}
          main={{ label: rollLabel, disabled: rolling, onClick: roll }}
          right={match ? undefined : { label: "다음 차례", disabled: playerLocked, onClick: nextPlayer }}
        />
        {!match && status.text && <StatusLine text={status.text} error={status.error} />}
      </Stage>
      {!match && <RankingBoard
          game="dice"
          title="🏆 주사위 랭킹"
          tabs={[
            { scope: "dice", mode: "latest", label: "최근 기록" },
            { scope: "dice", mode: "best", label: "최고 합계" },
            { scope: "dice", mode: "total", label: "누적 합계" },
          ]}
          onReset={(msg) => setStatus({ text: msg, error: false })}
        />}
    </GameLayout>
  );
}
