"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { GameLayout, Hint, HudGrid, Panel, PhaseBadge, Stage, StageHeader, StatusLine } from "@/components/game-layout";
import { PlayerPicker, useActivePlayer } from "@/components/player-picker";
import { RankingBoard } from "@/components/ranking-board";
import { cn } from "@/lib/utils";
import { celebrate, shake } from "@/lib/celebrate";
import { prefersReducedMotion, randomInt } from "@/lib/random";
import { getActivePlayer, recordScore } from "@/lib/scores";

const DURATION_MS = 25000;
type Kind = "star" | "gold" | "bomb";
const KIND = {
  star: { icon: "⭐", sub: "+100", life: 1550, base: 100, cls: "bg-[#fff8cf] size-[60px] text-[26px]" },
  gold: { icon: "🌟", sub: "+250", life: 1100, base: 250, cls: "bg-[#ffe066] size-[54px] text-2xl" },
  bomb: { icon: "💣", sub: "-150", life: 1350, base: -150, cls: "bg-[#ffd7d2] size-[60px] text-[26px]" },
} as const;

interface Target {
  id: number;
  kind: Kind;
  x: number;
  y: number;
}
interface Float {
  id: number;
  x: number;
  y: number;
  text: string;
  tone: "good" | "gold" | "bad";
}

/** Event-time clock (kept out of render so the compiler lint can see it is not called while rendering). */
const now = () => performance.now();
const multiplier = (combo: number) => Math.min(3, 1 + Math.floor(combo / 5) * 0.5);

