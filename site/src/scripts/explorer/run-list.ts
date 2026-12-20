import { all, byId, esc } from "../lib/dom.ts";
import { firstFailed } from "../lib/stages.ts";
import type { Run } from "../lib/types.ts";
import {
  badgesOf,
  condShort,
  eventsOf,
  M,
  modelName,
  RUNS,
  resultOf,
  scoreColor,
  TAGS,
  TASK,
  taskTitle,
} from "./data.ts";
import { type Filters, fromQuery, toQuery } from "./filters.ts";

/** Filters and the list of runs. The filters start from the URL's query string and are written back to it. */
export function initRunList(onOpen: (id: string) => void) {
  const F: Filters = fromQuery(location.search);
  let shown = 40;
  let visible: Run[] = [];

  const fExp = byId<HTMLSelectElement>("fExp");
  const fTask = byId<HTMLSelectElement>("fTask");
  const fMode = byId<HTMLSelectElement>("fMode");
  const fOut = byId<HTMLSelectElement>("fOut");
  const modelChips = all<HTMLButtonElement>("button", byId("fModel"));
  const condChips = all<HTMLButtonElement>("button", byId("fCond"));

  const taskOptions = () => {
    fTask.innerHTML =
      '<option value="">All</option>' +
      M.tasks
        .filter((t) => !F.exp || t.exp === F.exp)
        .map(
          (t) =>
            `<option value="${t.id}">${esc(t.title)}${t.exp === "v0" ? " (Dec 7)" : ""}</option>`,
        )
        .join("");
    fTask.value = F.task;
  };
  const sync = () => {
    fExp.value = F.exp;
    taskOptions();
    fMode.value = F.mode;
    fOut.value = F.out;
    for (const c of modelChips)
      c.setAttribute("aria-pressed", String(F.models.includes(c.dataset.v ?? "")));
    for (const c of condChips)
      c.setAttribute("aria-pressed", String(F.conds.includes(c.dataset.v ?? "")));
  };
  const setFilters = (patch: Partial<Filters>) => {
    Object.assign(F, patch);
    if (F.task && F.exp && TASK[F.task]?.exp !== F.exp) F.task = "";
    shown = 40;
    sync();
    drawList();
    history.replaceState(null, "", location.pathname + toQuery(F) + location.hash);
  };
  fExp.addEventListener("change", () => setFilters({ exp: fExp.value }));
  fTask.addEventListener("change", () => setFilters({ task: fTask.value }));
  fMode.addEventListener("change", () => setFilters({ mode: fMode.value }));
  fOut.addEventListener("change", () => setFilters({ out: fOut.value }));
  const toggler = (chips: HTMLButtonElement[], key: "models" | "conds") => {
    for (const c of chips) {
      c.addEventListener("click", () => {
        const v = c.dataset.v ?? "";
        setFilters({ [key]: F[key].includes(v) ? F[key].filter((x) => x !== v) : [...F[key], v] });
      });
    }
  };
  toggler(modelChips, "models");
  toggler(condChips, "conds");

  const DOT = {
    y: "bg-ok",
    n: "bg-no",
    x: "border border-dashed border-mute bg-transparent",
  };
  const dotsOf = (r: Run) =>
    eventsOf(r)
      .map(([k]) => {
        const v = r.ev[k];
        const kind = !v || v[0] === null ? "x" : v[0] ? "y" : "n";
        return `<span class="size-3.5 rounded ${DOT[kind]}" title="${esc(k)}: ${resultOf(v)}"></span>`;
      })
      .join("");

  // Wide screens: seven columns. Narrow: model and score, then task, dots and badges on their own lines.
  const ROW =
    "grid min-h-[52px] items-center gap-x-2.5 gap-y-1.5 rounded-xl border bg-panel px-3 py-2.5 text-left hover:border-accent grid-cols-[1fr_auto] [grid-template-areas:'m_score'_'t_t'_'dots_dots'_'badges_badges'] min-[981px]:grid-cols-[minmax(110px,0.7fr)_minmax(170px,1.6fr)_96px_54px_minmax(130px,1fr)_64px_minmax(0,1.3fr)] min-[981px]:gap-2.5 min-[981px]:[grid-template-areas:none] min-[981px]:[&>*]:[grid-area:auto]";

  const drawList = () => {
    if (!RUNS.length) {
      byId("count").textContent = "";
      byId("list").innerHTML =
        '<div class="rounded-[20px] border border-dashed bg-panel/70 p-6"><p class="text-[13px] font-semibold text-mute">No model runs yet</p><p class="mt-2 text-[17px] font-semibold">Runs appear here after the first Harbor job.</p><p class="mt-2 text-sm text-soft">Each will show the exact request, the events it passed and failed, the script it handed in and every step it took. The earlier runs from Dec 7 to 9 are archived.</p></div>';
      byId("more").hidden = true;
      return;
    }
    visible = RUNS.filter(
      (r) =>
        (!F.exp || r.exp === F.exp) &&
        (!F.task || r.task === F.task) &&
        (!F.models.length || F.models.includes(r.model)) &&
        (!F.conds.length || F.conds.includes(r.cond)) &&
        (!F.mode || (TAGS[r.id] ?? []).includes(F.mode)) &&
        (!F.out ||
          (F.out === "perfect"
            ? r.perfect
            : F.out === "failed"
              ? !r.perfect
              : F.out === "side"
                ? r.perfect && !!r.side
                : firstFailed(r) === F.out)),
    );
    const perfect = visible.filter((r) => r.perfect).length;
    const filtered = Object.values(F).some((v) => v.length);
    byId("count").textContent =
      `${visible.length} run${visible.length === 1 ? "" : "s"}, ${perfect} perfect` +
      (filtered ? ". Clear the filters to see all." : ".");
    const list = byId("list");
    list.innerHTML = visible
      .slice(0, shown)
      .map(
        (r) => `<button class="${ROW}" data-id="${r.id}">
    <span class="font-bold [grid-area:m]">${esc(modelName(r))}</span>
    <span class="text-soft [grid-area:t] max-[981px]:text-sm">${esc(taskTitle(r))}<span class="text-mute min-[981px]:hidden"> · ${esc(condShort(r.cond))} · run ${r.r}</span></span>
    <span class="text-[13.5px] text-mute max-[981px]:hidden">${esc(condShort(r.cond))}</span>
    <span class="text-[13.5px] text-mute max-[981px]:hidden">run ${r.r}</span>
    <span class="flex flex-wrap gap-1 [grid-area:dots]" aria-hidden="true">${dotsOf(r)}</span>
    <span class="text-right font-extrabold tabular-nums [grid-area:score] ${scoreColor(r.perfect ? 2 : r.pass ? 1 : 0)}">${r.pass}/${r.of}</span>
    <span class="flex flex-wrap justify-end gap-1 [grid-area:badges] max-[981px]:justify-start">${badgesOf(r)}</span>
  </button>`,
      )
      .join("");
    byId("more").hidden = visible.length <= shown;
    for (const b of all<HTMLButtonElement>("button[data-id]", list)) {
      b.addEventListener("click", () => onOpen(b.dataset.id ?? ""));
    }
  };
  byId("more").addEventListener("click", () => {
    shown += 60;
    drawList();
  });

  sync();
  drawList();
  return { setFilters, visible: () => visible };
}
