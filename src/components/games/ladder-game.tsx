"use client";
import {useReport, cue} from "@/lib/play";
import { Crown, Trophy, X } from "lucide-react";
import styles from "./ladder-awards.module.css";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ActionBar, CopyResult, GameLayout, FieldLabel, Hint, Panel, Stage, StageHeader, StageOverlay, StatusLine, showBoard } from "@/components/game-layout";
import { RosterBox } from "@/components/roster-box";
import { cn } from "@/lib/utils";
import { colorAt, mascotAt } from "@/lib/constants";
import { celebrate, flashScreen, shockwave } from "@/lib/celebrate";
import { prefersReducedMotion, randomInt, shuffled } from "@/lib/random";
import { rosterStore, squadStore, useRoster, useRosterChangedElsewhere } from "@/lib/roster";
import { type HostDay, currentHostAway, currentHostDays, matchHostSquadKey } from "@/lib/host";

/* ---------------- pure ladder logic ---------------- */

const ROWS = 16;
const ROW_GAP = 18;
const BOTTOM_Y = 310;
const COL_W = 90;
const MAX_PRIZE_LENGTH = 30;
const x = (c: number) => COL_W / 2 + c * COL_W;

type Rungs = number[][];
type Point = [col: number, y: number];

/** 16 rows of rungs; a rung at `c` joins columns c and c+1. Rungs never share a column. */
function createRungs(n: number): Rungs {
  return Array.from({ length: ROWS }, () => {
    const row: number[] = [];
    for (let c = 0; c < n - 1; c++) {
      if (randomInt(100) < 43) {
        row.push(c);
        c++;
      }
    }
    return row;
  });
}

function trace(start: number, rows: Rungs): { end: number; points: Point[] } {
  let c = start;
  const points: Point[] = [[c, 0]];
  rows.forEach((row, r) => {
    const y = (r + 1) * ROW_GAP;
    points.push([c, y]);
    if (row.includes(c)) c++;
    else if (row.includes(c - 1)) c--;
    points.push([c, y]);
  });
  points.push([c, BOTTOM_Y]);
  return { end: c, points };
}

type PrizeMode = "winner" | "host" | "custom";
const PRIZE_MODES: { mode: PrizeMode; label: string }[] = [
  { mode: "winner", label: "🎯 꽝 · 당첨 1명" },
  { mode: "host", label: "📅 이달 호스트 날짜" },
  { mode: "custom", label: "✏️ 직접 입력" },
];

function generatedPrizes(mode: Exclude<PrizeMode, "custom">, n: number, days: HostDay[]): string[] {
  if (mode === "winner") return Array.from({ length: n }, (_, i) => (i === n - 1 ? "당첨" : "꽝"));
  const tickets: string[][] = Array.from({ length: n }, () => []);
  days.forEach((d, i) => tickets[i % n].push(d.label));
  return tickets.map((list) => (list.length ? list.join(" · ") + " 호스트" : "면제 🎉"));
}

const parseLines = (text: string) =>
  text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

interface Ladder {
  names: string[];
  prizes: string[];
  rows: Rungs;
}
interface Reveal {
  i: number;
  end: number;
}
type Built = { ok: true; ladder: Ladder } | { ok: false; msg: string };

function buildLadder(roster: string[], mode: PrizeMode, customText: string): Built {
  const sqState = squadStore.get();
  const activeSquad = sqState.squads.find((s) => s.id === sqState.activeSquadId);
  const activeSquadKey = activeSquad ? matchHostSquadKey(activeSquad) : null;
  const days = currentHostDays(activeSquadKey);
  const away = currentHostAway();
  // Host-date ladders leave out whoever is away this month.
  const names = mode === "host" ? roster.filter((n) => !away.includes(n)) : roster;
  if (mode === "host" && names.length < 2) {
    return { ok: false, msg: `이번 달 빠지는 사람을 빼면 ${names.length}명이에요. 2명 이상이어야 사다리를 만들 수 있어요.` };
  }
  const prizes = mode === "custom" ? parseLines(customText) : generatedPrizes(mode, names.length, days);
  if (names.length < 2 || names.length > 10) {
    return { ok: false, msg: `사다리는 2~10명이 탈 수 있어요. 지금 ${names.length}명이에요.` };
  }
  if (names.length !== prizes.length) {
    return { ok: false, msg: `결과는 참가자(${names.length}명)와 같은 개수로 입력해 주세요. 지금 ${prizes.length}개예요.` };
  }
  if (prizes.some((s) => s.length > MAX_PRIZE_LENGTH)) {
    return { ok: false, msg: `결과는 각각 ${MAX_PRIZE_LENGTH}자 이내로 입력해 주세요.` };
  }
  return {
    ok: true,
    ladder: {
      names,
      prizes: shuffled(prizes),
      rows: createRungs(names.length),
    },
  };
}