export default function TargetGame() {
  const activePlayer = useActivePlayer();
  const [running, setRunning] = useState(false);
  const [phase, setPhase] = useState("READY");
  const [hud, setHud] = useState({ score: 0, combo: 0 });
  const [timeLeft, setTimeLeft] = useState(DURATION_MS);
  const [targets, setTargets] = useState<Target[]>([]);
  const [floats, setFloats] = useState<Float[]>([]);
  const [result, setResult] = useState<string | null>(null);
  const [status, setStatus] = useState({ text: "플레이어를 선택하고 도전을 시작해 주세요.", error: false });

  const arenaRef = useRef<HTMLDivElement>(null);
  const scoreRef = useRef<HTMLElement>(null);
  const g = useRef({
    running: false,
    player: "",
    score: 0,
    combo: 0,
    maxCombo: 0,
    hits: 0,
    bombs: 0,
    endAt: 0,
    raf: 0,
    spawnTimer: 0 as ReturnType<typeof setTimeout> | 0,
    expire: new Map<number, ReturnType<typeof setTimeout>>(),
    nextId: 1,
  });

  const syncHud = () => setHud({ score: g.current.score, combo: g.current.combo });

  function clearTimers() {
    const s = g.current;
    cancelAnimationFrame(s.raf);
    clearTimeout(s.spawnTimer);
    s.expire.forEach((t) => clearTimeout(t));
    s.expire.clear();
  }

  // Stop silently when leaving the page mid-game.
  useEffect(
    () => () => {
      g.current.running = false;
      clearTimers();
    },
    [],
  );

  function addFloat(x: number, y: number, text: string, tone: Float["tone"]) {
    const id = g.current.nextId++;
    setFloats((f) => [...f, { id, x, y, text, tone }]);
  }

  function removeTarget(id: number) {
    g.current.expire.delete(id);
    setTargets((ts) => ts.filter((t) => t.id !== id));
  }

  function spawnOne() {
    const s = g.current;
    const arena = arenaRef.current;
    if (!s.running || !arena) return;
    const w = arena.clientWidth || 320;
    const h = arena.clientHeight || 300;
    const pad = 38;
    const x = pad + randomInt(Math.max(10, Math.floor(w - pad * 2)));
    const y = pad + randomInt(Math.max(10, Math.floor(h - pad * 2)));
    const roll = randomInt(100);
    const kind: Kind = roll < 16 ? "bomb" : roll < 34 ? "gold" : "star";
    const id = s.nextId++;
    s.expire.set(
      id,
      setTimeout(() => {
        removeTarget(id);
        if (kind !== "bomb" && s.running) {
          s.combo = 0;
          syncHud();
        }
      }, KIND[kind].life),
    );
    setTargets((ts) => [...ts, { id, kind, x, y }]);
  }

  function scheduleNext() {
    const s = g.current;
    if (!s.running) return;
    const remain = Math.max(0, s.endAt - now());
    const progress = 1 - remain / DURATION_MS;
    const maxActive = progress > 0.55 ? 3 : 2;
    if (s.expire.size < maxActive) spawnOne();
    const delay = Math.max(260, Math.round(620 - progress * 280) + randomInt(160));
    s.spawnTimer = setTimeout(scheduleNext, delay);
  }

  function hit(t: Target) {
    const s = g.current;
    if (!s.running || !s.expire.has(t.id)) return; // already hit or expired
    clearTimeout(s.expire.get(t.id));
    removeTarget(t.id);
    if (t.kind === "bomb") {
      s.combo = 0;
      s.bombs += 1;
      s.score = Math.max(0, s.score - 150);
      addFloat(t.x, t.y, "💥 -150", "bad");
      shake(arenaRef.current);
    } else {
      s.combo += 1;
      s.hits += 1;
      s.maxCombo = Math.max(s.maxCombo, s.combo);
      const pts = Math.round(KIND[t.kind].base * multiplier(s.combo));
      s.score += pts;
      addFloat(t.x, t.y, (t.kind === "gold" ? "🌟 +" : "+") + pts, t.kind === "gold" ? "gold" : "good");
    }
    syncHud();
  }

  function finish() {
    const s = g.current;
    s.running = false;
    clearTimers();
    setTargets([]);
    setRunning(false);
    setTimeLeft(0);
    setPhase("FINISH");
    const saved = recordScore("target", s.player, s.score, { combo: s.maxCombo });
    setResult(
      `${s.player} 님 결과: ${s.score.toLocaleString()}점 · 명중 ${s.hits}회 · 최대 ${s.maxCombo}콤보 · 폭탄 ${s.bombs}회 (누적 ${saved.entry.total.toLocaleString()}점)`,
    );
    setStatus({
      text: (saved.isNewBest ? "🎉 개인 최고 기록 갱신! " : "🏁 챌린지 완료! ") + `${s.player} 님 +${s.score.toLocaleString()}점 적립`,
      error: false,
    });
    if (saved.isNewBest && s.score > 0) celebrate(scoreRef.current);
  }

  function start() {
    clearTimers();
    const player = getActivePlayer();
    // Mutate in place: pending timers close over this same object.
    Object.assign(g.current, {
      running: true,
      player,
      score: 0,
      combo: 0,
      maxCombo: 0,
      hits: 0,
      bombs: 0,
      endAt: now() + DURATION_MS,
    });
    setTargets([]);
    setFloats([]);
    setResult(null);
    setRunning(true);
    setPhase("GO!");
    syncHud();
    setStatus({ text: `${player} 님 도전 중! 25초 동안 최대한 많이 터치하세요.`, error: false });
    // On mobile the start button can sit above the fold: bring the arena into view.
    const arena = arenaRef.current;
    if (arena) {
      const r = arena.getBoundingClientRect();
      if (r.top < 0 || r.bottom > window.innerHeight) {
        arena.scrollIntoView({ block: "center", behavior: prefersReducedMotion() ? "auto" : "smooth" });
      }
    }
    spawnOne();
    scheduleNext();
    const tick = () => {
      const s = g.current;
      if (!s.running) return;
      const remain = Math.max(0, s.endAt - now());
      setTimeLeft(remain);
      if (remain <= 0) finish();
      else s.raf = requestAnimationFrame(tick);
    };
    g.current.raf = requestAnimationFrame(tick);
  }

  return (
    <GameLayout
      panel={
        <Panel step="01 / 플레이어 선택" title="누가 도전하나요?" summary={`도전자: ${activePlayer}`}>
          <PlayerPicker game="target" disabled={running} />
          <Hint>
            참가자 목록에서 바로 선택할 수 있어요.
            <br />⭐ 별(+100), 🌟 황금별(+250), 💣 폭탄(-150)!
          </Hint>
        </Panel>
      }
    >
      <Stage>
        <StageHeader step="02 / 25초 반응속도" title="표적 터치 콤보" aside={<PhaseBadge>{phase}</PhaseBadge>} />
        <HudGrid
          items={[
            { label: "이번 점수", value: <span ref={scoreRef}>{hud.score.toLocaleString()}</span> },
            { label: "콤보 (배율)", value: `${hud.combo} (${multiplier(hud.combo).toFixed(1)}x)` },
            { label: "남은 시간", value: (timeLeft / 1000).toFixed(1) + "s" },
          ]}
        />

        <div
          ref={arenaRef}
          aria-label="표적 터치 경기장"
          className="dot-grid relative h-[310px] touch-manipulation overflow-hidden rounded-[18px] border-2 border-ink bg-cream select-none sm:h-[360px]"
        >
          {targets.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-label={t.kind === "bomb" ? "폭탄 피하기" : "별 터치하기"}
              onPointerDown={(e) => {
                e.preventDefault();
                hit(t);
              }}
              onClick={() => hit(t)}
              className={cn(
                "absolute z-[2] flex -translate-x-1/2 -translate-y-1/2 touch-manipulation flex-col items-center justify-center rounded-full border-2 border-ink p-0 leading-none shadow-[0_4px_0_var(--color-ink)]",
                KIND[t.kind].cls,
              )}
              style={{ left: t.x, top: t.y }}
            >
              {KIND[t.kind].icon}
              <small className="mt-px text-[9px] font-black text-ink">{KIND[t.kind].sub}</small>
            </button>
          ))}
          {floats.map((f) => (
            <FloatText key={f.id} float={f} onDone={(id) => setFloats((fs) => fs.filter((x) => x.id !== id))} />
          ))}
          {!running && (
            <div className="absolute inset-0 z-[3] flex flex-col items-center justify-center gap-2.5 bg-[rgba(255,254,250,.86)] p-5 text-center">
              <p className="text-sm leading-relaxed text-[#5c516b]">
                {result ?? (
                  <>
                    <strong>{activePlayer}</strong> 님 차례예요. 준비되면 시작을 눌러 주세요.
                    <br />
                    PC 클릭과 휴대폰 터치 모두 지원합니다.
                  </>
                )}
              </p>
              <Button variant="coral" className="h-12 px-6 text-base" onClick={start}>
                {result ? "↻ 한 번 더 도전!" : "🎯 25초 챌린지 시작!"}
              </Button>
            </div>
          )}
        </div>

        <StatusLine text={status.text} error={status.error} />
        <RankingBoard
          game="target"
          title="🏆 브라우저 랭킹"
          tabs={[
            { scope: "target", mode: "total", label: "표적 누적" },
            { scope: "target", mode: "best", label: "표적 최고" },
            { scope: "all", mode: "total", label: "종합 누적" },
          ]}
          assignLabel="이 랭킹으로 호스트 배정"
          assignHint="현재 랭킹 기준으로 호스트를 배정할 수 있어요."
          onReset={(msg) => setStatus({ text: msg, error: false })}
        />
      </Stage>
    </GameLayout>
  );
}

const TONE = { good: "text-[#2f7d4c]", gold: "text-[#b46b00]", bad: "text-danger" } as const;

function FloatText({ float, onDone }: { float: Float; onDone: (id: number) => void }) {
  const ref = useRef<HTMLSpanElement>(null);
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  });
  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) {
      const t = setTimeout(() => doneRef.current(float.id), 450);
      return () => clearTimeout(t);
    }
    const a = el.animate(
      [
        { transform: "translate(-50%,-50%) scale(.9)", opacity: 1 },
        { transform: "translate(-50%,-115%) scale(1.1)", opacity: 0 },
      ],
      { duration: 550, easing: "ease-out", fill: "forwards" },
    );
    a.finished.then(
      () => doneRef.current(float.id),
      () => {},
    );
    return () => a.cancel();
  }, [float.id]);
  return (
    <span
      ref={ref}
      className={cn(
        "pointer-events-none absolute z-[4] -translate-x-1/2 -translate-y-1/2 text-[15px] font-black [text-shadow:0_2px_0_#fff]",
        TONE[float.tone],
      )}
      style={{ left: float.x, top: float.y }}
    >
      {float.text}
    </span>
  );
}
