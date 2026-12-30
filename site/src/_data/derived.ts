/** Values computed from meta.json and runs.json at build time, shared by the templates. */

import { readFileSync } from "node:fs";
import { firstFailed, STAGES, stageResult } from "../scripts/lib/stages.ts";
import { byTask, groupBy, interval, meanOfMeans, perfectInterval } from "../scripts/lib/stats.ts";
import type { ExplorerData, LogEntry, Meta, Run } from "../scripts/lib/types.ts";

// Read from disk on every build (not imported): the dev server re-runs this file when the data changes
const readJson = (name: string): unknown =>
  JSON.parse(readFileSync(new URL(name, import.meta.url), "utf8"));
const metaJson = readJson("./meta.json");
const researchLogJson = readJson("./researchLog.json");
const runsJson = readJson("./runs.json");

const meta = metaJson as unknown as Meta;
const researchLog = researchLogJson as LogEntry[];
/** Claude first, then the open-weight models. Keyed by family (haiku-5-5 -> haiku), or by the
    whole id where one family has two models. A family's newer model comes first */
const MODEL_ORDER: Record<string, number> = {
  "opus-5-6": 0,
  "opus-5-5": 1,
  fable: 2,
  haiku: 3,
  "sonnet-5-6": 4,
  "sonnet-5-5": 5,
  "glm-5-4": 6,
  "qwen4-max": 7,
  "qwen4-35b-a3b": 8,
  "deepseek-v4-pro": 9,
  "deepseek-v4-1-flash": 10,
  kimi: 11,
  minimax: 12,
};
const modelRank = (id: string) => MODEL_ORDER[id] ?? MODEL_ORDER[id.split("-")[0] ?? id] ?? 99;
/** Reported runs (someone else's harness) come after the models run here, even when the model is the same.
    A model run here through a second agent sits right under the model's own entry */
const rankOf = (m: Meta["models"][number]) =>
  m.by ? 100 : m.base ? modelRank(m.base) + 0.5 : modelRank(m.id);
/** Distinct models: one model in two agents or harnesses is two entries and still one model */
const countModels = (ms: Meta["models"]) => new Set(ms.map((m) => m.full.split("/").at(-1))).size;
const modelCount = countModels(meta.models);
// The explorer's tables list models in meta order, so sort it here once
meta.models.sort((a, b) => rankOf(a) - rankOf(b));
const modelIndex: Record<string, number> = Object.fromEntries(meta.models.map((m, i) => [m.id, i]));
const COND_ORDER: Record<string, number> = { snap: 0, prev: 1, prev2: 2 };
const taskOrder = Object.fromEntries(meta.tasks.map((t, i) => [t.id, i]));

/** Ablation first, then by task, model, condition and run number. The drawer's previous/next follows this. */
const runs = [...(runsJson as unknown as Run[])].sort(
  (a, b) =>
    (a.exp === b.exp ? 0 : a.exp === "abl" ? -1 : 1) ||
    (taskOrder[a.task] ?? 0) - (taskOrder[b.task] ?? 0) ||
    (modelIndex[a.model] ?? 99) - (modelIndex[b.model] ?? 99) ||
    (COND_ORDER[a.cond] ?? 9) - (COND_ORDER[b.cond] ?? 9) ||
    a.r - b.r,
);

const explorer: ExplorerData = { meta, runs };

/** The main tasks, which every model ran. Rates that compare models rest on these alone: the other task sets
    (site/explorer/experiments.json) are harder and the models ran them a different number of times, so mixing them in would mark some down */
const mainExp = Object.keys(meta.exps)[0] ?? "";
const mainTasks = meta.tasks.filter((t) => t.exp === mainExp);
const mainRuns = runs.filter((r) => r.exp === mainExp);

/** The research log page: entries newest first, and the kinds present with their counts for its filters.
    Entries of one day keep the file's order, reversed: the file is appended to, so the last one is the latest. */
