import { all, byId } from "../lib/dom.ts";

/** Live demo: a naive and a sturdy script against a mock forum that keeps changing. Markup: components/forum-demo.njk */
export function initForumDemo(): void {
  type Script = "naive" | "sturdy";
  type DemoEvent = "reload" | "scroll" | "rerender" | "nav";

  const POSTS: [string, boolean][] = [
    ["maya", true],
    ["jon", false],
    ["maya", true],
    ["ines", false],
    ["kofi", false],
    ["maya", true],
    ["li", false],
    ["jon", false],
    ["maya", true],
    ["ines", false],
    ["kofi", false],
    ["maya", true],
    ["li", false],
    ["maya", true],
  ];
  const AVATAR: Record<string, string> = {
    maya: "#f2b84b",
    jon: "#6ea8ff",
    ines: "#46c98b",
    kofi: "#ff8f7e",
    li: "#b9c3cf",
  };
  const CODE: Record<Script, string> = {
    naive: `// runs once when the page loads
  document.querySelectorAll('.post.owner')
    .forEach(p => p.classList.add('hl'));`,
    sturdy: `/* a rule on the site's own hook:
     applies to posts rendered later too */
  .post.owner { background: #f2b84b22; }`,
  };
  // Highlighted: by the naive script's class, or by the sturdy rule on the screen (group) for author posts
  const HL =
    "[&.hl]:border-amber/55 [&.hl]:bg-amber/12 [&.hl]:shadow-[inset_4px_0_0_var(--color-amber)]";
  const STURDY =
    "group-data-sturdy:border-amber/55 group-data-sturdy:bg-amber/12 group-data-sturdy:shadow-[inset_4px_0_0_var(--color-amber)]";

  const screen = byId("screen");
  const url = byId("url");
  const verdict = byId("verdict");
  const code = byId("code");
  const scriptButtons = all<HTMLButtonElement>("[data-script]");
  const eventButtons = all<HTMLButtonElement>("[data-ev]");
  let script: Script = "naive";
  let start = 0;
  let page: "thread" | "other" = "thread";
  let busy = false;

  const render = () => {
    if (page !== "thread") {
      screen.innerHTML =
        '<div class="grid flex-1 place-items-center rounded-xl border border-dashed text-[15px] text-mute">Latest topics</div>';
      return;
    }
    screen.innerHTML = POSTS.slice(start, start + 4)
      .map(
        ([
          author,
          owner,
        ]) => `<div class="post${owner ? " owner" : ""} flex animate-rise items-start gap-3 rounded-xl border bg-panel p-3 ${HL} ${owner ? STURDY : ""}">
    <div class="grid size-[34px] flex-none place-items-center rounded-full text-[13px] font-bold text-bg" style="background:${AVATAR[author]}">${author[0]?.toUpperCase()}</div>
    <div class="flex-1"><b class="text-sm">${author}</b>${owner ? ' <span class="text-xs text-mute">author</span>' : ""}<div class="mt-2 h-2 rounded bg-line"></div><div class="mt-2 h-2 w-3/5 rounded bg-line"></div></div>
  </div>`,
      )
      .join("");
  };
  const inject = () => {
    if (script === "sturdy") screen.dataset.sturdy = "1";
    else for (const p of all(".post.owner", screen)) p.classList.add("hl");
  };
  const check = () => {
    const owners = all(".post.owner", screen);
    const ok = owners.filter((p) => screen.dataset.sturdy || p.classList.contains("hl")).length;
    return { ok, total: owners.length, pass: ok === owners.length };
  };
  const fresh = () => {
    delete screen.dataset.sturdy;
    start = 0;
    page = "thread";
    url.textContent = "forum.test/t/welcome-thread";
    render();
    inject();
  };
  const show = (ev: DemoEvent, label: string) => {
    const c = check();
    const mark = document.querySelector<HTMLElement>(`[data-ev="${ev}"] span`);
    if (mark) {
      mark.textContent = c.pass ? "✔" : "✘";
      mark.dataset.r = c.pass ? "ok" : "no";
    }
    verdict.innerHTML = `<b class="mb-0.5 block text-xl ${c.pass ? "text-ok" : "text-no"}">${c.pass ? "Survived" : "Broke"}</b>${label}: ${c.ok} of ${c.total} author posts on screen are highlighted.`;
  };
  const EVENTS: Record<DemoEvent, () => void> = {
    reload: () => {
      fresh();
      show("reload", "Reload, script re-runs");
    },
    scroll: () => {
      start = (start + 3) % (POSTS.length - 3);
      render();
      show("scroll", "Scrolled, new posts rendered");
    },
    rerender: () => {
      render();
      show("rerender", "The site re-rendered the posts");
    },
    nav: () => {
      busy = true;
      page = "other";
      url.textContent = "forum.test/latest";
      render();
      setTimeout(() => {
        page = "thread";
        url.textContent = "forum.test/t/welcome-thread";
        render();
        show("nav", "Back in-app, no page load");
        busy = false;
      }, 650);
    },
  };
  for (const b of eventButtons) {
    b.addEventListener("click", () => {
      if (!busy) EVENTS[b.dataset.ev as DemoEvent]();
    });
  }
  const setScript = (s: Script) => {
    script = s;
    for (const b of scriptButtons) b.setAttribute("aria-pressed", String(b.dataset.script === s));
    code.textContent = CODE[s];
    for (const b of eventButtons) {
      const mark = b.querySelector("span");
      if (mark) {
        mark.textContent = "";
        delete mark.dataset.r;
      }
    }
    fresh();
    verdict.innerHTML = `<b class="mb-0.5 block text-xl text-white">${s === "naive" ? "Naive script" : "Sturdy script"} loaded</b>Fire an event and see if the highlight survives.`;
  };
  for (const b of scriptButtons)
    b.addEventListener("click", () => setScript(b.dataset.script as Script));
  setScript("naive");
}
