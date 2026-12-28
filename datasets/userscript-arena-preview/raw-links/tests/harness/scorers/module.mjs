// Score bundles on a task whose checks live in its own module (tasks/<id>/check.mjs, copied to harness/checks/<id>.mjs).
// The module exports a default async (t) => {...} that runs the events (see lib/runner.mjs), and optionally `baseline`,
// an expression run on every full load before injection, and `pageCopies = true` to record the page's own copies too.
// Usage: node module.mjs <task-id> <bundle.json>...
import { existsSync, readFileSync } from 'node:fs';
import { runTask } from '../lib/runner.mjs';

const [task, ...files] = process.argv.slice(2);
// In a built task the check sits in harness/checks/. Run from the repo, it is read from tasks/<id>/.
const built = new URL(`../checks/${task}.mjs`, import.meta.url);
const { default: check, baseline, pageCopies } = await import(existsSync(built) ? built : new URL(`../../tasks/${task}/check.mjs`, import.meta.url));
for (const f of files) {
  const bundle = JSON.parse(readFileSync(f, 'utf8'));
  const res = await runTask(check, bundle, { baseline, pageCopies });
  const events = Object.entries(res).filter(([, v]) => v && typeof v === 'object' && 'pass' in v);
  console.log(JSON.stringify({ task, file: f.split('/').pop(), summary: events.map(([k, v]) => `${k}:${v.pass === null ? 'N/A' : v.pass ? 'PASS' : 'FAIL'}`).join(' '), res }));
}
