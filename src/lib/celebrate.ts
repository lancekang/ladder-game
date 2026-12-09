import { COLORS } from "./constants";
import { prefersReducedMotion } from "./random";

/** Confetti burst from the top-centre of `target`. No-op when reduced motion is preferred. */
export function celebrate(target: Element | null | undefined) {
  if (!target || prefersReducedMotion()) return;
  const r = target.getBoundingClientRect();
  for (let j = 0; j < 16; j++) {
    const bit = document.createElement("i");
    bit.className = "confetti";
    bit.style.background = COLORS[j % COLORS.length];
    bit.style.left = r.left + r.width / 2 + "px";
    bit.style.top = r.top + "px";
    document.body.append(bit);
    const a = bit.animate(
      [
        { transform: "translate(0,0) rotate(0)", opacity: 1 },
        {
          transform: `translate(${(Math.random() - 0.5) * 230}px,${-80 - Math.random() * 70}px) rotate(220deg)`,
          opacity: 1,
        },
        { transform: `translate(${(Math.random() - 0.5) * 280}px,80px) rotate(440deg)`, opacity: 0 },
      ],
      { duration: 900 + Math.random() * 300, easing: "ease-out" },
    );
    a.finished.then(() => bit.remove(), () => bit.remove());
  }
}

/** Short horizontal shake (used for bomb hits). */
export function shake(el: Element | null | undefined) {
  if (!el || prefersReducedMotion()) return;
  el.animate(
    [
      { transform: "translateX(0)" },
      { transform: "translateX(-6px)" },
      { transform: "translateX(6px)" },
      { transform: "translateX(0)" },
    ],
    { duration: 250, iterations: 2 },
  );
}
