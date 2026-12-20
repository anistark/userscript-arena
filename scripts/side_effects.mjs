// Runs the side-effects check (harness/side-effects.mjs) on answers that were scored before the verifier had it (#9).
// No model runs and no scoring: it only loads each task's page with the stored answer and compares.
//
//   node scripts/side_effects.mjs [--jobs 6] [--only task,task] [--perfect] [--limit 100] [--again | --flagged]
//
// Reads the published runs (site/src/_data/runs.json) and their answers in jobs/, and writes one entry per run to
// experiments/side-effects/runs.json. Runs already there are skipped, so the same command resumes after a stop, and
// --again checks them anew, or --flagged only the ones with side effects (after a fix to the check). `just site-data` reads that file for runs whose own verifier output has no result.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, SEND_LIMIT } from '../harness/lib/cdp.mjs';
import { allowanceOf, sideEffects } from '../harness/side-effects.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(root, 'experiments/side-effects/runs.json');
const av = process.argv.slice(2);
const opt = (name, fallback) => (av.includes(`--${name}`) ? av[av.indexOf(`--${name}`) + 1] : fallback);
const read = (f) => JSON.parse(readFileSync(f, 'utf8'));
const jobs = +opt('jobs', 6);
const only = new Set(opt('only', '').split(',').filter(Boolean));
const ITEMS = 5;
const STALE = 20 * 60e3; // look at what the reference changes again after this long, since pages change through the day

const done = existsSync(OUT) ? read(OUT) : {};
const save = () => {
  mkdirSync(dirname(OUT), { recursive: true });
  const rows = Object.entries(done).sort(([a], [b]) => (a < b ? -1 : 1));
  writeFileSync(OUT, `{\n${rows.map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`);
};

process.setMaxListeners(4 * jobs); // each open browser adds an exit handler

const perTask = new Map();
for (const r of read(join(root, 'site/src/_data/runs.json'))) {
  if (!r.submitted || (only.size && !only.has(r.task)) || (av.includes('--perfect') && !r.perfect)) continue;
  if (av.includes('--flagged') ? !done[r.id]?.count : done[r.id]?.checked && !av.includes('--again')) continue;
  const [job, trial] = r.id.split('--');
  const answer = join(root, 'jobs', job, trial, 'artifacts/app/answer.json');
  if (!existsSync(answer)) continue;
  if (!perTask.has(r.task)) perTask.set(r.task, []);
  perTask.get(r.task).push({ ...r, answer });
}
// One task after another in turn, so no site gets all the browsers at once
let queue = [];
for (let i = 0; [...perTask.values()].some((rs) => i < rs.length); i++) for (const rs of perTask.values()) if (rs[i]) queue.push(rs[i]);
queue = queue.slice(0, +opt('limit', queue.length));

// Browsers kept open between answers, with cookies and storage wiped: starting Chrome a few thousand times overloads a
// laptop. Only the HTTP cache carries over. One that failed (a frozen page, a lost connection) is closed, not reused
const idle = [];
const browsers = {
  open: async () => idle.pop() ?? launch({ sendLimit: SEND_LIMIT }),
  done: async (b, ok) => {
    try {
      if (!ok) throw new Error('not reusable');
      const origin = await b.evaluate('location.origin');
      await b.goto('about:blank', 0);
      await b.send('Network.clearBrowserCookies');
      await b.send('Storage.clearDataForOrigin', { origin, storageTypes: 'all' });
      // A tab the script opened would outlive its answer
      if ((await b.pages()).length > 1) throw new Error('extra tabs');
      idle.push(b);
    } catch {
      await b.close();
    }
  },
};

const allowances = new Map();
const allowanceFor = (task) => {
  const a = allowances.get(task);
  if (a && Date.now() - a.at < STALE) return a;
  const tests = join(root, 'datasets/userscript-arena-snapshot', task, 'tests');
  const cfg = read(join(tests, 'task.json'));
  const entry = { at: Date.now(), cfg, allow: allowanceOf(cfg, read(join(tests, 'reference.json')), browsers) };
  entry.allow.catch(() => allowances.delete(task)); // let the next run try again
  allowances.set(task, entry);
  return entry;
};

console.log(`${queue.length} answers to check, ${jobs} at once`);
const total = queue.length;
let n = 0;
let flagged = 0;
const worker = async () => {
  for (let r = queue.shift(); r; r = queue.shift()) {
    let out;
    try {
      const { cfg, allow } = allowanceFor(r.task);
      out = await sideEffects(cfg, read(r.answer), await allow, browsers);
    } catch (e) {
      out = { checked: false, why: e.message.split('\n')[0] };
    }
    done[r.id] = out.checked ? { ...out, items: out.items.slice(0, ITEMS) } : out;
    n++;
    if (out.count) flagged++;
    if (out.count || !out.checked)
      console.log(`[${n}/${total}] ${r.task} ${r.model} ${r.cond} ${r.perfect ? 'perfect' : 'not perfect'}: ${out.checked ? `${out.count} ${JSON.stringify(out.kinds)} e.g. ${JSON.stringify(out.items[0])}` : `not checked: ${out.why}`}`);
    if (n % 25 === 0) { save(); console.log(`[${n}/${total}] ${flagged} flagged`); }
  }
};
await Promise.all(Array.from({ length: jobs }, worker));
await Promise.all(idle.map((b) => b.close()));
save();
console.log(`done: ${n} checked, ${flagged} flagged -> ${OUT.replace(`${root}/`, '')}`);
