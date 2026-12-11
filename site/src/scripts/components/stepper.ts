import { all, byId } from "../lib/dom.ts";

/** How it works: the four stages are tabs over server-rendered panels. Markup: sections/overview/how.njk */
export function initStepper(): void {
  const tabs = all<HTMLButtonElement>("[data-stage]");
  const checks = byId("checks");
  const go = (i: number) => {
    tabs.forEach((t, k) => {
      t.setAttribute("aria-selected", String(k === i));
      byId(`stage-${k}`).hidden = k !== i;
    });
    if (i === 3) {
      checks.removeAttribute("data-go");
      requestAnimationFrame(() => requestAnimationFrame(() => checks.setAttribute("data-go", "")));
    }
  };
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => go(i));
    t.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const n = (i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length;
      go(n);
      tabs[n]?.focus();
    });
  });
}
