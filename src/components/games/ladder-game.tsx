"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { GameLayout, FieldLabel, Hint, Panel, Stage, StageHeader, StatusLine } from "@/components/game-layout";
import { RosterBox } from "@/components/roster-box";
import { HostAssignBar } from "@/components/host-assign";
import { cn } from "@/lib/utils";
import { colorAt, mascotAt } from "@/lib/constants";
import { celebrate } from "@/lib/celebrate";
import { prefersReducedMotion, randomInt, shuffled } from "@/lib/random";
import { rosterStore, useRoster } from "@/lib/roster";
import { type HostDay, assignHostsDirect, currentHostAway, currentHostDays, useHostState } from "@/lib/host";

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
  mode: PrizeMode;
  /** Host dates + away list the ladder was built from (host mode only). */
  hostSig?: string;
}

const hostSignature = (days: HostDay[], away: readonly string[]) =>
  days.map((d) => d.key).join(",") + "|" + [...away].sort().join(",");
interface Reveal {
  i: number;
  end: number;
}
type Built = { ok: true; ladder: Ladder } | { ok: false; msg: string };

function buildLadder(roster: string[], mode: PrizeMode, customText: string): Built {
  const days = currentHostDays();
  const away = currentHostAway();
  // Host-date ladders leave out whoever is away this month.
  const names = mode === "host" ? roster.filter((n) => !away.includes(n)) : roster;
  if (mode === "host" && names.length < 2) {
    return { ok: false, msg: `이번 달 빠지는 사람을 빼면 ${names.length}명이에요. 2명 이상이어야 사다리를 만들 수 있어요.` };
  }
  const prizes = mode === "custom" ? parseLines(customText) : generatedPrizes(mode, names.length, days);
  if (names.length < 2 || names.length > 10 || names.length !== prizes.length) {
    return { ok: false, msg: `결과는 참가자(${names.length}명)와 같은 개수로 입력해 주세요.` };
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
      mode,
      hostSig: mode === "host" ? hostSignature(days, away) : undefined,
    },
  };
}

/* ---------------- component ---------------- */

const DEFAULT_CUSTOM = "꽝\n꽝\n꽝\n꽝\n당첨";
const READY_MSG = "이름을 눌러 사다리를 타 보세요.";
const STALE_HOST_MSG = "당번표의 호스트 날짜나 빠지는 사람이 바뀌었어요. 새 사다리 만들기를 눌러 주세요!";