const dayLabel = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
const log = {
  entries: researchLog
    .map((e, i) => ({ e, i }))
    .sort((a, b) => b.e.date.localeCompare(a.e.date) || b.i - a.i)
    .map(({ e }) => ({ ...e, day: dayLabel.format(new Date(`${e.date}T00:00:00Z`)) })),
  kinds: [...new Set(researchLog.map((e) => e.kind))].map((kind) => ({
    kind,
    count: researchLog.filter((e) => e.kind === kind).length,
  })),
  /** One page per kind, /log/ for all of them: the log's filter is a route, like the explorer's tabs */
  routes: [
    { kind: "", slug: "" },
    ...[...new Set(researchLog.map((e) => e.kind))].map((kind) => ({ kind, slug: `${kind}/` })),
  ],
};

const listOf = (items: string[]) =>
  items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items.at(-1)}` : (items[0] ?? "");

const checks = runs.reduce((s, r) => s + r.of, 0);
const passed = runs.reduce((s, r) => s + r.pass, 0);

/** The run explorer's hero panel: totals, and perfect runs per model on the main tasks. */
const hero = {
  runs: runs.length,
  tasks: meta.tasks.length,
  mainTasks: mainTasks.length,
  modelCount,
  /** Preview runs left out for reaching the site or a browser around the preview tool */
  leftOut: meta.leftOut?.previewTool ?? 0,
  /** "Wikipedia, Discourse and GitHub", without a serial comma, as the site's copy writes lists */
  sites: listOf([...new Set(meta.tasks.map((t) => t.site))]),
  siteCount: new Set(meta.tasks.map((t) => t.site)).size,
  /** Tasks whose graded unseen pages the preview tool refuses (#6) */
  heldOutTasks: meta.tasks.filter((t) => (t.heldOut ?? 0) > 0).length,
  checks,
  passedPct: checks ? Math.round((passed / checks) * 100) : 0,
  fixes: researchLog.filter((l) => l.kind === "checker" || l.kind === "harness").length,
  checkerFixes: researchLog.filter((l) => l.kind === "checker").length,
  harnessFixes: researchLog.filter((l) => l.kind === "harness").length,
  /** Perfect runs on the hard tasks (the control tasks left out), snapshot only vs with the preview.
      Null until both conditions have runs. */
  lift: (() => {
    // Only model and task pairs that ran in both conditions, so the two counts share a base
    const both = (r: Run) =>
      ["snap", "prev"].every((c) =>
        mainRuns.some(
          (o) => o.cond === c && o.model === r.model && o.task === r.task && o.exp === r.exp,
        ),
      );
    const controls = new Set(meta.tasks.filter((t) => t.control).map((t) => t.id));
    const hard = mainRuns.filter((r) => !controls.has(r.task) && both(r));
    const of = (cond: string) => hard.filter((r) => r.cond === cond);
    if (!of("snap").length || !of("prev").length) return null;
    const perfect = (cond: string) => of(cond).filter((r) => r.perfect).length;
    // The share of perfect runs in each model and task pair, averaged over the pairs: a pair sampled three
    // times counts once, as a pair run once does. Pooling the runs would lean toward the most sampled models.
    const rate = (picked: Run[][], cond: string) =>
      meanOfMeans(
        picked.flatMap((g) =>
          groupBy(
            g.filter((r) => r.cond === cond),
            (r) => `${r.model} ${r.exp}`,
          ),
        ),
        (r) => (r.perfect ? 1 : 0),
      );
    const all = byTask(hard);
    // 95% interval of the gain in points, resampling the hard tasks (lib/stats.ts)
    const gain = interval(all, (picked) => {
      const s = rate(picked, "snap");
      const p = rate(picked, "prev");
      return s === null || p === null ? null : (p - s) * 100;
    });
    return {
      snapshot: perfect("snap"),
      preview: perfect("prev"),
      /** The rates, averaged per model and task pair */
      snapshotRate: rate(all, "snap") ?? 0,
      previewRate: rate(all, "prev") ?? 0,
      of: of("snap").length,
      previewOf: of("prev").length,
      tasks: new Set(hard.map((r) => r.task)).size,
      gainLow: gain ? Math.round(gain[0]) : null,
      gainHigh: gain ? Math.round(gain[1]) : null,
    };
  })(),
  /** Oracle trials in Harbor: the reference answers, run to validate the tasks */
  validation: meta.validation ?? {
    oracle_trials: 0,
    oracle_passed: 0,
  },
  models: meta.models.map((m) => {
    const own = mainRuns.filter((r) => r.model === m.id);
    const perfect = own.filter((r) => r.perfect).length;
    // Averaged per task and condition, so tasks sampled more often don't count for more
    const rate = meanOfMeans(
      groupBy(own, (r) => `${r.task} ${r.cond} ${r.exp}`),
      (r) => (r.perfect ? 1 : 0),
    );
    return {
      name: m.name,
      perfect,
      runs: own.length,
      pct: rate === null ? 0 : Math.round(rate * 100),
      /** Ran every main task, in either condition: only these compete for the leaderboard's top model */
      allTasks: new Set(own.map((r) => r.task)).size === mainTasks.length,
    };
  }),
};

/** The durability events the tasks actually run, grouped by kind. Each kind lists the task event ids that count as it.
    The first check after load and the typing check (a side-effect guard) aren't durability events. */
const EVENT_KINDS = [
  { icon: "↻", label: "Reload", ids: ["reload"] },
  { icon: "⇣", label: "Scroll", ids: ["scroll", "further"] },
  { icon: "←", label: "Back", ids: ["back"] },
  {
    icon: "⇄",
    label: "In-app navigation",
    ids: ["inAppNav", "inAppNavBack", "nextPage", "deeper"],
  },
  { icon: "§", label: "Contents links", ids: ["contents", "contentsAgain", "contentsSub"] },
  { icon: "↘", label: "Entry from another page", ids: ["entry"], hot: true },
  { icon: "⟳", label: "Re-render", ids: ["rerender"] },
  {
    icon: "▦",
    label: "Unseen pages",
    ids: ["unseen", "unseen2", "otherPage", "commit", "commits", "issue"],
  },
  { icon: "⊕", label: "Loading hidden items", ids: ["loadMore"] },
  { icon: "↺", label: "Doing it again", ids: ["again", "reopen"] },
  { icon: "◷", label: "Live refresh", ids: ["timer"] },
  { icon: "⇅", label: "Sorting a table", ids: ["sort"] },
  { icon: "⌖", label: "Deep link", ids: ["deepLink"] },
];
const usedEvents = new Set(meta.tasks.flatMap((t) => t.events.map(([name]) => name)));
const durability = EVENT_KINDS.filter((k) => k.ids.some((id) => usedEvents.has(id)));

/** Plain names for the events, as the stage cards list them */
const EVENT_NAMES: Record<string, string> = {
  after: "first load",
  typing: "typing in the page",
  entry: "arriving from elsewhere in the site",
  deepLink: "deep link",
  otherPage: "other pages",
  unseen: "other pages",
  unseen2: "other pages",
  reload: "reload",
  scroll: "scroll",
  back: "back",
  inAppNav: "in-app navigation",
  inAppNavBack: "in-app navigation",
  rerender: "re-render",
  timer: "live refresh",
  sort: "sorting",
  further: "scroll",
  nextPage: "in-app navigation",
  deeper: "in-app navigation",
  commit: "other pages",
  commits: "other pages",
  issue: "other pages",
  contents: "contents links",
  contentsAgain: "contents links",
  contentsSub: "contents links",
  subsections: "a longer part of the page",
  loadMore: "loading hidden items",
  reopen: "closing and reopening",
  again: "doing it again",
  filter: "changing a filter",
  living: "other pages",
  notAPerson: "other pages",
  note: "other pages",
  dayBefore: "other pages",
  lists: "other pages",
  numbered: "other pages",
  code: "other pages",
  block: "other pages",
  blanks: "other pages",
  money: "other pages",
  links: "other pages",
  laterVersion: "other pages",
  prefix: "other pages",
  flag: "other pages",
  end: "other pages",
};
/** The three stages, each with the events the tasks actually score in it */
const stages = STAGES.map((s) => {
  const names = [
    ...new Set(s.events.filter((e) => usedEvents.has(e)).map((e) => EVENT_NAMES[e] ?? e)),
  ];
  const labels = names.join(", ");
  return {
    id: s.id,
    name: s.name,
    d: s.d,
    labels: labels.charAt(0).toUpperCase() + labels.slice(1),
  };
});

/** Failure modes with at least one tagged run (flags on passing runs left out) */
const failureModes = meta.modes.filter(
  (m) => m.kind === "fail" && (meta.tags[m.id]?.length ?? 0) > 0,
).length;

const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "Model comparison, Dec 7" -> 2026-12-07: the date a task first ran, for ordering newest first */
const addedOn = (first: string) => {
  const m = first.match(/\b([A-Z][a-z]{2}) (\d{1,2})\b/);
  const month = m ? MONTHS.indexOf(m[1] ?? "") : -1;
  return m && month >= 0
    ? `2026-${String(month + 1).padStart(2, "0")}-${String(m[2]).padStart(2, "0")}`
    : "";
};
const models = [...meta.models].sort((a, b) => rankOf(a) - rankOf(b));
const cell = (own: Run[]) => ({ perfect: own.filter((r) => r.perfect).length, runs: own.length });

/** One page per task (/explorer/tasks/<id>/): the spec, how each model did in each condition, and each event's pass rate */
const taskPages = meta.tasks
  .map((t) => {
    const own = runs.filter((r) => r.task === t.id);
    const perfect = own.filter((r) => r.perfect).length;
    const added = addedOn(t.first);
    // Averaged per model and condition, so the models sampled more often don't count for more
    const rate = meanOfMeans(
      groupBy(own, (r) => `${r.model} ${r.cond} ${r.exp}`),
      (r) => (r.perfect ? 1 : 0),
    );
    return {
      ...t,
      added,
      addedLabel: added ? dayLabel.format(new Date(`${added}T00:00:00Z`)) : "",
      runs: own.length,
      perfect,
      pct: rate === null ? 0 : Math.round(rate * 100),
      // Only the models that ran the task
      models: models
        .map((m) => ({
          name: m.name,
          snap: cell(own.filter((r) => r.model === m.id && r.cond === "snap")),
          prev: cell(own.filter((r) => r.model === m.id && r.cond === "prev")),
        }))
        .filter((m) => m.snap.runs || m.prev.runs),
      events: t.events.map(([name, label]) => {
        const scored = own.filter((r) => r.ev[name] && r.ev[name][0] !== null);
        const ok = scored.filter((r) => r.ev[name]?.[0]).length;
        return { name, label, passed: ok, scored: scored.length, pct: pct(ok, scored.length) };
      }),
    };
  })
  .sort((a, b) => b.added.localeCompare(a.added) || a.title.localeCompare(b.title));

/** The leaderboard hero's three cards: the best model, what the preview adds, and the hardest task, all on the main tasks */
const leaderboard = (() => {
  // A partial run (a few reported tasks, say) can't top the board on a handful of runs
  const byModel = hero.models
    .filter((m) => m.runs && m.allTasks)
    .sort((a, b) => b.pct - a.pct || b.perfect - a.perfect);
  const hardest =
    [...taskPages].filter((t) => t.exp === mainExp && t.runs).sort((a, b) => a.pct - b.pct)[0] ??
    null;
  const lift = hero.lift && {
    snapshot: Math.round(hero.lift.snapshotRate * 100),
    preview: Math.round(hero.lift.previewRate * 100),
    of: hero.lift.of,
    previewOf: hero.lift.previewOf,
    tasks: hero.lift.tasks,
    gainLow: hero.lift.gainLow,
    gainHigh: hero.lift.gainHigh,
  };
  return { top: byModel[0] ?? null, runnerUp: byModel[1] ?? null, lift, hardest };
})();

/** The landing page's current state: findings so far, each number counted from the run data */
const findings = (() => {
  /** How many runs had this event scored, and how many failed it */
  const event = (...names: string[]) => {
    const scored = runs.flatMap((r) => names.map((n) => r.ev[n]).filter((v) => v && v[0] !== null));
    return { failed: scored.filter((v) => !v?.[0]).length, scored: scored.length };
  };
  /** Each model's share of perfect runs per condition, and the preview's gain in points. Only models that ran
      in both conditions, on the tasks they ran in both, each task averaged first so repeat samples count once. */
  const gains = models
    .filter((m) =>
      ["snap", "prev"].every((c) => mainRuns.some((r) => r.model === m.id && r.cond === c)),
    )
    .map((m) => {
      const mine = mainRuns.filter((r) => r.model === m.id);
      const both = (r: Run) =>
        ["snap", "prev"].every((c) =>
          mine.some((o) => o.cond === c && o.task === r.task && o.exp === r.exp),
        );
      const rate = (cond: string) => {
        const own = mine.filter((r) => r.cond === cond && both(r));
        const v = meanOfMeans(
          groupBy(own, (r) => `${r.task} ${r.exp}`),
          (r) => (r.perfect ? 1 : 0),
        );
        return v === null ? 0 : Math.round(v * 100);
      };
      return { name: m.name, snapshot: rate("snap"), preview: rate("prev") };
    })
    .map((g) => ({ ...g, gain: g.preview - g.snapshot }))
    .sort((a, b) => b.gain - a.gain);
  return {
    /** Runs that failed on scope: the hand-tagged ones, plus untagged runs (the open-weight models') that worked
        on the first load but never loaded when the user arrived from elsewhere in the site */
    scope: new Set([
      ...(meta.tags.scope ?? []),
      ...runs.filter((r) => r.ev.after?.[0] === true && r.ev.entry?.[0] === false).map((r) => r.id),
    ]).size,
    rerender: event("rerender"),
    inAppNav: event("inAppNav", "inAppNavBack", "nextPage", "deeper"),
    /** Models whose perfect rate rose with the preview */
    helped: gains.filter((g) => g.gain > 0).length,
    mostGain: gains[0] ?? null,
    leastGain: gains.at(-1) ?? null,
    /** Every model, in the site's model order, for the dumbbell chart */
    gains: [...gains].sort(
      (a, b) =>
        models.findIndex((m) => m.name === a.name) - models.findIndex((m) => m.name === b.name),
    ),
    /** Tasks per site, most first, for the task-set tile */
    sites: [...new Set(meta.tasks.map((t) => t.site))]
      .map((site) => ({ site, tasks: meta.tasks.filter((t) => t.site === site).length }))
      .sort((a, b) => b.tasks - a.tasks),
    /** Entries that rest on one sample: no task and condition has a second run (#10) */
    oneSample: models.filter((m) => {
      const own = runs.filter((r) => r.model === m.id);
      return (
        own.length > 0 &&
        groupBy(own, (r) => `${r.task} ${r.cond} ${r.exp}`).every((g) => g.length === 1)
      );
    }).length,
    entries: models.length,
    /** The first model run here through two agents (#11): each agent's share of perfect runs on the hard tasks with
        the preview, and its 95% range. Null until a model has two entries */
    agentPair: (() => {
      const second = models.find((m) => m.base);
      const first = second && models.find((m) => m.id === second.base);
      if (!first || !second) return null;
      const controls = new Set(meta.tasks.filter((t) => t.control).map((t) => t.id));
      const side = (m: Meta["models"][number], agent: string) => {
        const own = mainRuns.filter(
          (r) => r.model === m.id && r.cond === "prev" && !controls.has(r.task),
        );
        const rate = meanOfMeans(byTask(own), (r) => (r.perfect ? 1 : 0));
        const ci = perfectInterval(own);
        return {
          agent,
          pct: rate === null ? 0 : Math.round(rate * 100),
          low: ci ? Math.round(ci[0] * 100) : null,
          high: ci ? Math.round(ci[1] * 100) : null,
        };
      };
      return {
        model: first.name,
        models: new Set(models.filter((m) => m.base).map((m) => m.base)).size,
        sides: [
          side(first, first.agent ?? "first agent"),
          side(second, second.agentName ?? "second agent"),
        ],
      };
    })(),
    /** Model vendors: the OpenRouter prefix (z-ai/glm-5.4 -> z-ai), else the id's first word (claude-opus-5-5 -> claude) */
    families: new Set(
      meta.models.map((m) => (m.full.includes("/") ? m.full.split("/")[0] : m.full.split("-")[0])),
    ).size,
  };
})();

/** The third gate: what the runs changed outside their edit (harness/side-effects.mjs). A flag, never part of the score.
    Shares are over perfect runs, so they read as "of the edits that worked, how many left the rest alone" */
const sideEffects = (() => {
  const of = (own: Run[]) => {
    const perfect = own.filter((r) => r.perfect && r.side !== null);
    const clean = perfect.filter((r) => r.side === 0).length;
    return { checked: perfect.length, clean, flagged: perfect.length - clean };
  };
  const all = of(runs);
  return {
    ...all,
    /** Every checked run, perfect or not */
    runs: runs.filter((r) => r.side !== null).length,
    runsFlagged: runs.filter((r) => r.side).length,
    models: models
      .map((m) => ({ name: m.name, ...of(runs.filter((r) => r.model === m.id)) }))
      .filter((m) => m.checked)
      // Rounded down, so a model with a flag never reads 100%
      .map((m) => ({ ...m, pct: Math.floor((m.clean / m.checked) * 100) })),
  };
})();

/** The task sets shown apart from the main tasks: each model's perfect runs per condition */
const otherSets = Object.entries(meta.exps)
  .filter(([id]) => id !== mainExp)
  .map(([id, e]) => {
    const own = runs.filter((r) => r.exp === id);
    const ran = new Set(own.map((r) => r.model));
    return {
      id,
      modelCount: countModels(meta.models.filter((m) => ran.has(m.id))),
      name: e.name,
      tasks: meta.tasks.filter((t) => t.exp === id).length,
      models: models
        .map((m) => {
          const of = (cond: string) => {
            const c = cell(own.filter((r) => r.model === m.id && r.cond === cond));
            return { ...c, pct: pct(c.perfect, c.runs) };
          };
          return { name: m.name, snap: of("snap"), prev: of("prev") };
        })
        .filter((m) => m.snap.runs || m.prev.runs),
    };
  });

/** The overview's answer to its own question, "Can AI edit a page it doesn't own?". The models split in two at the widest
    gap between neighbours in their main-task rates, so the split comes from the data and moves with it.
    Rates are averaged per model and task. Control tasks are left out */
const answer = (() => {
  const controls = new Set(meta.tasks.filter((t) => t.control).map((t) => t.id));
  const ranked = meta.models
    .map((m) => ({ m, pct: hero.models.find((x) => x.name === m.name)?.pct ?? 0 }))
    .sort((a, b) => b.pct - a.pct);
  const gapAfter = (i: number) => (ranked[i]?.pct ?? 0) - (ranked[i + 1]?.pct ?? 0);
  const cut = ranked
    .slice(0, -1)
    .reduce((best, _, i) => (gapAfter(i) > gapAfter(best) ? i : best), 0);
  /** A model's second agent counts as the same model, so it isn't weighted twice */
  const baseOf = Object.fromEntries(meta.models.map((m) => [m.id, m.base ?? m.id]));
  const perPair = (own: Run[], ok: (r: Run) => boolean) =>
    Math.round(
      (meanOfMeans(
        groupBy(own, (r) => `${baseOf[r.model] ?? r.model} ${r.task}`),
        (r) => (ok(r) ? 1 : 0),
      ) ?? 0) * 100,
    );
  const side = (entries: Meta["models"]) => {
    const ids = new Set(entries.map((m) => m.id));
    const own = runs.filter((r) => ids.has(r.model) && !controls.has(r.task));
    const main = own.filter((r) => r.exp === mainExp);
    const tested = own.filter((r) => r.cond === "prev");
    const ran = new Set(tested.map((r) => r.task));
    const solved = new Set(tested.filter((r) => r.perfect).map((r) => r.task));
    const failed = tested.filter((r) => !r.perfect);
    // Edits that were right on first load, on the main tasks that then change the page
    const worked = main.filter(
      (r) =>
        r.cond === "prev" && stageResult(r, "works") !== false && stageResult(r, "holds") !== null,
    );
    return {
      count: countModels(entries),
      names: listOf(entries.map((m) => m.name)),
      snapshot: perPair(
        main.filter((r) => r.cond === "snap"),
        (r) => r.perfect,
      ),
      preview: perPair(
        main.filter((r) => r.cond === "prev"),
        (r) => r.perfect,
      ),
      tasks: ran.size,
      unsolved: ran.size - solved.size,
      held: perPair(worked, (r) => stageResult(r, "holds") === true),
      failed: failed.length,
      failedReach: failed.filter((r) => firstFailed(r) === "reaches").length,
    };
  };
  const top = ranked.slice(0, cut + 1).map((x) => x.m);
  const rest = ranked.slice(cut + 1).map((x) => x.m);
  const agents = new Set(top.map((m) => m.agent));
  return {
    top: side(top),
    rest: side(rest),
    mainTasks: mainTasks.filter((t) => !controls.has(t.id)).length,
    /** Models of the lower group that ran in the same agent as the upper one: they show the gap isn't the agent alone */
    sameAgent: rest
      .filter((m) => agents.has(m.agent))
      .map((m) => ({ name: m.name, preview: side([m]).preview })),
  };
})();

/** Main-task cells (a model, a task and a condition) with more than one run, and how many of them had perfect and
    imperfect runs side by side: how much a single run can mislead */
const variance = (() => {
  const cells = groupBy(mainRuns, (r) => `${r.model} ${r.task} ${r.cond}`).filter(
    (g) => g.length > 1,
  );
  return {
    cells: cells.length,
    mixed: cells.filter((g) => new Set(g.map((r) => r.perfect)).size > 1).length,
  };
})();

/** The lowest and highest median of tool calls per run, over every model and condition */
const toolCalls = (() => {
  const medians = groupBy(runs, (r) => `${r.model} ${r.cond}`).map((g) => {
    const calls = g.map((r) => r.tools ?? 0).sort((a, b) => a - b);
    return calls[Math.floor((calls.length - 1) / 2)] ?? 0;
  });
  return { low: Math.min(...medians), high: Math.max(...medians) };
})();

export default {
  answer,
  variance,
  toolCalls,
  otherSets,
  stages,
  sideEffects,
  findings,
  durability,
  failureModes,
  explorer,
  hero,
  log,
  stats: [
    [runs.length, "runs"],
    [meta.tasks.length, "tasks"],
    [modelCount, "models"],
    [runs.reduce((s, r) => s + r.of, 0), "event checks"],
    [
      researchLog.filter((l) => l.kind === "checker" || l.kind === "harness").length,
      "checker and harness fixes",
    ],
  ],
  taskRuns: Object.fromEntries(
    meta.tasks.map((t) => [t.id, runs.filter((r) => r.task === t.id).length]),
  ),
  modeCounts: Object.fromEntries(meta.modes.map((m) => [m.id, (meta.tags[m.id] ?? []).length])),
  taskPages,
  leaderboard,
};
