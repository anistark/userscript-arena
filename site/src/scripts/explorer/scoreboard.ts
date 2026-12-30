import { all, byId, esc } from "../lib/dom.ts";
import { stageCounts } from "../lib/stages.ts";
import { eventInterval, meanOfMeans, perfectInterval, rangeLabel } from "../lib/stats.ts";
import type { Model, Run, Task } from "../lib/types.ts";
import { condName, condShort, M, RUNS, scoreColor } from "./data.ts";
import type { Filters } from "./filters.ts";

/** The model × task scoreboard and the pass@k metrics under it. A cell click lists its runs. */
export function initScoreboard(onPick: (filters: Filters) => void): void {
  // /leaderboard/?exp=<id> opens another task set's board
  const asked = new URLSearchParams(location.search).get("exp") ?? "";
  let boardExp = asked in M.exps ? asked : (Object.keys(M.exps)[0] ?? "");
  let boardMeasure: "perfect" | "events" = "perfect";
  let boardSite = "";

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
    const tasks = M.tasks.filter((t) => t.exp === boardExp && (!boardSite || t.site === boardSite));
    const models = M.models.filter((m) => RUNS.some((r) => r.exp === boardExp && r.model === m.id));
    // The conditions this experiment ran, snapshot first
    const conds = ["snap", "prev"].filter((c) =>
      RUNS.some((r) => r.exp === boardExp && r.cond === c),
    );
    const control = (t: Task) => (t.control ? ' <span class="text-mute">(control)</span>' : "");
    const title = (t: Task) => t.title.replace(" (control)", "");

    // A row per task, grouped by site, and a column per model: the main tasks don't fit across
    const cellOf = (t: Task, m: Model) => {
      const parts = conds.map((c) => cellScore(cellRuns(boardExp, t.id, m.id, c)));
      if (!parts.some(Boolean))
        return '<td><span class="block text-center text-mute">·</span></td>';
      const label = parts
        .map((p, i) => (p ? `${condShort(conds[i] ?? "")} ${p.v}` : ""))
        .join(", ");
      const inner = parts
        .map(
          (p, i) =>
            (i ? '<i class="font-medium text-mute not-italic">→</i>' : "") +
            (p
              ? `<span class="${scoreColor(p.c)}">${p.v}</span>`
              : '<span class="text-mute">–</span>'),
        )
        .join("");
      return `<td><button class="grid min-h-10 w-full min-w-max items-center gap-0.5 rounded-[10px] border bg-raised px-1.5 py-1.5 text-sm font-bold tabular-nums hover:border-accent ${conds.length === 1 ? "grid-cols-1" : "grid-cols-[1fr_auto_1fr]"}" data-t="${t.id}" data-m="${m.id}" aria-label="${esc(m.name)}, ${esc(title(t))}: ${esc(label)}">${inner}</button></td>`;
    };
    const sites = [...new Set(tasks.map((t) => t.site))];
    const body = sites
      .map(
        (site) =>
          (sites.length > 1
            ? `<tr><td colspan="${models.length + 1}" class="pt-4! pb-1! text-[12.5px]! font-bold tracking-[.04em] text-mute! uppercase">${esc(site)}</td></tr>`
            : "") +
          tasks
            .filter((t) => t.site === site)
            .map(
              (t) =>
                `<tr><td title="${esc(t.request)}">${esc(title(t))}${control(t)}</td>${models.map((m) => cellOf(t, m)).join("")}</tr>`,
            )
            .join(""),
      )
      .join("");
    const head = models.map((m) => `<th>${esc(m.name)}</th>`).join("");
    const board = byId("boardTable");
    board.innerHTML = `<thead><tr><th>Task</th>${head}</tr></thead><tbody>${body}</tbody>`;

    // Phones: the same scores as one card per model, a row per task
    const chip = (p: ReturnType<typeof cellScore>, cond: string) =>
      p
        ? `<span class="${scoreColor(p.c)}">${p.v}<small class="ml-1 text-[11px] font-medium text-mute">${esc(condShort(cond))}</small></span>`
        : `<span class="text-mute">–<small class="ml-1 text-[11px] font-medium">${esc(condShort(cond))}</small></span>`;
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
              if (!parts.some(Boolean)) return "";
              return `<button class="grid w-full gap-1 rounded-lg border bg-raised px-3 py-2 text-left text-sm hover:border-accent" data-t="${t.id}" data-m="${m.id}"><span class="text-soft">${esc(title(t))}${control(t)}</span><span class="flex flex-wrap items-center gap-1.5 font-bold tabular-nums">${scores}</span></button>`;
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
    byId("boardLegend").textContent =
      `${exp ? `${exp.date}. ${exp.d} ` : ""}Each cell: snapshot only → with the preview. A dash or a dot: no counted runs there.`;

    // pass@k metrics over the hard tasks (the control tasks are left out)
    const hard = tasks.filter((t) => !t.control).map((t) => t.id);
    const metric = (model: string, cond: string) => {
      const rs = RUNS.filter(
        (r) => r.exp === boardExp && r.model === model && r.cond === cond && hard.includes(r.task),
      );
      if (!rs.length) return null;
      const cells = hard.map((t) => rs.filter((r) => r.task === t)).filter((c) => c.length);
      return {
        // Averaged per task first, so a task run three times counts no more than a task run once
        p1: meanOfMeans(cells, (r) => (r.perfect ? 1 : 0)) ?? 0,
        p3: cells.filter((c) => c.some((r) => r.perfect)).length / cells.length,
        pk: cells.filter((c) => c.every((r) => r.perfect)).length / cells.length,
        // A run with no applicable events (the page never loaded for any check) has no event share
        ev:
          meanOfMeans(
            cells.map((c) => c.filter((r) => r.of)),
            (r) => r.pass / r.of,
          ) ?? 0,
        n: rs.length,
        /** 95% intervals, resampling the hard tasks (lib/stats.ts) */
        p1ci: rangeLabel(perfectInterval(rs)),
        evci: rangeLabel(eventInterval(rs)),
        /** Runs per task: the fewest and the most */
        samples: (() => {
          const lo = Math.min(...cells.map((c) => c.length));
          const hi = Math.max(...cells.map((c) => c.length));
          return lo === hi ? `${lo}` : `${lo} to ${hi}`;
        })(),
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

    const withCi = (x: number, ci: string) =>
      `${pct(x)}${ci ? `<small class="block text-[11px] font-medium text-mute">95%: ${ci}</small>` : ""}`;
    // Runs per model, task and condition: pass@k needs more than one
    const seeds = Math.max(1, ...RUNS.filter((r) => r.exp === boardExp).map((r) => r.r));
    const rows = conds
      .map(
        (c) =>
          `<tr><td colspan="7" class="border-b-0! pt-3.5! text-left! text-[12.5px]! font-bold tracking-[.04em] text-mute uppercase">${esc(condName(c))}</td></tr>` +
          models
            .map((m) => {
              const x = metric(m.id, c);
              return x
                ? `<tr><td>${esc(m.name)}</td><td>${x.n}</td><td>${x.samples}</td><td>${withCi(x.p1, x.p1ci)}</td>${seeds > 1 ? (x.full ? `<td>${pct(x.p3)}</td><td>${pct(x.pk)}</td>` : "<td>–</td><td>–</td>") : ""}<td>${withCi(x.ev, x.evci)}</td></tr>`
                : "";
            })
            .join(""),
      )
      .join("");
    byId("metricsTable").innerHTML =
      `<thead><tr><th>Model</th><th>Runs</th><th>Runs per task</th><th>pass@1</th>${seeds > 1 ? `<th>pass@${seeds}</th><th>pass^${seeds}</th>` : ""}<th>Event reward</th></tr></thead><tbody>${rows}</tbody>`;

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
                ? `<div class="rounded-xl border bg-bg/40 p-3"><p class="mb-2 font-bold">${esc(m.name)} <span class="font-medium text-mute">· ${x.n} runs</span></p><div class="grid grid-cols-2 gap-2 xs:grid-cols-4">${kv("Runs per task", x.samples)}${kv("pass@1", pc(x.p1) + (x.p1ci ? `<small class="block text-[11px] font-medium text-mute">95%: ${x.p1ci}</small>` : ""))}${seeds > 1 ? kv(`pass@${seeds}`, x.full ? pc(x.p3) : "–") + kv(`pass^${seeds}`, x.full ? pc(x.pk) : "–") : ""}${kv("Event reward", pc(x.ev) + (x.evci ? `<small class="block text-[11px] font-medium text-mute">95%: ${x.evci}</small>` : ""))}</div></div>`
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
  /** Only the sites this board has tasks on. A site it lacks falls back to all of them */
  const drawSites = () => {
    const sites = new Set(M.tasks.filter((t) => t.exp === boardExp).map((t) => t.site));
    if (boardSite && !sites.has(boardSite)) boardSite = "";
    for (const b of all<HTMLButtonElement>("button", byId("siteSeg"))) {
      const v = b.dataset.v ?? "";
      b.hidden = v !== "" && !sites.has(v);
      b.setAttribute("aria-pressed", String(v === boardSite));
    }
  };
  segment("expSeg", (v) => {
    boardExp = v;
    drawSites();
    drawBoard();
  });
  segment("siteSeg", (v) => {
    boardSite = v;
    drawBoard();
  });
  segment("metSeg", (v) => {
    boardMeasure = v as typeof boardMeasure;
    drawBoard();
  });

  for (const b of all<HTMLButtonElement>("button", byId("expSeg")))
    b.setAttribute("aria-pressed", String(b.dataset.v === boardExp));
  drawSites();
  drawBoard();
}