export default function LadderGame() {
  const rosterCount = useRoster().length;
  const [mode, setMode] = useState<PrizeMode>("winner");
  const [customText, setCustomText] = useState(DEFAULT_CUSTOM);
  const [initial] = useState(() => buildLadder(rosterStore.get(), "winner", DEFAULT_CUSTOM));
  const [ladder, setLadder] = useState<Ladder | null>(initial.ok ? initial.ladder : null);
  const [reveals, setReveals] = useState<Reveal[]>([]);
  const [routes, setRoutes] = useState<{ i: number; points: string; animate: boolean }[]>([]);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState({ text: initial.ok ? READY_MSG : initial.msg, error: !initial.ok });
  const host = useHostState();
  const staleHost = ladder?.mode === "host" && ladder.hostSig !== hostSignature(host.days, host.away);
  const blocked = dirty || staleHost;

  // Refs mirror state that the async "reveal all" loop must read without stale closures.
  const busyRef = useRef(false);
  const revealedRef = useRef(new Set<number>());
  const resolvers = useRef(new Map<number, () => void>());
  const outcomeRefs = useRef<(HTMLDivElement | null)[]>([]);

  const say = (text: string, error = false) => setStatus({ text, error });
  const lock = (v: boolean) => {
    busyRef.current = v;
    setBusy(v);
  };

  function rebuild(names = rosterStore.get(), m = mode, text = customText) {
    if (busyRef.current) return;
    const built = buildLadder(names, m, text);
    if (!built.ok) {
      say(built.msg, true);
      return;
    }
    setLadder(built.ladder);
    setReveals([]);
    setRoutes([]);
    revealedRef.current = new Set();
    setDirty(false);
    say(READY_MSG);
  }

  async function reveal(i: number, group = false) {
    if (!ladder || (busyRef.current && !group) || blocked || revealedRef.current.has(i)) return;
    if (!group) lock(true);
    revealedRef.current.add(i);
    const route = trace(i, ladder.rows);
    const animate = !prefersReducedMotion();
    say(`${ladder.names[i]} 님의 사다리를 따라가는 중…`);
    await new Promise<void>((resolve) => {
      resolvers.current.set(i, resolve);
      setRoutes((r) => [...r, { i, points: route.points.map(([c, y]) => `${x(c)},${y}`).join(" "), animate }]);
    });
    setReveals((r) => [...r, { i, end: route.end }]);
    const prize = ladder.prizes[route.end];
    say(`🎉 ${ladder.names[i]} → ${prize}`);
    const outcome = outcomeRefs.current[route.end];
    if (outcome && animate) {
      outcome.animate([{ transform: "rotateY(90deg) scale(.8)" }, { transform: "rotateY(0) scale(1)" }], {
        duration: 450,
        easing: "ease-out",
      });
      celebrate(outcome);
    }
    if (!group) lock(false);
  }

  async function revealAll() {
    if (!ladder || busyRef.current || blocked) return;
    lock(true);
    for (let i = 0; i < ladder.names.length; i++) await reveal(i, true);
    lock(false);
    say("모든 결과가 공개되었어요. 새 사다리로 다시 도전해 보세요!");
  }

  const routeDone = (i: number) => {
    const resolve = resolvers.current.get(i);
    resolvers.current.delete(i);
    resolve?.();
  };

  const assign = () => {
    if (dirty) return { ok: false, msg: "사다리 입력이 바뀌었어요. 먼저 새 사다리 만들기를 눌러 주세요!" };
    if (staleHost) return { ok: false, msg: STALE_HOST_MSG };
    if (!ladder || reveals.length === 0) return { ok: false, msg: "사다리 결과를 먼저 1개 이상 공개해 주세요!" };
    const days = currentHostDays();
    const direct: Record<string, string> = {};
    reveals.forEach(({ i, end }) => {
      const prize = ladder.prizes[end] ?? "";
      days.forEach((d) => {
        if (prize.includes(d.label)) direct[d.key] = ladder.names[i];
      });
    });
    if (!Object.keys(direct).length) return { ok: false, msg: "공개된 결과에 호스트 날짜가 없어요. 다른 사람도 공개해 보세요!" };
    return assignHostsDirect(direct);
  };

  const n = ladder?.names.length ?? 0;
  const ownerOf = new Map(reveals.map((r) => [r.end, r.i]));
  const revealedSet = new Set(reveals.map((r) => r.i));

  return (
    <GameLayout
      panel={
        <Panel
          step="01 / 준비하기"
          title="오늘의 플레이어"
          summary={`참가자 ${mode === "host" ? ladder?.names.length ?? rosterCount : rosterCount}명 · ${PRIZE_MODES.find((p) => p.mode === mode)?.label.slice(2)}`}
          action={
            <Button variant="cta" className="h-12 w-full text-base" disabled={busy} onClick={() => rebuild()}>
              새 사다리 만들기 ↗
            </Button>
          }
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
                className="h-[93px] w-full resize-y rounded-[11px] border-[1.5px] border-border bg-field p-3 leading-relaxed text-foreground md:h-[123px]"
              />
            </>
          )}

          <Hint>참가자를 추가/빼면 사다리가 자동으로 다시 만들어져요.</Hint>
        </Panel>
      }
    >
      <Stage>
        <StageHeader
          step="02 / 운을 확인하기"
          title="내 말을 눌러 출발!"
          aside={
            <Button variant="soft" disabled={busy || blocked || !ladder} onClick={revealAll}>
              모두 출발시키기 ↗
            </Button>
          }
        />

        {ladder && (
          <div className="dot-grid mt-[22px] overflow-x-auto rounded-2xl border border-border bg-well">
            <div
              className="min-w-[calc(var(--n)*58px)] px-1 py-[18px] md:min-w-[max(460px,calc(var(--n)*85px))] md:px-2"
              style={{ "--n": n } as React.CSSProperties}
            >
              <div className="grid text-center" style={{ gridTemplateColumns: `repeat(${n},1fr)` }}>
                {ladder.names.map((name, i) => (
                  <button
                    key={name + i}
                    type="button"
                    disabled={busy || blocked}
                    onClick={() => reveal(i)}
                    className="group mx-0.5 min-w-0 px-0.5 pb-2 text-[13px] md:mx-1 md:px-1 font-bold break-words text-foreground disabled:cursor-not-allowed disabled:opacity-45"
                    style={{ "--player": colorAt(i) } as React.CSSProperties}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "mx-auto mb-2 flex size-10 items-center justify-center rounded-xl border-2 border-(--player) bg-field text-2xl md:size-12 md:rounded-2xl md:text-[28px] shadow-[0_4px_0_var(--player)] transition-transform group-hover:scale-110 group-hover:rotate-0",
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
                className="block h-[300px] w-full overflow-visible md:h-[330px]"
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
                  <AnimatedRoute key={r.i} id={r.i} points={r.points} color={colorAt(r.i)} animate={r.animate} onDone={routeDone} />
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
                        "mx-0.5 flex min-h-[57px] min-w-0 items-center justify-center rounded-xl px-0.5 py-2.5 md:mx-1 md:px-1 break-words whitespace-pre-wrap",
                        opened
                          ? "border-2 border-(--player) bg-field text-[13px] font-bold text-foreground shadow-[0_3px_0_var(--player)]"
                          : "border-[1.5px] border-dashed border-primary-line bg-primary-soft text-2xl text-primary-ink shadow-[0_3px_0_var(--color-primary-line)]",
                      )}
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

        <StatusLine text={staleHost ? STALE_HOST_MSG : status.text} error={staleHost || status.error} />

        {ladder && reveals.length > 0 && (
          <div className="mt-[18px] grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-2.5" aria-live="polite">
            {reveals.map((r) => (
              <div
                key={r.i}
                className="rounded-xl border-l-4 bg-well p-3.5 text-xs break-words"
                style={{ borderColor: colorAt(r.i) }}
              >
                {ladder.names[r.i]} →<strong className="mt-1.5 block text-[15px]">{ladder.prizes[r.end]}</strong>
              </div>
            ))}
          </div>
        )}

        {ladder?.mode === "host" ? (
          <HostAssignBar
            hint={`공개된 날짜를 당번표에 반영해요.${host.away.length ? ` 이번 달 빠지는 ${host.away.length}명은 제외했어요.` : ""}`}
            label="사다리 결과를 당번표에 반영"
            onAssign={assign}
          />
        ) : (
          <Hint className="mt-3.5">호스트 당번을 정하려면 결과 구성에서 &ldquo;📅 이달 호스트 날짜&rdquo;를 고르세요.</Hint>
        )}
      </Stage>
    </GameLayout>
  );
}

/** Draws one player's route, animating a marker along it when motion is allowed. */
function AnimatedRoute({
  id,
  points,
  color,
  animate,
  onDone,
}: {
  id: number;
  points: string;
  color: string;
  animate: boolean;
  onDone: (id: number) => void;
}) {
  const pathRef = useRef<SVGPolylineElement>(null);
  const markerRef = useRef<SVGCircleElement>(null);
  const finish = useEffectEvent(() => onDone(id));

  useEffect(() => {
    const path = pathRef.current;
    const marker = markerRef.current;
    if (!path || !animate) {
      finish();
      return;
    }
    const len = path.getTotalLength();
    path.style.strokeDasharray = String(len);
    path.style.strokeDashoffset = String(len);
    const start = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const progress = Math.min(1, (now - start) / 1500);
      const p = path.getPointAtLength(len * progress);
      path.style.strokeDashoffset = String(len * (1 - progress));
      marker?.setAttribute("cx", String(p.x));
      marker?.setAttribute("cy", String(p.y));
      if (progress < 1) raf = requestAnimationFrame(frame);
      else {
        marker?.setAttribute("visibility", "hidden");
        finish();
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [animate]);

  return (
    <>
      <polyline
        ref={pathRef}
        points={points}
        fill="none"
        stroke={color}
        strokeWidth={5}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {animate && <circle ref={markerRef} r={7} fill={color} stroke="var(--stage)" strokeWidth={3} cx={-100} cy={-100} />}
    </>
  );
}
