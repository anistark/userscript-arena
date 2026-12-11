/** The explorer's data, inlined by runs.njk, plus lookups and small formatters shared by its modules. */
import { byId, esc } from "../lib/dom.ts";
import type { EventResult, ExplorerData, Run } from "../lib/types.ts";

const dataEl = byId("explorerData");
export const { meta: M, runs: RUNS } = JSON.parse(dataEl.textContent ?? "{}") as ExplorerData;
export const RUNS_BASE = dataEl.dataset.runsBase ?? "/assets/runs/";

export const MODEL = Object.fromEntries(M.models.map((m) => [m.id, m]));
export const TASK = Object.fromEntries(M.tasks.map((t) => [t.id, t]));
export const MODE = Object.fromEntries(M.modes.map((m) => [m.id, m]));
export const TAGS: Record<string, string[]> = {};
for (const [mode, ids] of Object.entries(M.tags))
  for (const id of ids) {
    TAGS[id] = [...(TAGS[id] ?? []), mode];
  }

export const modelName = (r: Run) => MODEL[r.model]?.name ?? r.model;
export const taskTitle = (r: Run) => (TASK[r.task]?.title ?? r.task).replace(" (control)", "");
export const condShort = (c: string) => M.conds[c]?.short ?? c;
export const condName = (c: string) => M.conds[c]?.name ?? c;
export const eventsOf = (r: Run) => TASK[r.task]?.events ?? [];
export const scoreColor = (c: 0 | 1 | 2) => (["text-no", "text-amber", "text-ok"] as const)[c];

export const resultOf = (v: EventResult | undefined) =>
  !v || v[0] === null ? "not applicable" : v[0] ? "passed" : "failed";

const BADGE = "rounded-full border px-2 py-0.5 text-[11.5px] font-bold whitespace-nowrap";
export const badgesOf = (r: Run) =>
  (TAGS[r.id] ?? [])
    .map((t) => {
      const mode = MODE[t];
      const tone =
        mode?.kind === "fail" ? "border-no/50 text-[#ffc2bb]" : "border-amber/50 text-[#f7d68f]";
      return `<span class="${BADGE} ${tone}">${esc(mode?.t ?? t)}</span>`;
    })
    .join("") +
  (r.perfect ? `<span class="${BADGE} border-ok/50 text-[#bdf0d6]">Perfect</span>` : "");
