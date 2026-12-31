"use client";
import {useReport, useMatch, cue} from "@/lib/play";

import { useEffect, useRef, useState } from "react";
import { Crown } from "lucide-react";
import {
  ActionBar,
  GameLayout,
  Hint,
  HudGrid,
  Panel,
  PhaseBadge,
  Stage,
  StageHeader,
  StageOverlay,
  StatusLine,
  showBoard,
} from "@/components/game-layout";
import { PlayerPicker, getActiveChallenger, selectNextPlayer, useScoreChallenge } from "@/components/player-picker";
import { askConfirm } from "@/components/confirm-dialog";
import { RankingBoard } from "@/components/ranking-board";
import { cn } from "@/lib/utils";
import { burstAt, celebrate, flashScreen, shake, shockwave } from "@/lib/celebrate";
import { recordOfficialPersonalScore } from "@/lib/personal-ranking";
import { prefersReducedMotion, randomInt } from "@/lib/random";
import { recordScore } from "@/lib/scores";

import styles from "./target.module.css";

const DURATION_MS = 25000;
type Kind = keyof typeof KIND;
const KIND = {
  star: { sub: "+100", life: 1150, base: 100, size: 60 },
  gold: { sub: "+250", life: 900, base: 250, size: 54 },
  bomb: { sub: "-150", life: 1050, base: -150, size: 60 },
  heavy: { sub: "-400", life: 1200, base: -400, size: 60 },
  clock: { sub: "-2초", life: 950, base: 0, size: 56 },
} as const;

const points = ["30,4", "38,20", "56,23", "43,36", "46,53", "30,45", "14,53", "17,36", "4,23", "22,20"];
const facets = [
  "#fff9cf",
  "#ffcf39",
  "#ffed76",
  "#f99814",
  "#ffd32b",
  "#fbbb16",
  "#ffe763",
  "#fff7aa",
  "#ffd84b",
  "#ffef92",
];
const ice = [
  "#f2ffff",
  "#72dfff",
  "#b0f7ff",
  "#3689e6",
  "#63c8ff",
  "#469eed",
  "#a5f5ff",
  "#ecffff",
  "#79d5ff",
  "#c0faff",
];

function Token({ kind }: { kind: Kind }) {
  const gold = kind === "gold";
  const star = kind === "star" || gold;
  const shades = gold ? facets : ice;
  const edge = gold ? "#a64c08" : "#204b98";
  return (
    <span className={styles.token} data-kind={kind}>
      <span aria-hidden="true" className={styles.model}>
        {star ? (
          <svg viewBox="0 0 60 64" className={styles.gem}>
            <polygon
              points={points.join(" ")}
              transform="translate(0 4)"
              stroke={edge}
              strokeWidth="6"
              strokeLinejoin="round"
              fill={edge}
            />
            <polygon
              points={points.join(" ")}
              stroke={gold ? "#e78a09" : "#388ed4"}
              strokeWidth="5"
              strokeLinejoin="round"
              fill={edge}
            />
            {points.map((p, i) => (
              <polygon
                key={p}
                points={p + " " + points[(i + 1) % 10] + " 30,30"}
                fill={shades[i]}
                stroke={shades[i]}
                strokeWidth=".6"
              />
            ))}
            <path d="M25 20L30 8L31 26L10 24Z" fill="white" opacity=".65" />
            <path d="M44 5l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill="white" />
          </svg>
        ) : (
          <>
            <span className={styles.fuse} />
            {kind === "heavy" ? (
              <span className={styles.bundle}>
                <i />
                <i />
                <i />
              </span>
            ) : (
              <span className={cn(styles.orb, kind === "clock" && styles.clock)}>
                {kind === "clock" && <span className={styles.dial} />}
              </span>
            )}
          </>
        )}
      </span>
      <small>{KIND[kind].sub}</small>
    </span>
  );
}

