import { byId } from "../lib/dom.ts";

/** Hero: drag to compare the repo page before and after the edit. Markup: components/compare-slider.njk */
export function initCompareSlider(): void {
  const stage = byId("compareStage");
  const range = byId<HTMLInputElement>("compareRange");
  const setX = (x: number) => {
    stage.style.setProperty("--x", `${x}%`);
    range.value = String(x);
  };
  let hinting = 0;
  const stopHint = () => cancelAnimationFrame(hinting);
  range.addEventListener("input", () => {
    stopHint();
    setX(Number(range.value));
  });
  range.addEventListener("pointerdown", stopHint);
  // Once, when it first comes into view: sweep the divider so it reads as draggable
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    new IntersectionObserver((entries, observer) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      observer.disconnect();
      const keys = [70, 34, 96, 70];
      const start = performance.now() + 400;
      const step = (now: number) => {
        const t = Math.max(0, (now - start) / 2400);
        if (t >= 1) return setX(70);
        const seg = Math.min(keys.length - 2, Math.floor(t * (keys.length - 1)));
        const local = t * (keys.length - 1) - seg;
        const ease = local < 0.5 ? 2 * local * local : 1 - (-2 * local + 2) ** 2 / 2;
        const from = keys[seg] ?? 70;
        const to = keys[seg + 1] ?? 70;
        setX(from + (to - from) * ease);
        hinting = requestAnimationFrame(step);
      };
      hinting = requestAnimationFrame(step);
    }).observe(stage);
  }
}