/* ---------------- component ---------------- */

const DEFAULT_CUSTOM = "꽝\n꽝\n꽝\n꽝\n당첨";
const READY_MSG = "이름을 눌러 사다리를 타 보세요.";

export default function LadderGame() {
 const report=useReport("ladder");
  const rosterCount = useRoster().length;
  const [mode, setMode] = useState<PrizeMode>("winner");
  const [customText, setCustomText] = useState(DEFAULT_CUSTOM);
  const [initial] = useState(() => buildLadder(rosterStore.get(), "winner", DEFAULT_CUSTOM));
  const [ladder, setLadder] = useState<Ladder | null>(initial.ok ? initial.ladder : null);
  const [reveals, setReveals] = useState<Reveal[]>([]);
  const [routes, setRoutes] = useState<{ i: number; points: Point[]; duration: number }[]>([]);
  const [active, setActive] = useState<number | null>(null);
  const [fast, setFast] = useState(false);
  const [overflow, setOverflow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState({ text: initial.ok ? READY_MSG : initial.msg, error: !initial.ok });

  // Refs mirror state that the async "reveal all" loop must read without stale closures.
  const busyRef = useRef(false);
  const mountedRef = useRef(true);
  const revealedRef = useRef(new Set<number>());
  const resolvers = useRef(new Map<number, () => void>());
  const boardRef = useRef<HTMLDivElement>(null);
  const outcomeRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    mountedRef.current = true;
    const map = resolvers.current;
    return () => {
      mountedRef.current = false;
      map.forEach((resolve) => resolve());
      map.clear();
    };
  }, []);

  const say = (text: string, error = false) => setStatus({ text, error });
  const lock = (v: boolean) => {
    busyRef.current = v;
    setBusy(v);
  };

  function rebuild(names = rosterStore.get(), m = mode, text = customText) {
    if (busyRef.current) return;
    const built = buildLadder(names, m, text);
    if (!built.ok) {
      // The ladder on screen no longer matches the settings: lock it until a rebuild works.
      setDirty(true);
      say(built.msg, true);
      return;
    }
    setActive(null);
    setLadder(built.ladder);
    setReveals([]);
    setRoutes([]);
    revealedRef.current = new Set();
    setDirty(false);
    say(READY_MSG);
  }

  // A roster change in another tab: rebuild so the board matches the roster.
  useRosterChangedElsewhere(() => rebuild());

  useEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    const observer = new ResizeObserver(() => setOverflow(board.scrollWidth > board.clientWidth));
    observer.observe(board);
    return () => observer.disconnect();
  }, [ladder]);

  function inspect({ i, end }: Reveal) {
    if (!ladder || busyRef.current || dirty) return;
    setActive(i);
    say(`${ladder.names[i]} → ${ladder.prizes[end]}`);
    outcomeRefs.current[end]?.scrollIntoView({
      block: "nearest", inline: "center", behavior: prefersReducedMotion() ? "instant" : "smooth",
    });
  }

  async function reveal(i: number, group = false) {
    if (!ladder || (busyRef.current && !group) || dirty || revealedRef.current.has(i)) return;
    if (!group) lock(true);
    revealedRef.current.add(i);
    setActive(i);
    if (!group) cue("tap");
    const route = trace(i, ladder.rows);
    const animate = !prefersReducedMotion();
    say(`${ladder.names[i]} 님의 사다리를 따라가는 중…`);
    await new Promise<void>((resolve) => {
      resolvers.current.set(i, resolve);
      const duration = !animate ? 0 : fast ? 350 : 1600;
      setRoutes((r) => [...r, { i, points: route.points, duration }]);
    });
    if (!mountedRef.current) return;
    setReveals((r) => [...r, { i, end: route.end }]);
    const prize = ladder.prizes[route.end];
    const won = mode === "winner" && prize === "당첨";
    say(`${won ? "🎉 " : ""}${ladder.names[i]} → ${prize}`);
    const outcome = outcomeRefs.current[route.end];
    const allDone = revealedRef.current.size === ladder.names.length;
    if (!group || allDone) outcome?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    if (outcome && animate) {
      const flip = outcome.animate([{ transform: "rotateY(90deg) scale(.8)" }, { transform: "rotateY(0) scale(1)" }], {
        duration: fast ? 180 : 350,
        easing: "ease-out",
      });
      if (won) shockwave(outcome, "#fbbf24", 120);
      if (allDone && mode !== "winner") {
        flashScreen("gold");
        celebrate(outcome, "fireworks");
      } else if (won && !allDone) {
        celebrate(outcome, "confetti");
      }
      if ((group && !fast && !allDone) || (allDone && mode === "winner")) {
        await flip.finished.catch(() => undefined);
        if (!mountedRef.current) return;
      }
    }
    if(revealedRef.current.size===ladder.names.length)report(ladder.names.map((name,k)=>name+" → "+ladder.prizes[trace(k,ladder.rows).end]).join(" · "));
    if (!group) lock(false);
  }

  async function revealAll() {
    if (!ladder || busyRef.current || dirty) return;
    lock(true);
    showBoard(boardRef.current);
    for (let i = 0; i < ladder.names.length; i++) {
      if (!mountedRef.current) return;
      await reveal(i, true);
    }
    if (!mountedRef.current) return;
    lock(false);
    say("모든 결과가 공개되었어요. 새 사다리로 다시 도전해 보세요!");
  }

  const routeDone = (i: number) => {
    const resolve = resolvers.current.get(i);
    resolvers.current.delete(i);
    resolve?.();
  };


  const n = ladder?.names.length ?? 0;
  const ownerOf = new Map(reveals.map((r) => [r.end, r.i]));
  const revealedSet = new Set(reveals.map((r) => r.i));
  const allRevealed = Boolean(ladder && n > 0 && reveals.length === n && !busy && !dirty);
  const needsNew = !ladder || dirty || allRevealed;
  const summaryText =
    ladder && allRevealed
      ? ladder.names.map((name, k) => `${name} → ${ladder.prizes[trace(k, ladder.rows).end]}`).join(" · ")
      : "";

  return (
    <GameLayout
      panel={
        <Panel
          step="01 / 준비하기"
          title="오늘의 플레이어"
          summary={`참가자 ${mode === "host" ? ladder?.names.length ?? rosterCount : rosterCount}명 · ${PRIZE_MODES.find((p) => p.mode === mode)?.label.slice(2)}`}
          resetDisabled={busy}
          onReset={() => {
            setMode("winner");
            setCustomText(DEFAULT_CUSTOM);
            rebuild(undefined, "winner", DEFAULT_CUSTOM);
          }}
        >
          <RosterBox disabled={busy} onMessage={say} onChange={(names) => rebuild(names)} />

          <FieldLabel>결과 구성</FieldLabel>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {PRIZE_MODES.map((p) => (
              <Button
                key={p.mode}
                variant="chip"
                size="sm"
                className="rounded-lg"
                aria-pressed={mode === p.mode}
                disabled={busy}
                onClick={() => {
                  setMode(p.mode);
                  rebuild(undefined, p.mode);
                }}
              >
                {p.label}
              </Button>
            ))}
          </div>

          {mode === "custom" && (
            <>
              <FieldLabel htmlFor="prizes" className="mt-3">
                결과 직접 입력 (참가자와 같은 개수)
              </FieldLabel>
              <textarea
                id="prizes"
                spellCheck={false}
                disabled={busy}
                value={customText}
                onChange={(e) => {
                  setCustomText(e.target.value);
                  setDirty(true);
                  say("결과 입력이 바뀌었어요. 새 사다리 만들기를 눌러 적용해 주세요.");
                }}
                className="h-[93px] w-full resize-y rounded-lg border-[1.5px] border-border bg-field p-3 leading-relaxed text-foreground md:h-[123px]"
              />
            </>
          )}

          <Hint>참가자를 추가/빼면 사다리가 자동으로 다시 만들어져요.</Hint>
        </Panel>
      }
    >
      <Stage>
        <StageHeader
          title={allRevealed ? "🎉 모든 결과 공개!" : busy && active !== null ? `${ladder?.names[active]} 출발!` : "내 말을 눌러 출발!"}
          aside={allRevealed ? <CopyResult text={summaryText}/> : undefined}
        />

        {ladder && !dirty && (
          <div className="mt-2 flex min-h-11 items-center gap-3 text-sm font-bold">
            <span>공개 {reveals.length}/{n}</span>
            <div className="flex flex-1 gap-1" aria-hidden>
              {ladder.names.map((_, i) => <span key={i} className={cn("h-1.5 flex-1 rounded-full", i < reveals.length ? "bg-primary" : "bg-border")} />)}
            </div>
            {!allRevealed && <label className="flex min-h-11 cursor-pointer items-center gap-2">
              <Checkbox disabled={busy} checked={fast} onCheckedChange={v => setFast(v === true)} />
              빠르게 보기
            </label>}
          </div>
        )}
        {ladder && overflow && <Hint>↔ 좌우로 밀어 다른 참가자도 확인하세요.</Hint>}
        {ladder && (
          <div ref={boardRef} className="dot-grid relative mt-3 scroll-mt-4 scroll-mb-3 overflow-x-auto rounded-2xl border border-border bg-well">
            {dirty && (
              <StageOverlay
                title="결과 입력이 바뀌었어요"
                description="새 사다리를 만들어 바뀐 결과를 적용해 주세요."
              />
            )}
            <div
              className="min-w-[calc(var(--n)*50px+8px)] px-1 py-[18px] md:min-w-[calc(var(--n)*72px+16px)] md:px-2"
              style={{ "--n": n } as React.CSSProperties}
            >
              <div className="grid text-center" style={{ gridTemplateColumns: `repeat(${n},1fr)` }}>
                {ladder.names.map((name, i) => (
                  <button
                    key={name + i}
                    type="button"
                    disabled={busy || dirty}
                    aria-pressed={active === i}
                    onClick={() => {
                      const result = reveals.find(r => r.i === i);
                      if (result) inspect(result);
                      else void reveal(i);
                    }}
                    className={cn("group mx-0.5 min-w-0 rounded-lg px-0.5 pb-2 text-[13px] md:mx-1 md:px-1 font-bold break-words text-foreground disabled:cursor-not-allowed", busy && active !== i && "opacity-50", active === i && "bg-primary-soft ring-2 ring-(--player)")}
                    style={{ "--player": colorAt(i) } as React.CSSProperties}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "glass-piece mx-auto mb-2 flex size-10 items-center justify-center rounded-lg border-2 border-(--player) bg-field text-2xl md:size-12 md:rounded-2xl md:text-[28px] shadow-[0_4px_0_var(--player)] transition-transform group-hover:scale-110 group-hover:rotate-0",
                        i % 2 ? "rotate-[4deg]" : "-rotate-[4deg]",
                        revealedSet.has(i) && "bg-success-soft",
                      )}
                    >
                      {mascotAt(i)}
                    </span>
                    {name}
                  </button>
                ))}
              </div>

              <svg
                viewBox={`0 -10 ${n * COL_W} 330`}
                preserveAspectRatio="none"
                role="img"
                aria-label="참가자와 결과를 연결하는 사다리"
                className="ladder-rails block h-[clamp(180px,calc(100svh-514px),300px)] w-full overflow-visible md:h-[330px]"
              >
                {ladder.names.map((_, i) => (
                  <line key={`v${i}`} x1={x(i)} y1={0} x2={x(i)} y2={BOTTOM_Y} stroke="var(--color-well-line)" strokeWidth={3} strokeLinecap="round" />
                ))}
                {ladder.rows.map((row, r) =>
                  row.map((c) => (
                    <line
                      key={`h${r}-${c}`}
                      x1={x(c)}
                      y1={(r + 1) * ROW_GAP}
                      x2={x(c + 1)}
                      y2={(r + 1) * ROW_GAP}
                      stroke="var(--color-well-line)"
                      strokeWidth={3}
                      strokeLinecap="round"
                    />
                  )),
                )}
                {routes.map((r) => (
                  <AnimatedRoute key={r.i} id={r.i} points={r.points} color={colorAt(r.i)} duration={r.duration} active={active === r.i} onDone={routeDone} />
                ))}
              </svg>

              <div className="grid text-center" style={{ gridTemplateColumns: `repeat(${n},1fr)` }}>
                {ladder.prizes.map((prize, j) => {
                  const owner = ownerOf.get(j);
                  const opened = owner !== undefined;
                  return (
                    <div
                      key={j}
                      ref={(el) => {
                        outcomeRefs.current[j] = el;
                      }}
                      className={cn(
                        opened && owner === active && "ring-2 ring-(--player) ring-offset-2 ring-offset-well",
                        opened && mode === "winner" && prize === "당첨" && "ring-2 ring-(--warn-line)",
                        "mx-0.5 flex min-h-[57px] min-w-0 items-center justify-center rounded-lg px-0.5 py-2.5 md:mx-1 md:px-1 break-words whitespace-pre-wrap",
                        opened
                          ? "border-2 border-(--player) bg-field text-[13px] font-bold text-foreground shadow-[0_3px_0_var(--player)]"
                          : "border-[1.5px] border-dashed border-primary-line bg-primary-soft text-2xl text-primary-ink shadow-[0_3px_0_var(--color-primary-line)]",
                      )}
                      data-arrived={opened}
                      style={opened ? ({ "--player": colorAt(owner) } as React.CSSProperties) : undefined}
                    >
                      {opened ? prize : "✦"}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        <ActionBar
          lockKey={needsNew ? "new" : "play"}
          left={needsNew ? {label: allRevealed ? "공개 완료" : "설정 변경", hint: true} : { label: "↻ 다시 섞기", disabled: busy, onClick: () => rebuild() }}
          main={
            needsNew
              ? { label: "↻ 새 사다리 만들기", disabled: busy, onClick: () => rebuild() }
              : { label: busy ? "사다리 타는 중…" : "모두 출발시키기 ↗", disabled: busy, onClick: revealAll }
          }
        />
        <StatusLine text={status.text} error={status.error} />

        {ladder && allRevealed && mode === "winner" ? (
          <Awards
            ladder={ladder}
            results={reveals}
            summary={summaryText}
            onInspect={result => {
              boardRef.current?.querySelectorAll("button")[result.i]?.focus({ preventScroll: true });
              inspect(result);
            }}
            onReplay={() => {
              rebuild();
              requestAnimationFrame(() => boardRef.current?.querySelector("button")?.focus());
            }}
          />
        ) : ladder && !dirty && reveals.length > 0 && (
          <section className="mt-5">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
              <h3 className="font-bold">{mode === "host" ? "호스트 일정" : "참가자별 결과"}</h3>
              <span className="text-xs text-muted-foreground">이름을 눌러 경로 보기</span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4" aria-live="polite">
              {reveals.map((r) => {
                const prize = ladder.prizes[r.end];
                const won = mode === "winner" && prize === "당첨";
                return (
                  <button
                    type="button"
                    disabled={busy}
                    aria-pressed={active === r.i}
                    onClick={() => inspect(r)}
                    key={r.i}
                    className="flex min-w-0 flex-col items-center gap-1.5 rounded-2xl border border-border bg-field p-3 text-center text-sm enabled:hover:bg-well aria-pressed:border-primary aria-pressed:bg-primary-soft"
                  >
                    <span aria-hidden className="relative grid size-9 shrink-0 place-items-center rounded-full text-xl"
                      style={{ backgroundColor: `color-mix(in srgb, ${colorAt(r.i)} 16%, transparent)` }}>
                      {mascotAt(r.i)}
                      {active === r.i && <span className="absolute right-0 bottom-0 size-2.5 rounded-full bg-primary ring-2 ring-field" />}
                    </span>
                    <span className="min-w-0 flex-1 font-bold [overflow-wrap:anywhere]">{ladder.names[r.i]}</span>
                    <strong className={cn(
                      "max-w-full [overflow-wrap:anywhere]",
                      mode === "winner" && "rounded-full px-3 py-1 text-[13px]",
                      mode === "winner" && !won && "bg-muted text-muted-foreground",
                      won && "bg-warn-soft text-warn-ink ring-1 ring-warn-line",
                    )}>
                      {won && "🏆 "}{prize}
                    </strong>
                  </button>
                );
              })}
            </div>
          </section>
        )}

      </Stage>
    </GameLayout>
  );
}

function Awards({ ladder, results, summary, onInspect, onReplay }: {
  ladder: Ladder;
  results: Reveal[];
  summary: string;
  onInspect: (result: Reveal) => void;
  onReplay: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const summaryRef = useRef<HTMLDivElement>(null);
  const winner = results.find(r => ladder.prizes[r.end] === "당첨")!;
  const others = results.filter(r => r !== winner);

  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);

  function close() {
    dialog.current?.close();
    summaryRef.current?.querySelector("button")?.focus({ preventScroll: true });
  }

  function review(result: Reveal) {
    if (dialog.current?.open) close();
    onInspect(result);
  }

  const ceremony = (
    <>
      <button type="button" className={styles.stage} onClick={() => review(winner)}
        aria-label={`당첨자 ${ladder.names[winner.i]} 경로 보기`}>
        <span className={styles.mascot} aria-hidden>
          <Crown className={styles.crown} size={24} fill="#ffce42" strokeWidth={1.6} />
          {mascotAt(winner.i)}
        </span>
        <span className={styles.caption}>
          <span className={styles.label}><Trophy size={14}/> 오늘의 당첨자</span>
          <strong className={styles.name}>
            {ladder.names[winner.i]}
          </strong>
        </span>
      </button>
      <div className={styles.roster}>
        <h3 className="mb-1.5 flex justify-between gap-1 text-xs text-(--arena-muted)">
          <strong>함께한 참가자 {others.length}명</strong>
          <span>눌러서 경로 보기</span>
        </h3>
        <div className={styles.players}>
          {others.map((r, index) => (
            <button type="button" key={r.i} onClick={() => review(r)}
              aria-label={`${ladder.names[r.i]} 꽝, 경로 보기`}
              className={styles.player} style={{ animationDelay: `${120 + index * 25}ms` }}>
              <span className={styles.avatar}>{mascotAt(r.i)}</span>
              <span className="min-w-0 [overflow-wrap:anywhere]">{ladder.names[r.i]}</span>
            </button>
          ))}
        </div>
      </div>
    </>
  );

  return (
    <section className="mt-4">
      <div ref={summaryRef} className={cn(styles.frame, styles.summary)}>
        {ceremony}
      </div>
      <dialog ref={dialog} className={cn(styles.frame, styles.modal)}
        {...({ closedby: "any" } as Record<string, string>)}
        aria-label={`시상식 · 오늘의 당첨자 ${ladder.names[winner.i]}`}
        onClick={event => {
          const modal = dialog.current;
          if (!modal || "closedBy" in HTMLDialogElement.prototype || event.target !== modal) return;
          const rect = modal.getBoundingClientRect();
          const inside =
            rect.top <= event.clientY &&
            event.clientY <= rect.top + rect.height &&
            rect.left <= event.clientX &&
            event.clientX <= rect.left + rect.width;
          if (!inside) close();
        }}
        onCancel={event => { event.preventDefault(); close(); }}>
        <button type="button" className={styles.close} aria-label="시상식 닫기" onClick={close}><X size={20}/></button>
        <div aria-hidden className={styles.confetti}>
          {Array.from({ length: 12 }, (_, i) => (
            <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${60 + i * 12}ms` }} />
          ))}
        </div>
        {ceremony}
        <div className={styles.actions}>
          <CopyResult text={summary} tone="arena" />
          <Button onClick={() => { close(); onReplay(); }}>다시 하기</Button>
        </div>
      </dialog>
    </section>
  );
}

/** Draws one player's route, animating a marker along it when motion is allowed. */
function AnimatedRoute({
  id,
  points,
  color,
  duration,
  active,
  onDone,
}: {
  id: number;
  points: Point[];
  color: string;
  duration: number;
  active: boolean;
  onDone: (id: number) => void;
}) {
  const pathRef = useRef<SVGPolylineElement>(null);
  const markerRef = useRef<SVGGElement>(null);
  const finish = useEffectEvent(() => onDone(id));

  useEffect(() => {
    const path = pathRef.current;
    const marker = markerRef.current;
    if (!path || !duration) {
      finish();
      return;
    }
    const viewport = path.closest<HTMLElement>(".dot-grid");
    // Measure in screen pixels, then draw a solid line ending exactly at the mascot.
    const matrix = path.getScreenCTM();
    const segments: Array<{
      prefix: string;
      left: number;
      y: number;
      dx: number;
      dy: number;
      start: number;
      length: number;
    }> = [];
    let total = 0;
    let prefix = `${x(points[0][0])},${points[0][1]}`;
    for (let i = 1; i < points.length; i++) {
      const [c, y] = points[i - 1];
      const [next, bottom] = points[i];
      const dx = x(next) - x(c);
      const dy = bottom - y;
      const length = Math.hypot(dx * (matrix?.a || 1), dy * (matrix?.d || 1));
      if (!length) continue;
      segments.push({ prefix, left: x(c), y, dx, dy, start: total, length });
      total += length;
      prefix += ` ${x(next)},${bottom}`;
    }
    let index = 0;
    const start = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const progress = Math.max(0, Math.min(1, (now - start) / duration));
      const distance = total * progress;
      while (index + 1 < segments.length && segments[index + 1].start <= distance) index++;
      const segment = segments[index];
      const t = (distance - segment.start) / segment.length;
      const p = { x: segment.left + segment.dx * t, y: segment.y + segment.dy * t };
      path.setAttribute("points", `${segment.prefix} ${p.x},${p.y}`);
      const svg = path.ownerSVGElement;
      const scale = svg?.getScreenCTM();
      if (scale) marker?.setAttribute("transform", `translate(${p.x} ${p.y}) scale(${1 / scale.a} ${1 / scale.d})`);
      if(viewport && scale && viewport.scrollWidth>viewport.clientWidth){
        const bounds=viewport.getBoundingClientRect();
        const center = scale.e + p.x * scale.a - bounds.left;
        const margin = 48;
        if (center < margin || center > bounds.width - margin) {
          viewport.scrollLeft += (center - bounds.width / 2) * (progress === 0 ? 1 : 0.18);
        }
      }
      if (progress < 1) raf = requestAnimationFrame(frame);
      else {
        marker?.setAttribute("visibility", "hidden");
        finish();
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [duration, points]);

  return (
    <>
      <polyline
        ref={pathRef}
        points={duration ? undefined : points.map(([c, y]) => `${x(c)},${y}`).join(" ")}
        fill="none"
        stroke={color}
        strokeWidth={active ? 6 : 4}
        vectorEffect="non-scaling-stroke"
        opacity={active ? 1 : 0.27}
        style={{ filter: active ? `drop-shadow(0 0 3px ${color})` : undefined }}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {duration > 0 && <g ref={markerRef} transform="translate(-100 -100)" aria-hidden>
        <circle r={15} fill="var(--stage)" stroke={color} strokeWidth={3} />
        <text textAnchor="middle" y={7} fontSize={20}>{mascotAt(id)}</text>
      </g>}
    </>
  );
}
