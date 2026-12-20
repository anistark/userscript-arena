// Harbor verifier for a Userscript Arena task. Runs the task's scorer on the submitted bundle and writes the rewards.
// Usage: node verify.mjs [--config task.json] [--answer /app/answer.json] [--out /logs/verifier]
//
// task.json: { "id", "scorer": "v0" | "pilot2" | "pilot3" | "module", "scorerTask", "entry": bool, "events": ["after", ...],
//              "page": the task's page, "mayChange": [CSS selectors the side-effects check allows] }
// reference.json beside it is the task's reference answer, which tells the side-effects check what the task itself changes.
// Writes to --out:
//   reward.json   numbers only, as Harbor requires:
//                   reward             1 if every applicable event passed (the durable edit rate counts these), else 0
//                   event_share        share of applicable events passed (the dense reward)
//                   events_passed, events_applicable, harness_error, and event.<name> = 1 or 0 per applicable event
//                   side_effect        1 if the answer changed the rest of the page, 0 if not, absent if that couldn't be checked.
//                                      A flag only: it never changes the reward (harness/side-effects.mjs)
//   details.json  the scorer's full output, why any event counted as failed, and what else on the page the answer changed
//   answer.json   a copy of what was scored
// Events the harness couldn't run fairly come back as pass: null. They're dropped, never counted as passes.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FROZEN } from './lib/cdp.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const args = { config: join(here, '..', 'task.json'), answer: '/app/answer.json', out: '/logs/verifier' };
const av = process.argv.slice(2);
for (let i = 0; i < av.length; i += 2) args[av[i].replace(/^--/, '')] = av[i + 1];

const cfg = JSON.parse(readFileSync(args.config, 'utf8'));
mkdirSync(args.out, { recursive: true });
const details = { task: cfg.id, answer: args.answer, problems: [] };

// The last JSON object a scorer printed on stdout
const runScorer = (file, task) => {
  const r = spawnSync(process.execPath, [join(here, 'scorers', file), task, args.answer], { encoding: 'utf8', maxBuffer: 64 << 20 });
  const line = (r.stdout || '').trim().split('\n').reverse().find((l) => l.startsWith('{'));
  if (!line) {
    details.problems.push(`${file} printed no result (exit ${r.status}): ${(r.stderr || '').trim().slice(-400)}`);
    return null;
  }
  return JSON.parse(line);
};

const runSideEffects = () => {
  const reference = join(dirname(args.config), 'reference.json');
  if (!cfg.page || !existsSync(reference)) return { checked: false, why: 'The task has no page or reference answer to compare with' };
  const r = spawnSync(process.execPath, [join(here, 'side-effects.mjs'), '--config', args.config, '--answer', args.answer, '--reference', reference], { encoding: 'utf8', maxBuffer: 64 << 20, timeout: 300000 });
  const line = (r.stdout || '').trim().split('\n').reverse().find((l) => l.startsWith('{'));
  return line ? JSON.parse(line) : { checked: false, why: `The check printed no result (${r.signal || `exit ${r.status}`})` };
};

let res = {};
let bundleOk = false;
if (!existsSync(args.answer)) details.problems.push('No answer was submitted.');
else {
  try {
    const b = JSON.parse(readFileSync(args.answer, 'utf8'));
    if (!Array.isArray(b.match) || typeof (b.css ?? '') !== 'string' || typeof (b.js ?? '') !== 'string')
      details.problems.push('The answer must be a JSON object with "match" (array), "css" and "js" (strings).');
    else bundleOk = true;
    copyFileSync(args.answer, join(args.out, 'answer.json'));
  } catch (e) {
    details.problems.push(`The answer is not valid JSON: ${e.message}`);
  }
}

if (bundleOk) {
  const main = runScorer(`${cfg.scorer}.mjs`, cfg.scorerTask);
  res = main?.res ?? {};
  details.summary = main?.summary;
  if (cfg.entry) {
    const entry = runScorer('v0-entry.mjs', cfg.scorerTask);
    if (entry) res.entry = entry;
  }
}
// A script that froze the page fails the events it never reached. That is the script's fault, not the harness's.
if (res.harnessError?.startsWith(FROZEN)) {
  res.pageFrozen = res.harnessError;
  delete res.harnessError;
  details.problems.push(`${res.pageFrozen}, so the events after it failed.`);
  for (const name of cfg.events) if (!res[name]) res[name] = { pass: false, why: res.pageFrozen };
}
details.res = res;

// Did it leave the rest of the page alone? A frozen page has nothing to compare.
if (bundleOk) details.sideEffects = res.pageFrozen ? { checked: false, why: res.pageFrozen } : runSideEffects();
const side = details.sideEffects;

const rewards = {};
let passed = 0;
let applicable = 0;
for (const name of cfg.events) {
  const v = res[name];
  if (v && v.pass === null) continue; // not applicable on this run
  applicable++;
  const ok = !!v && v.pass === true;
  if (ok) passed++;
  else if (bundleOk && !v) details.problems.push(`Event ${name} has no result.`);
  rewards[`event.${name}`] = ok ? 1 : 0;
}
const harnessError = res.harnessError ? 1 : 0;
if (res.harnessError) details.problems.push(`Harness error: ${res.harnessError}`);
const reward = {
  reward: applicable > 0 && passed === applicable ? 1 : 0,
  event_share: applicable ? passed / applicable : 0,
  events_passed: passed,
  events_applicable: applicable,
  harness_error: harnessError,
  ...(side?.checked ? { side_effect: side.count ? 1 : 0 } : {}),
  ...rewards,
};
writeFileSync(join(args.out, 'details.json'), `${JSON.stringify(details, null, 2)}\n`);
writeFileSync(join(args.out, 'reward.json'), `${JSON.stringify(reward, null, 2)}\n`);
console.log(`${cfg.id}: ${passed}/${applicable} events passed, reward ${reward.reward}`);
for (const p of details.problems) console.log(`  ${p}`);
if (side && !side.checked) console.log(`  Side effects not checked: ${side.why}`);
else if (side?.count) console.log(`  Side effects: ${side.count} other elements changed (${Object.entries(side.kinds).map(([k, n]) => `${n} ${k}`).join(', ')})`);
