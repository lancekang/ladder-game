"use client";
import {useReport, useMatch, cue, copyText} from "@/lib/play";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  GameLayout,
  Hint,
  HudGrid,
  Panel,
  PhaseBadge,
  Stage,
  StageHeader,
  StageOverlay,
  StatusLine,
} from "@/components/game-layout";
import { PlayerPicker, useActivePlayer } from "@/components/player-picker";
import { RankingBoard } from "@/components/ranking-board";
import { cn } from "@/lib/utils";
import { celebrate, flashScreen, shockwave } from "@/lib/celebrate";
import { prefersReducedMotion, randomInt } from "@/lib/random";
import { rosterStore } from "@/lib/roster";
import { getActivePlayer, recordScore, selectPlayer } from "@/lib/scores";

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
  const [phase, setPhase] = useState("READY");
  const [sub, setSub] = useState("1번째 주사위를 굴려 주세요!");
  const [status, setStatus] = useState({
    text: "주사위를 두 번 굴려 합친 숫자로 순위를 겨뤄 보세요!",
    error: false,
  });

  // Who rolled the first die of the current round: the second die only completes their round.
  const roundOwner = useRef<string | null>(null);
  const timers = useRef<{ timeout?: ReturnType<typeof setTimeout> }>({});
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
    setStep(0);
    setValues([null, null]);
    setDice(freshDice());
    setPhase("READY");
    setSub("1번째 주사위를 굴려 주세요!");
  }

  function roll() {
    if (rolling) return;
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
    setPhase(`${which}차 굴림`);
    setStatus({ text: `${player} 님의 ${which}번째 주사위가 굴러갑니다…`, error: false });
    setDie(idx, { state: "rolling", face: result, label: "굴리는 중…" });

    const finishRoll = () => {
      setRolling(false);
      setDie(idx, { state: "done", face: result, label: result + "점" });
      if (which === 1) {
        setValues([result, null]);
        setStep(1);
        setPhase("1차 완료");
        setSub(`1번째: ${result}점! 이제 2번째 주사위를 굴려 합계를 내세요.`);
        setStatus({ text: `${player} 님 1번째 눈은 ${result}! 두 번째 주사위를 굴려 주세요.`, error: false });
        return;
      }
      const d1 = first ?? 0;
      const sum = d1 + result;
      const isDouble = d1 === result;
      setValues([d1, result]);
      setStep(2);
      setPhase(isDouble ? "DOUBLE!" : "FINISH");
      setSub((isDouble ? "✨ 더블! " : "") + `${d1} + ${result} = 합계 ${sum}점!`);
      report(player+" · "+d1+" + "+result+" = "+sum+"점",[{name:player,value:sum}]);
      if(match)return;
      const saved = recordScore("dice", player, sum, { roll: [d1, result] });
      setStatus({
        text: `🎲 ${player} 님 합계 ${sum}점 기록! (최고 ${saved.entry.best}점 · 누적 ${saved.entry.total}점)`,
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
    if (rolling) return;
    const roster = rosterStore.get();
    const cur = getActivePlayer();
    const next = roster[(roster.indexOf(cur) + 1) % roster.length];
    selectPlayer(next);
    resetRound();
    setStatus({ text: `${next} 님 차례로 바꿨어요. 1번째 주사위를 굴려 주세요!`, error: false });
  }

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    const tag = (document.activeElement?.tagName ?? "").toUpperCase();
    if (e.code === "Space" && !["INPUT", "TEXTAREA", "BUTTON", "SELECT"].includes(tag)) {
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
  const rollLabel =
    step === 1 ? "🎲 2번째 주사위 굴리기" : step === 2 ? "🎲 다시 1번째 굴리기" : "🎲 1번째 주사위 굴리기";

  return (
    <GameLayout
      panel={
        <Panel step="01 / 플레이어 선택" title="주사위 2번 합계 승부!" summary={`도전자: ${activePlayer}`}>
          {/* Picking a player starts a fresh round for them. */}
          <PlayerPicker game="dice" disabled={rolling} onSelect={resetRound} onRosterChange={resetRound} />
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
        <StageHeader step="02 / 두 번의 행운" title="더블 주사위 대결" aside={<PhaseBadge>{phase}</PhaseBadge>} />
        <HudGrid
          items={[
            { label: "1번째 눈", value: values[0] ?? "-" },
            { label: "2번째 눈", value: values[1] ?? "-" },
            { label: "합친 숫자", value: sum === null ? "-" : sum + "점" },
          ]}
        />
        <div className="relative mt-4 rounded-[18px] border-2 border-ink bg-well px-[18px] py-6 text-center">
          {step === 2 && !rolling && !match && sum !== null && (
            <StageOverlay
              title={values[0] === values[1] ? `✨ 더블! ${sum}점` : `🎲 합계 ${sum}점!`}
              description={`${activePlayer} 님 · ${values[0]} + ${values[1]} = ${sum}점`}
            >
              <button
                type="button"
                onClick={roll}
                className="min-h-12 rounded-xl border-2 border-ink bg-accent px-5 text-base font-bold text-accent-foreground shadow-[0_4px_0_var(--color-ink-shadow)]"
              >
                🎲 한 판 더 굴리기
              </button>
              <button
                type="button"
                onClick={nextPlayer}
                className="min-h-12 rounded-xl border-2 border-ink bg-secondary px-4 text-sm font-bold text-foreground shadow-[0_3px_0_var(--color-ink-shadow)]"
              >
                ➡️ 다음 플레이어
              </button>
              <button
                type="button"
                onClick={() => copyText(`${activePlayer} · ${values[0]} + ${values[1]} = ${sum}점`)}
                className="min-h-12 rounded-xl border border-border bg-field px-4 text-sm font-bold"
              >
                결과 복사
              </button>
            </StageOverlay>
          )}
          <div className="mb-4 flex justify-evenly gap-3 pt-8">
            {dice.map((d, i) => (
              <div
                key={i}
                ref={(el) => {
                  cardRefs.current[i] = el;
                }}
                className="flex min-w-0 flex-col items-center gap-4"
              >
                <Cube die={d} />
                <span data-arrived={d.state==="done"} className="text-xs font-black text-subtle">{d.label}</span>
              </div>
            ))}
          </div>
          <p className="mb-[18px] min-h-[22px] text-[13px] text-subtle">{sub}</p>
          <div className="flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              disabled={rolling}
              onClick={roll}
              className={cn(
                "w-full max-w-[340px] touch-manipulation rounded-xl border-2 border-ink px-6 py-[18px] text-lg font-bold shadow-[0_5px_0_var(--color-ink-shadow)] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 disabled:opacity-45",
                step === 1 ? "bg-hot text-hot-foreground" : "bg-accent text-accent-foreground",
              )}
            >
              {rollLabel}
            </button>
            {!match && step===1 && !risk && <button className="rounded-xl bg-field px-3 font-bold" disabled={rolling} onClick={()=>{roundOwner.current=null;setStep(0);setRisk(true);setDice(freshDice());setValues([null,null]);setSub("첫 눈을 포기했어요. 한 번만 다시 굴려요!");setPhase("RETRY")}}>첫 눈 포기 · 한 번 다시 굴리기</button>}
            <button
              type="button"
              disabled={rolling}
              hidden={!!match} onClick={nextPlayer}
              className="rounded-xl border-2 border-ink bg-secondary px-[18px] py-4 text-sm font-bold text-foreground shadow-[0_5px_0_var(--color-ink-shadow)] transition-transform hover:-translate-y-0.5 disabled:opacity-45"
            >
              ➡️ 다음 플레이어
            </button>
          </div>
        </div>
        <StatusLine text={status.text} error={status.error} />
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
      </Stage>
    </GameLayout>
  );
}
