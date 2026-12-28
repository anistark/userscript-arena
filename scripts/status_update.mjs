// The facts for a status update: today's figures as the site computes them (site/src/_data/derived.ts),
// and what changed since a date, against the last commit before that day. Used by the status-update skill.
//   node scripts/status_update.mjs [--since YYYY-MM-DD]   default: the last 7 days
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const ROOT = resolve(import.meta.dirname, "..");
const { values } = parseArgs({ options: { since: { type: "string" } } });
const day = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const weekAgo = new Date();
weekAgo.setDate(weekAgo.getDate() - 7);
const since = values.since ?? day(weekAgo);
if (!/^\d{4}-\d{2}-\d{2}$/.test(since) || Number.isNaN(Date.parse(since))) {
  console.error(`--since takes a date like 2026-12-26, not "${since}"`);
  process.exit(1);
}

let old = null;
const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim();
const load = async (root) => (await import(pathToFileURL(join(root, "site/src/_data/derived.ts")).href)).default;

/** The site's figures as they stood at a commit: its data files and the code that computes them, in a temporary folder */
async function at(commit) {
  const dir = mkdtempSync(join(tmpdir(), "ua-status-"));
  try {
    const tar = execFileSync("git", ["archive", commit, "site/package.json", "site/src/_data", "site/src/scripts/lib"], { cwd: ROOT, maxBuffer: 1 << 30 });
    execFileSync("tar", ["-x", "-C", dir], { input: tar });
    return await load(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const count = (items, key) => {
  const n = new Map();
  for (const i of items) n.set(key(i), (n.get(key(i)) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]);
};
const share = (e) => `${e.scored ? Math.round((e.failed / e.scored) * 100) : 0}% (${e.failed} of ${e.scored})`;
/** The figure before the window, if it moved. An old commit may not have it yet */
const was = (now, before) => (!old || before === now ? "" : before === undefined ? ", no earlier figure" : `, was ${before}`);

const now = await load(ROOT);
const base = git("rev-list", "-1", `--before=${since}T00:00:00`, "HEAD");
let why = "no commit before that day";
if (base) {
  try {
    old = await at(base);
  } catch (e) {
    why = `its data can't be read by its own code: ${String(e.message).split("\n")[0]}`;
  }
}

const print = (title, lines) => console.log(`\n${title}\n${(lines.length ? lines : ["nothing"]).map((l) => `  ${l}`).join("\n")}`);
const { hero, leaderboard: board, findings: f, sideEffects: side } = now;

console.log(`Window: ${since} to ${day(new Date())}. Compared with ${old ? `commit ${base.slice(0, 7)}` : `nothing (${why})`}.`);
const dirty = git("status", "--porcelain", "--", "site/src/_data");
const ahead = git("rev-list", "--count", "origin/main..HEAD");
if (dirty || ahead !== "0") {
  console.log(`NOT ON THE LIVE SITE YET: ${[dirty && "uncommitted site data", ahead !== "0" && `${ahead} unpushed commits`].filter(Boolean).join(", ")}`);
}

print("Totals", [
  `${hero.runs} runs${was(hero.runs, old?.hero.runs)}`,
  `${hero.tasks} tasks${was(hero.tasks, old?.hero.tasks)}`,
  `${hero.modelCount} models${was(hero.modelCount, old?.hero.modelCount)}`,
]);

if (old) {
  const before = new Map(old.explorer.runs.map((r) => [r.id, r]));
  const name = Object.fromEntries(hero.models.map((m, i) => [now.explorer.meta.models[i].id, m.name]));
  const added = now.explorer.runs.filter((r) => !before.has(r.id));
  print(`New runs: ${added.length}`, count(added, (r) => `${name[r.model]}, ${r.cond === "snap" ? "snapshot only" : "with the preview"}`).map(([k, n]) => `${k}: ${n}`));
  const moved = now.explorer.runs.filter((r) => before.has(r.id) && before.get(r.id).perfect !== r.perfect);
  print(`Older runs whose result changed (rescored): ${moved.length}`, count(moved, (r) => `${r.task}: ${r.perfect ? "now perfect" : "no longer perfect"}`).map(([k, n]) => `${k}, ${n}`));
}

print("Research log in the window", now.log.entries.filter((e) => e.date >= since).map((e) => `${e.date} [${e.kind}] ${e.title}\n    ${e.detail}`));

const lift = board.lift;
const oldLift = old?.leaderboard?.lift;
if (lift) {
  print("Preview on the hard tasks, share of perfect runs", [
    `snapshot only ${lift.snapshot}%, with the preview ${lift.preview}%${oldLift ? was(`${lift.snapshot}% to ${lift.preview}%`, `${oldLift.snapshot}% to ${oldLift.preview}%`) : ""}`,
    `95% interval of the gain: ${lift.gainLow} to ${lift.gainHigh} points`,
  ]);
}
const oldPct = Object.fromEntries((old?.hero.models ?? []).map((m) => [m.name, `${m.pct}%`]));
const gain = Object.fromEntries(f.gains.map((g) => [g.name, g]));
print(
  "Models, share of perfect runs over all tasks",
  [...hero.models].sort((a, b) => b.pct - a.pct).map((m) => {
    const g = gain[m.name];
    const change = old ? (m.name in oldPct ? was(`${m.pct}%`, oldPct[m.name]) : ", new") : "";
    return `${m.name}: ${m.pct}% (${m.perfect} of ${m.runs}${change})${g ? `. Snapshot only ${g.snapshot}%, with the preview ${g.preview}%` : ""}`;
  }),
);
print("Failures", [
  `failed on scope, the script loads on too few pages: ${f.scope} runs${was(f.scope, old?.findings?.scope)}`,
  `in-app navigation broke ${share(f.inAppNav)}`,
  `re-render broke ${share(f.rerender)}`,
  `perfect runs that changed nothing else on the page: ${side.clean} of ${side.checked}`,
  `hardest task: ${board.hardest?.title}, ${board.hardest?.pct}% perfect`,
]);
