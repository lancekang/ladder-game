"use client";
import {useReport, cue} from "@/lib/play";

import { useRef, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ActionBar, CopyResult, GameLayout, Hint, Panel, PhaseBadge, Stage, StageHeader, StatusLine } from "@/components/game-layout";
import { mascotAt } from "@/lib/constants";
import styles from "./bomb.module.css";
import { RosterBox } from "@/components/roster-box";
import { cn } from "@/lib/utils";
import { celebrate, flashScreen, shake, shockwave } from "@/lib/celebrate";
import { shuffled } from "@/lib/random";
import { rosterStore, useRoster, useRosterChangedElsewhere } from "@/lib/roster";

const DEFAULTS: Settings = { tiles: 12, bombs: 1, useTurns: true, mode: "normal" };
const TILE_OPTIONS = [8, 12, 16, 20];

/** Up to one fewer bomb than there are participants (and always one safe tile). */
const maxBombs = (players: number, tiles: number) => Math.max(1, Math.min(players - 1, tiles - 1));
const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

interface Settings {
  tiles: number;
  bombs: number;
  useTurns: boolean;
  mode:"normal"|"survival"|"chain";
}
interface Board {
  tiles: number;
  bombs: Set<number>;
  opened: Map<number, "safe" | "boom">;
  players: string[];
  turn: number;
  lastPick?: number;
  losers: { who: string; tile: number }[];
  ended: boolean;
  /** Unopened bombs shown once every safe tile is gone. */
  revealBombs: boolean;
}

function newBoard({ tiles, bombs, useTurns }: Settings): Board {
  const count = Math.min(tiles - 1, bombs);
  const picks = shuffled(Array.from({ length: tiles }, (_, i) => i)).slice(0, count);
  return {
    tiles,
    bombs: new Set(picks),
    opened: new Map(),
    players: useTurns ? rosterStore.get() : [],
    turn: 0,
    losers: [],
    ended: false,
    revealBombs: false,
  };
}

const startMsg = (b: Board) =>
  b.players.length ? `${b.players[0]} 님부터 안전한 칸을 골라 눌러 주세요!` : "아무 칸이나 눌러 폭탄을 피해 보세요!";
const remainingBombs = (b: Board) => [...b.bombs].filter((i) => !b.opened.has(i)).length;
const whoseTurn = (b: Board) => (b.players.length ? b.players[b.turn % b.players.length] : null);

