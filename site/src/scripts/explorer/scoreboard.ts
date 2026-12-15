import { all, byId, esc } from "../lib/dom.ts";
import { stageCounts } from "../lib/stages.ts";
import type { Run } from "../lib/types.ts";
import { condName, condShort, M, RUNS, scoreColor } from "./data.ts";
import type { Filters } from "./filters.ts";

/** The model × task scoreboard and the pass@k metrics under it. A cell click lists its runs. */
export function initScoreboard(onPick: (filters: Filters) => void): void {
  let boardExp = Object.keys(M.exps)[0] ?? "";
  let boardMeasure: "perfect" | "events" = "perfect";

  const cellRuns = (exp: string, task: string, model: string, cond: string) =>
    RUNS.filter((r) => r.exp === exp && r.task === task && r.model === model && r.cond === cond);

  const cellScore = (rs: Run[]): { v: string; c: 0 | 1 | 2 } | null => {
    if (!rs.length) return null;
    if (boardMeasure === "perfect") {
      const p = rs.filter((r) => r.perfect).length;
      return { v: `${p}/${rs.length}`, c: p === rs.length ? 2 : p ? 1 : 0 };
    }
    const a = rs.reduce((s, r) => s + r.pass, 0);
    const b = rs.reduce((s, r) => s + r.of, 0);
    return { v: `${a}/${b}`, c: a === b ? 2 : a / b >= 0.5 ? 1 : 0 };
  };

  const pct = (x: number) =>
    `${Math.round(x * 100)}%<span class="ml-2 inline-block h-1.5 rounded-[3px] bg-accent align-middle" style="width:${Math.round(x * 48)}px"></span>`;

  const drawBoard = () => {
    const tasks = M.tasks.filter((t) => t.exp === boardExp);
    const models = M.models.filter((m) => RUNS.some((r) => r.exp === boardExp && r.model === m.id));
    // The conditions this experiment ran, snapshot first
    const conds = ["snap", "prev"].filter((c) =>
      RUNS.some((r) => r.exp === boardExp && r.cond === c),
    );

    const head = tasks
      .map(
        (t) =>
          `<th>${esc(t.title.replace(" (control)", ""))}${t.id === "copylink" ? ' <span class="text-mute">(control)</span>' : ""}</th>`,
      )
      .join("");
    const body = models
      .map((m) => {
        const cells = tasks.map((t) => {
          const parts = conds.map((c) => cellScore(cellRuns(boardExp, t.id, m.id, c)));
          const label = parts
            .map((p, i) => (p ? `${condShort(conds[i] ?? "")} ${p.v}` : ""))
            .join(", ");
          const inner = parts
            .map((p, i) =>
              p
                ? `${i ? '<i class="font-medium text-mute not-italic">→</i>' : ""}<span class="${scoreColor(p.c)}">${p.v}<small class="block text-[10.5px] font-medium text-mute">${esc(condShort(conds[i] ?? ""))}</small></span>`
                : "",
            )
            .join("");
          return `<td><button class="grid min-h-[52px] w-full items-center gap-1 rounded-[10px] border bg-raised px-1.5 py-2 text-[15px] font-bold tabular-nums hover:border-accent ${conds.length === 1 ? "grid-cols-1" : "grid-cols-[1fr_auto_1fr]"}" data-t="${t.id}" data-m="${m.id}" aria-label="${esc(m.name)}, ${esc(t.title)}: ${esc(label)}">${inner}</button></td>`;
        });
        return `<tr><td>${esc(m.name)}</td>${cells.join("")}</tr>`;
      })
      .join("");
    const board = byId("boardTable");
    board.innerHTML = `<thead><tr><th>Model</th>${head}</tr></thead><tbody>${body}</tbody>`;

    // Phones: the same scores as one card per model, a row per task
    const chip = (p: ReturnType<typeof cellScore>, cond: string) =>
      p
        ? `<span class="${scoreColor(p.c)}">${p.v}<small class="ml-1 text-[11px] font-medium text-mute">${esc(condShort(cond))}</small></span>`
        : "";
    byId("boardCards").innerHTML = models
      .map(
        (m) =>
          `<div class="rounded-xl border bg-bg/40 p-3"><p class="mb-2 font-bold">${esc(m.name)}</p><div class="grid gap-1.5">${tasks
            .map((t) => {
              const parts = conds.map((c) => cellScore(cellRuns(boardExp, t.id, m.id, c)));
              const scores = parts
                .map(
                  (p, i) =>
                    (i ? '<i class="font-medium text-mute not-italic">→</i>' : "") +
                    chip(p, conds[i] ?? ""),
                )
                .join("");
              return `<button class="grid w-full gap-1 rounded-lg border bg-raised px-3 py-2 text-left text-sm hover:border-accent" data-t="${t.id}" data-m="${m.id}"><span class="text-soft">${esc(t.title)}</span><span class="flex flex-wrap items-center gap-1.5 font-bold tabular-nums">${scores}</span></button>`;
            })
            .join("")}</div></div>`,
      )
      .join("");

    for (const b of all<HTMLButtonElement>("button[data-t]", byId("board"))) {
      b.addEventListener("click", () => {
        onPick({
          exp: boardExp,
          task: b.dataset.t ?? "",
          models: [b.dataset.m ?? ""],
          conds: [],
          mode: "",
          out: "",
        });
      });
    }
    const exp = M.exps[boardExp];
    byId("boardLegend").textContent = exp ? `${exp.date}. ${exp.d}` : "";

    // pass@k metrics over the hard tasks (the copy-link control is left out)
    const hard = tasks.filter((t) => t.id !== "copylink").map((t) => t.id);
    const metric = (model: string, cond: string) => {
      const rs = RUNS.filter(
        (r) => r.exp === boardExp && r.model === model && r.cond === cond && hard.includes(r.task),
      );
      if (!rs.length) return null;
      const cells = hard.map((t) => rs.filter((r) => r.task === t)).filter((c) => c.length);
      return {
        p1: rs.filter((r) => r.perfect).length / rs.length,
        p3: cells.filter((c) => c.some((r) => r.perfect)).length / cells.length,
        pk: cells.filter((c) => c.every((r) => r.perfect)).length / cells.length,
        ev: rs.reduce((s, r) => s + r.pass / r.of, 0) / rs.length,
        n: rs.length,
        /** pass@k and pass^k need repeat runs: a model run once per task shows a dash */
        full: cells.some((c) => c.length > 1),
      };
    };
    // Where runs fail: each stage per model and condition, over the same hard tasks
    const share = (n: number, d: number) =>
      d
        ? `${pct(n / d)}<small class="block text-[11px] font-medium text-mute">${n} of ${d}</small>`
        : "–";
    const stagesOf = (model: string, cond: string) => {
      const rs = RUNS.filter(
        (r) => r.exp === boardExp && r.model === model && r.cond === cond && hard.includes(r.task),
      );
      return rs.length ? stageCounts(rs) : null;
    };
    byId("stageTable").innerHTML =
      `<thead><tr><th>Model</th><th>Runs</th><th>Works</th><th>Reaches</th><th>Holds</th><th>All three</th></tr></thead><tbody>${conds
        .map(
          (c) =>
            `<tr><td colspan="6" class="border-b-0! pt-3.5! text-left! text-[12.5px]! font-bold tracking-[.04em] text-mute uppercase">${esc(condName(c))}</td></tr>` +
            models
              .map((m) => {
                const s = stagesOf(m.id, c);
                return s
                  ? `<tr><td>${esc(m.name)}</td><td>${s.runs}</td><td>${share(s.works, s.runs)}</td><td>${share(s.reaches, s.works)}</td><td>${share(s.holds, s.works)}</td><td>${share(s.perfect, s.runs)}</td></tr>`
                  : "";
              })
              .join(""),
        )
        .join("")}</tbody>`;

    // Runs per model, task and condition: pass@k needs more than one
    const seeds = Math.max(1, ...RUNS.filter((r) => r.exp === boardExp).map((r) => r.r));
    const rows = conds
      .map(
        (c) =>
          `<tr><td colspan="6" class="border-b-0! pt-3.5! text-left! text-[12.5px]! font-bold tracking-[.04em] text-mute uppercase">${esc(condName(c))}</td></tr>` +
          models
            .map((m) => {
              const x = metric(m.id, c);
              return x
                ? `<tr><td>${esc(m.name)}</td><td>${x.n}</td><td>${pct(x.p1)}</td>${seeds > 1 ? (x.full ? `<td>${pct(x.p3)}</td><td>${pct(x.pk)}</td>` : "<td>–</td><td>–</td>") : ""}<td>${pct(x.ev)}</td></tr>`
                : "";
            })
            .join(""),
      )
      .join("");
    byId("metricsTable").innerHTML =
      `<thead><tr><th>Model</th><th>Runs</th><th>pass@1</th>${seeds > 1 ? `<th>pass@${seeds}</th><th>pass^${seeds}</th>` : ""}<th>Event reward</th></tr></thead><tbody>${rows}</tbody>`;

    // Phones: each model's metrics as a small grid, per condition
    const kv = (k: string, v: string) =>
      `<div><small class="block text-[11px] font-bold tracking-[.04em] text-mute uppercase">${k}</small><b class="tabular-nums">${v}</b></div>`;
    const pc = (x: number) => `${Math.round(x * 100)}%`;
    const frac = (n: number, d: number) =>
      d
        ? `${Math.round((n / d) * 100)}% <span class="font-medium text-mute">${n}/${d}</span>`
        : "–";
    byId("stageCards").innerHTML = conds
      .map(
        (c) =>
          `<p class="pt-2 text-[12.5px] font-bold tracking-[.04em] text-mute uppercase">${esc(condName(c))}</p>` +
          models
            .map((m) => {
              const s = stagesOf(m.id, c);
              return s
                ? `<div class="rounded-xl border bg-bg/40 p-3"><p class="mb-2 font-bold">${esc(m.name)} <span class="font-medium text-mute">· ${s.runs} runs</span></p><div class="grid grid-cols-2 gap-2 xs:grid-cols-4">${kv("Works", frac(s.works, s.runs))}${kv("Reaches", frac(s.reaches, s.works))}${kv("Holds", frac(s.holds, s.works))}${kv("All three", frac(s.perfect, s.runs))}</div></div>`
                : "";
            })
            .join(""),
      )
      .join("");
    byId("metricsCards").innerHTML = conds
      .map(
        (c) =>
          `<p class="pt-2 text-[12.5px] font-bold tracking-[.04em] text-mute uppercase">${esc(condName(c))}</p>` +
          models
            .map((m) => {
              const x = metric(m.id, c);
              return x
                ? `<div class="rounded-xl border bg-bg/40 p-3"><p class="mb-2 font-bold">${esc(m.name)} <span class="font-medium text-mute">· ${x.n} runs</span></p><div class="grid grid-cols-2 gap-2 xs:grid-cols-4">${kv("pass@1", pc(x.p1))}${seeds > 1 ? kv(`pass@${seeds}`, x.full ? pc(x.p3) : "–") + kv(`pass^${seeds}`, x.full ? pc(x.pk) : "–") : ""}${kv("Event reward", pc(x.ev))}</div></div>`
                : "";
            })
            .join(""),
      )
      .join("");
  };

  const segment = (id: string, onPick: (value: string) => void) => {
    const buttons = all<HTMLButtonElement>("button", byId(id));
    for (const b of buttons) {
      b.addEventListener("click", () => {
        for (const x of buttons) x.setAttribute("aria-pressed", String(x === b));
        onPick(b.dataset.v ?? "");
      });
    }
  };
  segment("expSeg", (v) => {
    boardExp = v;
    drawBoard();
  });
  segment("metSeg", (v) => {
    boardMeasure = v as typeof boardMeasure;
    drawBoard();
  });

  drawBoard();
}