interface Target {
  id: number;
  kind: Kind;
  armor?:number;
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
 const report=useReport("target");
 const match=useMatch();
  const { challenger, isOfficial } = useScoreChallenge("target");
 const activePlayer=match?.player??challenger;
  const [running, setRunning] = useState(false);
  const [phase, setPhase] = useState("READY");
  const [hud, setHud] = useState({ score: 0, combo: 0 });
  const [timeLeft, setTimeLeft] = useState(DURATION_MS);
  const [targets, setTargets] = useState<Target[]>([]);
  const [floats, setFloats] = useState<Float[]>([]);
  const [result, setResult] = useState<string | null>(null);
  const [status, setStatus] = useState({ text: "", error: false });

  const arenaRef = useRef<HTMLDivElement>(null);
  const scoreRef = useRef<HTMLElement>(null);
  const g = useRef({
    running: false,
    player: "",
    official: false,
    score: 0,
    combo: 0,
    maxCombo: 0,
    hits: 0,
    boss:false,fever:0,bombs: 0,
    endAt: 0,
    raf: 0,
    spawnTimer: 0 as ReturnType<typeof setTimeout> | 0,
    positions: new Map<number, Target>(),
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
    s.positions.clear();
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
    g.current.positions.delete(id);
    g.current.expire.delete(id);
    setTargets((ts) => ts.filter((t) => t.id !== id));
  }

  function spawnOne(progress: number, first = false) {
    const s = g.current;
    const arena = arenaRef.current;
    if (!s.running || !arena) return;
    const w = arena.clientWidth || 320;
    const h = arena.clientHeight || 300;
    // Keep touch areas separate, even when several targets spawn in one frame.
    const occupied = [...s.positions.values()];
    let x = 0,
      y = 0;
    for (let attempt = 0; attempt < 32; attempt++) {
      x = 34 + randomInt(Math.max(1, w - 68));
      y = 34 + randomInt(Math.max(1, h - 68));
      if (occupied.every((t) => Math.hypot(t.x - x, t.y - y) >= 67)) break;
      if (attempt === 31) return;
    }
    const danger = 24 + Math.floor(progress * 16);
    const roll = randomInt(100);
    const boss=progress>=.55&&!s.boss;
    if(boss)s.boss=true;
    const kind: Kind = boss?"gold":first
      ? "star"
      : roll >= danger
        ? roll < danger + 16
          ? "gold"
          : "star"
        : roll < danger * 0.5
          ? "bomb"
          : roll < danger * 0.8
            ? "heavy"
            : "clock";
    const id = s.nextId++;
    const item={id,kind,x,y,armor:boss?3:undefined};s.positions.set(id,item);
    s.expire.set(
      id,
      setTimeout(
        () => {
          removeTarget(id);
          if (KIND[kind].base > 0 && s.running) {
            s.combo = 0;
            syncHud();
          }
        },
        boss?2300:KIND[kind].life * (1 - 0.35 * progress),
      ),
    );
    setTargets((ts)=>[...ts,item]);
  }

  function scheduleNext() {
    const s = g.current;
    if (!s.running) return;
    const remain = Math.max(0, s.endAt - now());
    const progress = 1 - remain / DURATION_MS;
    if (!remain) return;
    const maxActive = progress >= 0.72 ? 6 : progress >= 0.36 ? 5 : 4;
    if (s.expire.size < maxActive) spawnOne(progress);
    const delay = Math.round(420 - progress * 235) + randomInt(70);
    s.spawnTimer = setTimeout(scheduleNext, delay);
  }

  function hit(t: Target) {
    const s = g.current;
    if (!s.running || !s.expire.has(t.id)) return; // already hit or expired
    if (now() >= s.endAt) return finish();
    const current=s.positions.get(t.id);
    if(current?.armor && current.armor>1){
      const next={...current,armor:current.armor-1};
      s.positions.set(t.id,next);
      setTargets(old=>old.map(x=>x.id===t.id?next:x));
      return;
    }
    clearTimeout(s.expire.get(t.id));
    removeTarget(t.id);
    if (KIND[t.kind].base <= 0) {
      s.combo = 0;
      s.bombs += 1;
      if (t.kind === "clock") s.endAt -= 2000;
      else s.score = Math.max(0, s.score + KIND[t.kind].base);
      addFloat(t.x, t.y, "💥 " + KIND[t.kind].sub, "bad");
      cue("bell");
      flashScreen("boom");
      const r = arenaRef.current?.getBoundingClientRect();
      if (r) burstAt(r.left + t.x, r.top + t.y, "boom");
      shake(arenaRef.current, t.kind === "heavy" ? 1.8 : 1.2);
    } else {
      s.combo += 1;
      s.hits += 1;
      s.maxCombo = Math.max(s.maxCombo, s.combo);
      const enteredFever = s.combo % 10 === 0;
      if (enteredFever) s.fever = now() + 3000;
      cue(enteredFever || t.armor ? "bell" : "tap");
      const r = arenaRef.current?.getBoundingClientRect();
      if (r) {
        if (t.armor) {
          flashScreen("gold");
          shockwave(arenaRef.current, "#ffd43b", 190);
          burstAt(r.left + t.x, r.top + t.y, "fireworks");
        } else if (enteredFever) {
          flashScreen("gold");
          shockwave(arenaRef.current, "#ff4fd8", 170);
          burstAt(r.left + t.x, r.top + t.y, "coins");
        } else {
          burstAt(r.left + t.x, r.top + t.y, "spark");
        }
      }
      const pts = Math.round((t.armor?600:KIND[t.kind].base)*multiplier(s.combo)*(s.fever>now()?2:1));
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
    report(s.player+" · "+s.score+"점 · 최대 "+s.maxCombo+"콤보",[{name:s.player,value:s.score}]);
    const officialSaved = !match && s.official ? recordOfficialPersonalScore("target", s.score, { combo: s.maxCombo }) : null;
    const localSaved = !match && !s.official ? recordScore("target", s.player, s.score, { combo: s.maxCombo }) : null;
    const isNewBest = Boolean(officialSaved?.isNewBest ?? localSaved?.isNewBest);
    const totalPoints = officialSaved?.total ?? localSaved?.entry.total;
    setResult(
      `${s.player} 님 결과: ${s.score.toLocaleString()}점 · 명중 ${s.hits}회 · 최대 ${s.maxCombo}콤보 · 폭탄 ${s.bombs}회` +
        (totalPoints !== undefined ? ` (${s.official ? "이달 누적" : "로컬 누적"} ${totalPoints.toLocaleString()}점)` : ""),
    );
    setStatus({
      text:
        (isNewBest ? "🎉 개인 최고 기록 갱신! " : "🏁 챌린지 완료! ") +
        `${s.player} 님 +${s.score.toLocaleString()}점 ${s.official ? "공식 랭킹 기록" : "로컬 적립"}`,
      error: false,
    });
    if (isNewBest && s.score > 0) celebrate(scoreRef.current, "fireworks");
  }

  /** Drops the current attempt (nothing is recorded) and returns to the start. */
  function reset() {
    g.current.running = false;
    clearTimers();
    Object.assign(g.current, { score: 0, combo: 0 });
    syncHud();
    setTargets([]);
    setFloats([]);
    setResult(null);
    setRunning(false);
    setTimeLeft(DURATION_MS);
    setPhase("READY");
    setStatus({ text: "", error: false });
  }

  function start() {
    clearTimers();
    const who = getActiveChallenger();
    const player = match?.player ?? who.name;
    // Mutate in place: pending timers close over this same object.
    Object.assign(g.current, {
      running: true,
      player,
      official: !match && who.isOfficial,
      score: 0,
      combo: 0,
      maxCombo: 0,
      hits: 0,
      boss: false,
      fever: 0,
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
    showBoard(arenaRef.current);
    spawnOne(0, true);
    scheduleNext();
    const tick = () => {
      const s = g.current;
      if (!s.running) return;
      const remain = Math.max(0, s.endAt - now());
      setPhase(s.fever>now()?"🔥 피버 ×2":remain <= 7000 ? "최고 속도" : remain <= 16000 ? "가속" : "GO!");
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
          <PlayerPicker game="target" disabled={running} onSelect={reset} onRosterChange={reset} />
          <Hint>
            참가자 목록에서 바로 선택할 수 있어요.
            <br />
            하늘색 별 +100 · 황금별 +250
            <br />
            💣 -150 · 🧨 -400 · ⏰ -2초
            <br />
            별을 놓치거나 폭탄을 누르면 콤보가 끊겨요.
          </Hint>
        </Panel>
      }
    >
      <Stage>
        <StageHeader title="표적 터치 콤보" aside={<PhaseBadge>{phase}</PhaseBadge>} />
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
          className={cn(
            styles.arena,
            "relative min-h-[280px] flex-1 scroll-mt-4 scroll-mb-3 touch-manipulation overflow-hidden select-none sm:min-h-[316px]",
            phase.includes("피버") && "fever-ring",
          )}
        >
          {targets.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-label={
                t.armor?"보스 "+t.armor+"회":{ star: "별", gold: "황금별", bomb: "폭탄", heavy: "다이너마이트", clock: "시간 폭탄" }[t.kind] +
                " " +
                KIND[t.kind].sub
              }
              onPointerDown={(e) => {
                e.preventDefault();
                hit(t);
              }}
              onClick={(e) => {if(!e.detail)hit(t)}}
              className={styles.target}
              style={{ left: t.x, top: t.y, width: KIND[t.kind].size, height: KIND[t.kind].size }}
            >
              {t.armor?<span className={styles.boss}><Crown className="size-3.5 shrink-0" aria-hidden /><span>보스 {t.armor}회</span></span>:<Token kind={t.kind} />}
            </button>
          ))}
          {floats.map((f) => (
            <FloatText key={f.id} float={f} onDone={(id) => setFloats((fs) => fs.filter((x) => x.id !== id))} />
          ))}
          {!running && (
            <StageOverlay
              className="bg-(--arena-well)/55"
              title={result ? "🏁 챌린지 완료!" : `${activePlayer} 님 차례`}
              description={
                result ?? (
                  <>
                    <span className={styles.preview}>
                      {(Object.keys(KIND) as Kind[]).map((kind) => (
                        <Token key={kind} kind={kind} />
                      ))}
                    </span>
                    별만 터치하세요. 갈수록 빨라져요!
                  </>
                )
              }
              copy={result && !match ? result : undefined}
            />
          )}
        </div>

        <ActionBar
          lockKey={running ? "run" : "idle"}
          left={{
            label: "↺ 처음부터",
            disabled: !running && !result,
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
          main={{ label: running ? "🎯 도전 중…" : result ? "↻ 다시 도전" : "🎯 25초 시작", disabled: running, onClick: start }}
          right={match || isOfficial ? undefined : {
            label: "다음 차례",
            disabled: running,
            onClick: () => {
              selectNextPlayer();
              reset();
            },
          }}
        />
        {!match && <StatusLine text={status.text || "25초 동안 별을 터치해 최고 점수에 도전해 보세요!"} error={status.error} />}
      </Stage>
      {!match && <RankingBoard
          game="target"
          title="🏆 함께 하기 순위"
          tabs={[
            { scope: "target", mode: "total", label: "표적 누적" },
            { scope: "target", mode: "best", label: "표적 최고" },
            { scope: "all", mode: "total", label: "표적 + 타이밍 누적" },
          ]}
          onReset={(msg) => setStatus({ text: msg, error: false })}
        />}
    </GameLayout>
  );
}

const TONE = { good: "text-[#7bf0a8]", gold: "text-(--arena-gold)", bad: "text-[#ff8f85]" } as const;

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
        "pointer-events-none absolute z-[4] whitespace-nowrap text-[15px] font-black [text-shadow:0_2px_4px_#000b]",
        TONE[float.tone],
        styles.burst,
      )}
      style={{ left: float.x, top: float.y }}
    >
      {float.text}
    </span>
  );
}
