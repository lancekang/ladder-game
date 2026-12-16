"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { GameLayout, Hint, HudGrid, Panel, PhaseBadge, Stage, StageHeader, StatusLine } from "@/components/game-layout";
import { PlayerPicker, useActivePlayer } from "@/components/player-picker";
import { RankingBoard } from "@/components/ranking-board";
import { cn } from "@/lib/utils";
import { celebrate } from "@/lib/celebrate";
import { prefersReducedMotion, randomInt } from "@/lib/random";
import { rosterStore } from "@/lib/roster";
import { getActivePlayer, recordScore, selectPlayer } from "@/lib/scores";

const DIE_FACES = ["🎲", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];
type DieState = { face: string; label: string; state: "idle" | "rolling" | "done" };
const freshDice = (): [DieState, DieState] => [
  { face: "🎲", label: "1번째", state: "idle" },
  { face: "🎲", label: "2번째", state: "idle" },
];

export default function DiceGame() {
  const activePlayer = useActivePlayer();
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [values, setValues] = useState<[number | null, number | null]>([null, null]);
  const [dice, setDice] = useState(freshDice);
  const [rolling, setRolling] = useState(false);
  const [phase, setPhase] = useState("READY");
  const [sub, setSub] = useState("1번째 주사위를 굴려 주세요!");
  const [status, setStatus] = useState({ text: "주사위를 두 번 굴려 합친 숫자로 순위를 겨뤄 보세요!", error: false });

  // Who rolled the first die of the current round: the second die only completes their round.
  const roundOwner = useRef<string | null>(null);
  const timers = useRef<{ interval?: ReturnType<typeof setInterval>; timeout?: ReturnType<typeof setTimeout> }>({});
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(
    () => () => {
      clearInterval(timers.current.interval);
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
    setStep(0);
    setValues([null, null]);
    setDice(freshDice());
    setPhase("READY");
    setSub("1번째 주사위를 굴려 주세요!");
  }

  function roll() {
    if (rolling) return;
    const player = getActivePlayer();
    // A half-finished round belongs to whoever rolled its first die; anyone else starts fresh.
    const resume = step === 1 && roundOwner.current === player;
    if (step !== 0 && !resume) resetRound();
    const current = resume ? 1 : 0;
    if (current === 0) roundOwner.current = player;
    const which = (current + 1) as 1 | 2;
    const idx = (which - 1) as 0 | 1;
    const result = 1 + randomInt(6);
    const first = current === 1 ? values[0]! : null;
    setRolling(true);
    setPhase(`${which}차 굴림`);
    setStatus({ text: `${player} 님의 ${which}번째 주사위가 굴러갑니다…`, error: false });
    setDie(idx, { state: "rolling" });

    const finishRoll = () => {
      clearInterval(timers.current.interval);
      setRolling(false);
      setDie(idx, { state: "done", face: DIE_FACES[result], label: result + "점" });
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
      const saved = recordScore("dice", player, sum, { roll: [d1, result] });
      setStatus({
        text: `🎲 ${player} 님 합계 ${sum}점 기록! (최고 ${saved.entry.best}점 · 누적 ${saved.entry.total}점)`,
        error: false,
      });
      if (sum >= 10 || isDouble) celebrate(cardRefs.current[1]);
    };

    if (prefersReducedMotion()) {
      finishRoll();
      return;
    }
    timers.current.interval = setInterval(() => setDie(idx, { face: DIE_FACES[1 + randomInt(6)] }), 65);
    timers.current.timeout = setTimeout(finishRoll, 380);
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
  const rollLabel = step === 1 ? "🎲 2번째 주사위 굴리기" : step === 2 ? "🎲 다시 1번째 굴리기" : "🎲 1번째 주사위 굴리기";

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
        <div className="mt-4 rounded-[18px] border-2 border-ink bg-well px-[18px] py-6 text-center">
          <div className="mb-3.5 flex justify-center gap-[18px]">
            {dice.map((d, i) => (
              <div
                key={i}
                ref={(el) => {
                  cardRefs.current[i] = el;
                }}
                className={cn(
                  "flex size-[90px] flex-col items-center justify-center gap-0.5 rounded-[20px] border-2 border-ink shadow-[0_5px_0_var(--color-ink-shadow)] sm:size-[104px]",
                  d.state === "rolling" ? "animate-dice-roll bg-warn-soft" : d.state === "done" ? "bg-success-soft" : "bg-field",
                )}
              >
                <span className="text-[42px] leading-none sm:text-5xl">{d.face}</span>
                <span className="text-xs font-black text-subtle">{d.label}</span>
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
            <button
              type="button"
              disabled={rolling}
              onClick={nextPlayer}
              className="rounded-xl border-2 border-ink bg-secondary px-[18px] py-4 text-sm font-bold text-foreground shadow-[0_5px_0_var(--color-ink-shadow)] transition-transform hover:-translate-y-0.5 disabled:opacity-45"
            >
              ➡️ 다음 플레이어
            </button>
          </div>
        </div>
        <StatusLine text={status.text} error={status.error} />
        <RankingBoard
          game="dice"
          title="🏆 주사위 랭킹"
          tabs={[
            { scope: "dice", mode: "latest", label: "최근 기록" },
            { scope: "dice", mode: "best", label: "최고 합계" },
            { scope: "dice", mode: "total", label: "누적 합계" },
          ]}
          onReset={(msg) => setStatus({ text: msg, error: false })}
        />
      </Stage>
    </GameLayout>
  );
}
