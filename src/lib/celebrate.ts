import { COLORS } from "./constants";
import { prefersReducedMotion } from "./random";

export type FxKind = "confetti" | "fireworks" | "spark" | "boom" | "coins";
type Shape = "rect" | "circle" | "ribbon" | "star" | "coin";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  drag: number;
  rot: number;
  vrot: number;
  tilt: number;
  vtilt: number;
  shape: Shape;
}

interface Ring {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
  lineWidth: number;
}

interface Rocket {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetY: number;
  color: string;
}

const MAX_PARTICLES = 90;
const MAX_RINGS = 6;

let canvas: HTMLCanvasElement | null = null;
let ctx: CanvasRenderingContext2D | null = null;
let rafId = 0;
let lastTime = 0;
let viewW = 0;
let viewH = 0;
const particles: Particle[] = [];
const rings: Ring[] = [];
const rockets: Rocket[] = [];
const pendingTimers = new Set<number>();

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T,>(arr: readonly T[]) => arr[Math.floor(Math.random() * arr.length)];

function disposeCanvas() {
  if (!canvas) return;
  window.removeEventListener("resize", resizeCanvas);
  canvas.remove();
  canvas = null;
  ctx = null;
}

function scheduleTimer(fn: () => void, ms: number) {
  const id = window.setTimeout(() => {
    pendingTimers.delete(id);
    fn();
  }, ms);
  pendingTimers.add(id);
}

