import { all } from "../lib/dom.ts";

/** Current state cards (sections/overview/state.njk): draw each card's data once when it scrolls into view,
    and let the reader pick a match pattern on the scope card. */
export function initStateCards(): void {
  // Draw-in: hide the marks now, show them when the card is in view. With reduced motion they stay as rendered.
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const seen = new IntersectionObserver(
      (entries, observer) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          (e.target as HTMLElement).dataset.draw = "in";
          observer.unobserve(e.target);
        }
      },
      { threshold: 0.3 },
    );
    for (const card of all("[data-draw]")) {
      card.dataset.draw = "pending";
      seen.observe(card);
    }
  }

  // Scope card: the picked pattern decides which example pages the script loads on (styled from data-scope)
  const demo = document.getElementById("scopeDemo");
  if (!demo) return;
  const picks = all<HTMLButtonElement>("button[data-pick]", demo);
  for (const b of picks) {
    b.addEventListener("click", () => {
      demo.dataset.scope = b.dataset.pick ?? "narrow";
      for (const other of picks) other.setAttribute("aria-pressed", String(other === b));
    });
  }
}
