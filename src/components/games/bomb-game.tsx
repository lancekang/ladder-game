"use client";
import {useReport, cue, copyText} from "@/lib/play";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { GameLayout, Hint, Panel, PhaseBadge, Stage, StageHeader, StageOverlay, StatusLine } from "@/components/game-layout";
import { RosterBox } from "@/components/roster-box";
import { cn } from "@/lib/utils";
import { celebrate, flashScreen, shake, shockwave } from "@/lib/celebrate";
import { shuffled } from "@/lib/random";
import { rosterStore, useRoster, useRosterChangedElsewhere } from "@/lib/roster";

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
  const [settings, setSettings] = useState<Settings>({ tiles: 12, bombs: 1, useTurns: true, mode:"normal" });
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
    const next: Board = { ...board, opened };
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
        say(`💥 ${who} 님 폭탄 당첨! 모든 폭탄이 터졌어요. 새 판을 눌러 다시 시작하세요.`);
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
        say("🎉 남은 칸은 전부 폭탄! 안전한 칸을 모두 피했습니다!");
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
          step="02 / 두근두근 선택"
          title="폭탄을 피해 눌러보세요!"
          aside={
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" className="min-h-10 bg-field" onClick={() => rebuild()}>
                ↻ 새 판
              </Button>
              <PhaseBadge>{phase}</PhaseBadge>
            </div>
          }
        />
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 rounded-xl bg-primary-soft px-3.5 py-3 text-sm">
          <span>{current ? <>현재 차례: <strong>{current}</strong></> : "자유 모드 (참가자 없음)"}</span>
          <span>
            남은 폭탄 {remBombs}개 / {left}칸 ({left > 0 ? ((remBombs / left) * 100).toFixed(1) : "0.0"}%)
          </span>
        </div>

        <div ref={gridRef} className="relative mt-4 grid grid-cols-3 gap-2.5 sm:grid-cols-4">
          {board.ended && (
            <StageOverlay
              title={phase === "CLEAR!" ? "🎉 클리어!" : "💥 게임 종료!"}
              description={endSummary}
            >
              <Button variant="cta" className="min-h-11 px-5" onClick={() => rebuild()}>
                💣 새 판 시작
              </Button>
              <Button variant="soft" className="min-h-11 px-4" onClick={() => copyText(endSummary)}>
                결과 복사
              </Button>
            </StageOverlay>
          )}
          {Array.from({ length: board.tiles }, (_, i) => {
            const state = board.opened.get(i);
            const hiddenBomb = !state && board.revealBombs && board.bombs.has(i);
            const disabled = board.ended || Boolean(state);
            return (
              <button
                key={i}
                type="button"
                disabled={disabled}
                onClick={(e) => press(i, e.currentTarget)}
                className={cn(
                  state==="safe" && "tile-safe",state==="boom" && "tile-boom",
                  "gift-tile flex aspect-square min-h-16 touch-manipulation flex-col items-center justify-center gap-1 rounded-2xl border-2 px-1 py-2 text-2xl transition-transform",
                  state === "safe" && "cursor-default border-success-line bg-success-soft shadow-[0_2px_0_var(--color-success-line)]",
                  state === "boom" && "cursor-default border-destructive bg-danger-soft shadow-[0_2px_0_var(--destructive)]",
                  hiddenBomb && "cursor-default border-danger-line bg-danger-soft opacity-85",
                  !state &&
                    !hiddenBomb &&
                    "border-ink bg-card shadow-[0_4px_0_var(--color-ink-shadow)] enabled:hover:-translate-y-0.5 disabled:cursor-default",
                )}
              >
                {state === "safe" ? "🍀" : state === "boom" ? "💥" : hiddenBomb ? "💣" : "🎁"}
                <span
                  className={cn(
                    "text-[11px] font-extrabold",
                    state === "safe" ? "text-success" : state === "boom" ? "text-danger" : "text-subtle",
                  )}
                >
                  {state === "safe" ? "세이프" : state === "boom" ? "당첨!" : hiddenBomb ? "폭탄" : `${i + 1}번`}
                </span>
              </button>
            );
          })}
        </div>

        <StatusLine text={status.text} error={status.error} />
        {board.losers.length > 0 && (
          <div className="mt-3.5 flex flex-wrap gap-2" aria-live="polite">
            {board.losers.map((l) => (
              <span
                key={l.tile}
                className="rounded-full border-[1.5px] border-danger-line bg-danger-soft px-3 py-1.5 text-[13px] font-extrabold text-danger"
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