function resizeCanvas() {
  if (!canvas || !ctx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
  canvas.style.width = viewW + "px";
  canvas.style.height = viewH + "px";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function ensureCanvas(): CanvasRenderingContext2D | null {
  if (typeof window === "undefined" || prefersReducedMotion()) return null;
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    canvas.className = "fx-canvas";
    document.body.appendChild(canvas);
    ctx = canvas.getContext("2d");
    resizeCanvas();
    window.addEventListener("resize", resizeCanvas, { passive: true });
  }
  return ctx;
}

function pushParticle(p: Particle) {
  if (particles.length >= MAX_PARTICLES) particles.shift();
  particles.push(p);
}

function pushRing(r: Ring) {
  if (rings.length >= MAX_RINGS) rings.shift();
  rings.push(r);
}

function drawStar(c: CanvasRenderingContext2D, r: number) {
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : r * 0.42;
    const a = (i * Math.PI) / 4;
    if (i === 0) c.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else c.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  c.closePath();
  c.fill();
}

function frame(now: number) {
  if (!ctx || !canvas) {
    rafId = 0;
    return;
  }
  const dt = Math.min(0.04, lastTime ? (now - lastTime) / 1000 : 1 / 60);
  lastTime = now;

  ctx.clearRect(0, 0, viewW, viewH);

  // Rising firework rockets (lightweight single-dot core)
  for (let i = rockets.length - 1; i >= 0; i--) {
    const rk = rockets[i];
    rk.x += rk.vx * dt;
    rk.y += rk.vy * dt;
    rk.vy += 240 * dt;

    ctx.globalAlpha = 0.9;
    ctx.fillStyle = rk.color;
    ctx.beginPath();
    ctx.arc(rk.x, rk.y, 3, 0, Math.PI * 2);
    ctx.fill();

    if (rk.y <= rk.targetY || rk.vy >= 0) {
      spawnFireworkBurst(rk.x, rk.y, rk.color);
      rockets.splice(i, 1);
    }
  }

  // Shockwave rings
  for (let i = rings.length - 1; i >= 0; i--) {
    const rg = rings[i];
    rg.life += dt;
    const p = rg.life / rg.maxLife;
    if (p >= 1) {
      rings.splice(i, 1);
      continue;
    }
    const ease = 1 - Math.pow(1 - p, 3);
    rg.radius = rg.maxRadius * ease;
    ctx.globalAlpha = (1 - p) * 0.72;
    ctx.strokeStyle = rg.color;
    ctx.lineWidth = Math.max(1, rg.lineWidth * (1 - p * 0.7));
    ctx.beginPath();
    ctx.arc(rg.x, rg.y, rg.radius, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Particles (no shadowBlur for smooth 60fps on every device)
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life += dt;
    if (p.life >= p.maxLife) {
      particles.splice(i, 1);
      continue;
    }
    const dragFactor = Math.pow(p.drag, dt * 60);
    p.vx *= dragFactor;
    p.vy = p.vy * dragFactor + p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.vrot * dt;
    p.tilt += p.vtilt * dt;

    const progress = p.life / p.maxLife;
    const alpha = p.alpha * (progress < 0.7 ? 1 : 1 - (progress - 0.7) / 0.3);

    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;

    if (p.shape === "circle") {
      ctx.beginPath();
      ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.shape === "star") {
      drawStar(ctx, p.size);
    } else if (p.shape === "coin") {
      const squash = Math.max(0.25, Math.abs(Math.cos(p.tilt)));
      ctx.scale(squash, 1);
      ctx.beginPath();
      ctx.arc(0, 0, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#fff6b3";
      ctx.lineWidth = 1.4;
      ctx.stroke();
    } else if (p.shape === "ribbon") {
      ctx.scale(Math.cos(p.tilt), 1);
      ctx.fillRect(-p.size * 0.25, -p.size, p.size * 0.5, p.size * 2);
    } else {
      ctx.scale(1, Math.cos(p.tilt));
      ctx.fillRect(-p.size / 2, -p.size * 0.35, p.size, p.size * 0.7);
    }
    ctx.restore();
  }

  ctx.globalAlpha = 1;
  if (particles.length || rings.length || rockets.length) {
    rafId = requestAnimationFrame(frame);
  } else {
    lastTime = 0;
    rafId = 0;
    if (pendingTimers.size === 0) disposeCanvas();
    else ctx.clearRect(0, 0, viewW, viewH);
  }
}

function kick() {
  if (!rafId && ensureCanvas()) {
    lastTime = 0;
    rafId = requestAnimationFrame(frame);
  }
}

function centerOf(target: Element | null | undefined): { x: number; y: number } {
  if (!target) return { x: window.innerWidth / 2, y: window.innerHeight * 0.42 };
  const r = target.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

function spawnConfetti(x: number, y: number, count = 42) {
  const palette = [...COLORS, "#ffe066", "#ff6ec7", "#5ce1e6"];
  const shapes: Shape[] = ["rect", "ribbon", "circle", "star"];
  for (let i = 0; i < count; i++) {
    const angle = rand(-Math.PI * 0.88, -Math.PI * 0.12);
    const speed = rand(210, 560);
    pushParticle({
      x,
      y,
      vx: Math.cos(angle) * speed + rand(-30, 30),
      vy: Math.sin(angle) * speed - rand(20, 100),
      size: rand(7, 12),
      color: pick(palette),
      alpha: 1,
      life: 0,
      maxLife: rand(0.95, 1.55),
      gravity: rand(460, 640),
      drag: rand(0.955, 0.98),
      rot: rand(0, Math.PI * 2),
      vrot: rand(-7, 7),
      tilt: rand(0, Math.PI * 2),
      vtilt: rand(-8, 8),
      shape: pick(shapes),
    });
  }
}

function spawnFireworkBurst(x: number, y: number, baseColor?: string) {
  const palette = baseColor
    ? [baseColor, "#fff7c2", "#ffffff"]
    : ["#ffe066", "#ff6ec7", "#5ce1e6", "#a78bfa", "#ff8a5b"];
  const color = pick(palette);
  pushRing({ x, y, radius: 6, maxRadius: rand(65, 100), color, life: 0, maxLife: 0.38, lineWidth: 2.5 });
  const count = 24;
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + rand(-0.08, 0.08);
    const speed = rand(95, 260);
    pushParticle({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: rand(4.5, 8),
      color: i % 4 === 0 ? "#fffbe6" : pick(palette),
      alpha: 1,
      life: 0,
      maxLife: rand(0.7, 1.15),
      gravity: 190,
      drag: 0.95,
      rot: rand(0, Math.PI * 2),
      vrot: rand(-5, 5),
      tilt: 0,
      vtilt: 0,
      shape: i % 4 === 0 ? "star" : "circle",
    });
  }
}

function spawnFireworks() {
  const w = viewW || window.innerWidth;
  const h = viewH || window.innerHeight;
  const colors = ["#ffd43b", "#ff6ec7", "#38d9f5"];
  for (let i = 0; i < 2; i++) {
    rockets.push({
      x: w * (0.3 + i * 0.4) + rand(-30, 30),
      y: h * 0.88,
      vx: rand(-35, 35),
      vy: rand(-700, -560),
      targetY: h * rand(0.2, 0.35),
      color: colors[i % colors.length],
    });
  }
  scheduleTimer(() => {
    if (!ensureCanvas()) return;
    spawnFireworkBurst(w * 0.5 + rand(-50, 50), h * rand(0.22, 0.36));
    kick();
  }, 380);
}

function spawnSpark(x: number, y: number, count = 10) {
  const palette = ["#ffe066", "#ffffff", "#63e6ff"];
  for (let i = 0; i < count; i++) {
    const angle = rand(0, Math.PI * 2);
    const speed = rand(100, 280);
    pushParticle({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 30,
      size: rand(4.5, 7.5),
      color: pick(palette),
      alpha: 1,
      life: 0,
      maxLife: rand(0.28, 0.48),
      gravity: 260,
      drag: 0.93,
      rot: rand(0, Math.PI * 2),
      vrot: rand(-9, 9),
      tilt: 0,
      vtilt: 0,
      shape: i % 2 === 0 ? "star" : "circle",
    });
  }
}

function spawnBoom(x: number, y: number) {
  const fire = ["#ff3b30", "#ff7a18", "#ffd43b", "#fff5cc"];
  pushRing({ x, y, radius: 10, maxRadius: 125, color: "#ff922b", life: 0, maxLife: 0.36, lineWidth: 5 });
  for (let i = 0; i < 28; i++) {
    const angle = rand(0, Math.PI * 2);
    const speed = rand(80, 380);
    const smoke = i > 20;
    pushParticle({
      x,
      y,
      vx: Math.cos(angle) * speed * (smoke ? 0.45 : 1),
      vy: Math.sin(angle) * speed * (smoke ? 0.45 : 1) - (smoke ? 70 : 25),
      size: smoke ? rand(12, 20) : rand(6, 11),
      color: smoke ? "#4a4350" : pick(fire),
      alpha: smoke ? 0.65 : 1,
      life: 0,
      maxLife: smoke ? rand(0.6, 0.95) : rand(0.38, 0.72),
      gravity: smoke ? -80 : 380,
      drag: 0.94,
      rot: rand(0, Math.PI * 2),
      vrot: rand(-8, 8),
      tilt: 0,
      vtilt: 0,
      shape: smoke ? "circle" : pick(["circle", "star", "rect"]),
    });
  }
}

function spawnCoins(x: number, y: number, count = 20) {
  for (let i = 0; i < count; i++) {
    const angle = rand(-Math.PI * 0.82, -Math.PI * 0.18);
    const speed = rand(220, 500);
    pushParticle({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 50,
      size: rand(6.5, 10),
      color: pick(["#ffd43b", "#fcc419", "#fab005"]),
      alpha: 1,
      life: 0,
      maxLife: rand(0.85, 1.3),
      gravity: 760,
      drag: 0.975,
      rot: 0,
      vrot: 0,
      tilt: rand(0, Math.PI * 2),
      vtilt: rand(10, 16),
      shape: "coin",
    });
  }
}

/**
 * Triggers a lightweight Canvas 2D celebration / impact burst from `target`.
 * No-op when `prefers-reduced-motion: reduce` is enabled.
 */
export function celebrate(target: Element | null | undefined, kind: FxKind = "confetti") {
  if (!ensureCanvas()) return;
  const { x, y } = centerOf(target);
  burstAt(x, y, kind);
}

/** Coordinate-based Canvas particle burst (viewport coordinates). */
export function burstAt(x: number, y: number, kind: FxKind = "spark") {
  if (!ensureCanvas()) return;
  switch (kind) {
    case "fireworks":
      spawnFireworks();
      break;
    case "spark":
      spawnSpark(x, y);
      break;
    case "boom":
      spawnBoom(x, y);
      break;
    case "coins":
      spawnCoins(x, y);
      break;
    default:
      spawnConfetti(x, y);
  }
  kick();
}

/** Expanding shockwave ring from the centre of `target`. */
export function shockwave(target: Element | null | undefined, color = "#ffe066", maxRadius = 115) {
  if (!ensureCanvas() || !target) return;
  const { x, y } = centerOf(target);
  pushRing({ x, y, radius: 8, maxRadius, color, life: 0, maxLife: 0.36, lineWidth: 4 });
  kick();
}

/** Subtle single viewport tint flash (low opacity, fast fade, WCAG 2.3.1 safe). */
export function flashScreen(tone: "white" | "boom" | "gold" = "white") {
  if (typeof window === "undefined" || prefersReducedMotion()) return;
  const el = document.createElement("div");
  el.setAttribute("aria-hidden", "true");
  const bg =
    tone === "boom"
      ? "rgba(255, 80, 50, 0.16)"
      : tone === "gold"
        ? "rgba(255, 220, 90, 0.15)"
        : "rgba(255, 255, 255, 0.18)";
  el.style.cssText = `position:fixed;inset:0;z-index:55;pointer-events:none;background:${bg};`;
  document.body.appendChild(el);
  let removed = false;
  const cleanup = () => {
    if (removed) return;
    removed = true;
    el.remove();
  };
  const anim = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, easing: "ease-out" });
  anim.finished.then(cleanup, cleanup);
  window.setTimeout(cleanup, 400);
}

/** Short horizontal impact shake (compositor-only translateX). */
export function shake(el: Element | null | undefined, intensity = 1) {
  if (!el || prefersReducedMotion()) return;
  const amp = Math.min(8, 5 * intensity);
  el.animate(
    [
      { transform: "translate3d(0,0,0)" },
      { transform: `translate3d(${-amp}px,0,0)` },
      { transform: `translate3d(${amp}px,0,0)` },
      { transform: `translate3d(${-amp * 0.5}px,0,0)` },
      { transform: "translate3d(0,0,0)" },
    ],
    { duration: 280, easing: "ease-out" },
  );
}
