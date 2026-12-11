/* Route bars (the explorer's tabs, the log's kinds) are sticky, and each link loads a new page, which would open at the top.
   Clicking one, from anywhere on the page, opens the next page where the reader was and scrolls it smoothly, up or down,
   until the bar sits pinned under the navbar. Task rows marked data-keep-place do the same. */

const KEY = "ua:keep-place";

export function keepPlace(): void {
  const bar = document.querySelector<HTMLElement>("[data-route-bar]");
  if (!bar) return;
  const stickyTop = () => Number.parseFloat(getComputedStyle(bar).top) || 0;

  const saved = sessionStorage.getItem(KEY);
  sessionStorage.removeItem(KEY);
  if (saved) {
    const { path, y } = JSON.parse(saved) as { path: string; y: number };
    if (path === location.pathname) {
      // The page has just loaded at the top, so the bar is in its natural place
      const target = Math.max(0, bar.getBoundingClientRect().top + window.scrollY - stickyTop());
      const max = document.documentElement.scrollHeight - window.innerHeight;
      window.scrollTo({ top: Math.min(y, max), behavior: "instant" });
      requestAnimationFrame(() => window.scrollTo({ top: target, behavior: "smooth" }));
    }
  }

  document.addEventListener("click", (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>("a[href]");
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || a.target) return;
    if (!bar.contains(a) && !a.hasAttribute("data-keep-place")) return;
    sessionStorage.setItem(
      KEY,
      JSON.stringify({ path: new URL(a.href).pathname, y: window.scrollY }),
    );
  });
}