export default function BombGame() {
 const report=useReport("bomb");
  const roster = useRoster();
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [board, setBoard] = useState(() => newBoard(settings));
  const [phase, setPhase] = useState("PLAYING");
  const [status, setStatus] = useState(() => ({ text: startMsg(board), error: false }));
  const gridRef = useRef<HTMLDivElement>(null);

  const say = (text: string, error = false) => setStatus({ text, error });

  function rebuild(next: Partial<Settings> = {}) {
    const s = { ...settings, ...next };
    s.bombs = Math.min(s.bombs, maxBombs(rosterStore.get().length, s.tiles));
    if(s.mode==="survival"){s.useTurns=true;s.tiles=Math.max(12,s.tiles);s.bombs=rosterStore.get().length-1;}
    setSettings(s);
    const b = newBoard(s);
    setBoard(b);
    setPhase("PLAYING");
    say(startMsg(b));
  }

  // A roster change in another tab would leave the turn order and bomb limit stale.
  useRosterChangedElsewhere(() => rebuild());

  function press(i: number, el: HTMLElement) {
    if (board.ended || board.opened.has(i)) return;
    const who = whoseTurn(board) ?? "도전자";
    const opened = new Map(board.opened);
    const next: Board = { ...board, opened, lastPick: i };
    if (board.bombs.has(i)) {
      opened.set(i, "boom");
      next.losers = [...board.losers, { who, tile: i }];
      if(settings.mode==="survival"){
        const cursor=board.turn%board.players.length;
        next.players=board.players.filter(n=>n!==who);
        next.turn=cursor-1;
      }
      if(settings.mode==="chain"){
        for(let j=i+1;j<board.tiles&&board.bombs.has(j)&&!opened.has(j);j++){
          opened.set(j,"boom");next.losers.push({who,tile:j});
        }
        for(let j=i-1;j>=0&&board.bombs.has(j)&&!opened.has(j);j--){
          opened.set(j,"boom");next.losers.push({who,tile:j});
        }
      }
      const rem = remainingBombs(next);
      if (rem === 0) {
        next.ended = true;
        setPhase("BOOM!");
        say(`💥 ${who} 님 폭탄 당첨! 모든 폭탄이 터졌어요. 새 판 시작을 눌러 다시 시작하세요.`);
      } else {
        next.turn += 1;
        say(`💥 ${who} 님 당첨! 아직 폭탄 ${rem}개가 남아 있어요. 계속 진행하세요!`);
      }
      shake(gridRef.current, settings.mode === "chain" ? 1.8 : 1.3);
      flashScreen("boom");
      shockwave(el, "#ff7a18", 150);
      celebrate(el, "boom");
    } else {
      opened.set(i, "safe");
      next.turn += 1;
      const remSafe = next.tiles - opened.size - remainingBombs(next);
      if (remSafe === 0) {
        next.ended = true;
        next.revealBombs = true;
        setPhase("CLEAR!");
        celebrate(gridRef.current, "fireworks");
        say("🎉 남은 칸은 전부 폭탄! 안전한 칸을 모두 찾았어요!");
      } else {
        const nextWho = whoseTurn(next);
        say(`🍀 ${who} 세이프! → ${nextWho ? nextWho + " 님 차례!" : "다음 칸을 골라 주세요!"}`);
      }
    }
    if(next.ended&&settings.mode==="survival"){const text=(next.players.length>1?"공동 생존 · ":"생존 · ")+next.players.join(" · ");say(text);report(text)}
    else if(next.ended){
      const uniqueLosers=[...new Set(next.losers.map(l=>l.who))];
      report(uniqueLosers.length?"폭탄 당첨 · "+uniqueLosers.join(", "):"전원 무사 통과");
    }
    else cue(board.bombs.has(i)?"bell":"tap");
    setBoard(next);
  }


  const left = board.tiles - board.opened.size;
  const remBombs = remainingBombs(board);
  const current = whoseTurn(board);
  const odds = ((remBombs / Math.max(1, left)) * 100).toFixed(1);
  const uniqueLosers = [...new Set(board.losers.map((l) => l.who))];
  const endSummary =
    settings.mode === "survival"
      ? (board.players.length > 1 ? "공동 생존 · " : "생존 · ") + board.players.join(" · ")
      : uniqueLosers.length
        ? "폭탄 당첨 · " + uniqueLosers.join(", ")
        : "전원 무사 통과";

  return (
    <GameLayout
      panel={
        <Panel
          step="01 / 파티 설정"
          title="돌아가며 하나씩!"
          summary={`${settings.useTurns ? `참가자 ${board.players.length}명 차례대로` : "자유 모드"} · ${settings.tiles}칸 · 폭탄 ${settings.bombs}개`}
          onReset={() => rebuild(DEFAULTS)}
        >
          <div className="play-actions mb-3">{(["normal","survival","chain"] as const).map((mode,i)=><button key={mode} aria-pressed={settings.mode===mode} onClick={()=>rebuild({mode,bombs:mode==="chain"?Math.min(3,roster.length-1):1})}>{["일반","생존","연쇄"][i]}</button>)}</div>
          {settings.mode!=="normal"&&<Hint>{settings.mode==="survival"?"폭탄에 걸리면 탈락! 마지막까지 살아남으세요.":"인접한 번호에도 폭탄이 있으면 연이어 터져요."}</Hint>}
          <RosterBox onMessage={say} onChange={() => rebuild()} />
          <label className="mt-1.5 inline-flex min-h-10 cursor-pointer items-center gap-2 py-2 text-[13px] font-bold text-ink">
            <Checkbox disabled={settings.mode==="survival"} checked={settings.useTurns} onCheckedChange={(v) => rebuild({ useTurns: v === true })} />
            참가자 차례 순서대로 진행
          </label>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <SettingSelect
              label="버튼 개수"
              value={settings.tiles}
              options={TILE_OPTIONS}
              unit="칸"
              onChange={(tiles) => rebuild({ tiles })}
            />
            {settings.mode!=="survival"&&<SettingSelect
              label="폭탄 개수"
              value={settings.bombs}
              options={range(maxBombs(roster.length, settings.tiles))}
              unit="개"
              onChange={(bombs) => rebuild({ bombs })}
            />}
          </div>
          <Hint>사다리·경주처럼 기록 저장 없이 즉석에서 벌칙/커피 내기하기 좋습니다.</Hint>
        </Panel>
      }
    >
      <Stage>
        <StageHeader
          title={board.ended ? "이번 판 결과" : "폭탄을 피해 눌러보세요!"}
          aside={<PhaseBadge>{phase}</PhaseBadge>}
        />
        <div className={styles.panel} data-phase={phase}>
          {board.ended ? (
            <>
              <div className={styles.turn} role="status" aria-live="polite">
                <span aria-hidden>{settings.mode === "survival" || !uniqueLosers.length ? "🏆" : "💥"}</span>
                <div><small>마지막 선택 · {(board.lastPick ?? 0) + 1}번</small><strong>{endSummary}</strong></div>
              </div>
              <CopyResult text={endSummary} tone="arena" />
            </>
          ) : (
            <>
              <div className={styles.turn}>
                <span aria-hidden>{current ? mascotAt(roster.indexOf(current)) : "🎲"}</span>
                <div>
                  <small>{settings.mode === "survival" ? `생존 ${board.players.length}명` : settings.mode === "chain" ? "연쇄 모드" : "일반 모드"}</small>
                  <strong>{current ? `${current} 차례` : "자유 선택"}</strong>
                </div>
              </div>
              <div className={styles.odds}>
                <small>폭탄 {remBombs}개 / {left}칸</small>
                <strong>💣 {odds}%</strong>
                <div aria-hidden><i style={{ width: odds + "%" }} /></div>
              </div>
            </>
          )}
        </div>

        <div ref={gridRef} className={cn(styles.grid, "relative mt-4 grid flex-1 auto-rows-fr grid-cols-4 gap-2.5")}>
          {Array.from({ length: board.tiles }, (_, i) => {
            const state = board.opened.get(i);
            const hiddenBomb = !state && board.revealBombs && board.bombs.has(i);
            const disabled = board.ended || Boolean(state);
            const last = board.lastPick === i;
            const label = state === "safe" ? "안전" : state === "boom" ? "폭발" : hiddenBomb ? "남은 폭탄" : "미개봉";
            return (
              <button
                key={i}
                type="button"
                disabled={disabled}
                aria-label={`${i + 1}번 ${label}${last ? ", 마지막 선택" : ""}`}
                data-last={last}
                data-state={state ?? (hiddenBomb ? "hidden" : board.ended ? "closed" : "ready")}
                style={state === "boom" && settings.mode === "chain" ? { animationDelay: Math.min(5, Math.abs(i - (board.lastPick ?? i))) * 60 + "ms" } : undefined}
                onClick={(e) => press(i, e.currentTarget)}
                className={cn(
                  state==="safe" && "tile-safe",state==="boom" && "tile-boom",
                  "gift-tile flex min-h-16 sm:min-h-24 touch-manipulation flex-col items-center justify-center gap-0.5 rounded-lg border-2 px-1 py-1 text-2xl transition-transform",
                  state === "safe" && "cursor-default border-success-line bg-success-soft shadow-[0_2px_0_var(--color-success-line)]",
                  state === "boom" && "cursor-default border-destructive bg-danger-soft shadow-[0_2px_0_var(--destructive)]",
                  hiddenBomb && "cursor-default border-danger-line bg-danger-soft opacity-85",
                  !state &&
                    !hiddenBomb &&
                    "border-ink bg-card shadow-[0_4px_0_var(--color-ink-shadow)] enabled:hover:-translate-y-0.5 disabled:cursor-default",
                )}
              >
                <span aria-hidden className={styles.icon}>{state === "safe" ? "🍀" : state === "boom" ? "💥" : hiddenBomb ? "💣" : "🎁"}</span>
                <span
                  className={cn(
                    "text-[11px] font-extrabold",
                    state === "safe" ? "text-success" : state === "boom" ? "text-danger" : "text-subtle",
                  )}
                >
                  {i + 1}번{state === "safe" ? " 안전" : state === "boom" ? " 폭발" : hiddenBomb ? " 폭탄" : ""}
                </span>
              </button>
            );
          })}
        </div>

        <ActionBar
          lockKey={board.ended ? "done" : "play"}
          left={{ label: "↺ 처음부터", disabled: board.ended || board.opened.size === 0, onClick: () => rebuild() }}
          main={
            board.ended
              ? { label: "💣 새 판 시작", onClick: () => rebuild() }
              : { label: current ? `${current} 님, 칸을 고르세요` : "칸을 고르세요", hint: true }
          }
        />
        {!board.ended && <StatusLine text={status.text} error={status.error} />}
        {board.losers.length > 0 && (
          <div className="mt-3.5 flex flex-wrap gap-2" aria-live="polite">
            {board.losers.map((l) => (
              <span
                key={l.tile}
                className="rounded-lg border-[1.5px] border-danger-line bg-danger-soft px-3 py-1.5 text-[13px] font-extrabold text-danger"
              >
                💥 {l.who} 당첨! ({l.tile + 1}번)
              </span>
            ))}
          </div>
        )}

      </Stage>
    </GameLayout>
  );
}

function SettingSelect({
  label,
  value,
  options,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  options: number[];
  unit: string;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="mb-1.5 text-xs font-bold text-foreground">{label}</div>
      <Select value={String(value)} onValueChange={(v) => onChange(Number(v))}>
        <SelectTrigger className="h-10! w-full bg-field" aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o} value={String(o)}>
              {o}
              {unit}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
