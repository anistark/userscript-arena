// Take a task's page snapshot: the trimmed DOM the models read (experiments/v0/compare/prune.js), at 1400x900.
// Usage: node scripts/snapshot.mjs <url> <tasks/<id>/snapshot.html> [--scroll px] [--settle ms] [--maxsib n]
// --maxsib: keep up to n same-tag siblings before collapsing the rest (default 8), for pages with many sibling sections
import { readFileSync, writeFileSync } from 'node:fs';
import { launch, sleep } from '../harness/lib/cdp.mjs';

const [url, out, ...rest] = process.argv.slice(2);
const opt = { scroll: 0, settle: 3000, maxsib: 8 };
for (let i = 0; i < rest.length; i += 2) opt[rest[i].replace(/^--/, '')] = Number(rest[i + 1]);
const prune = readFileSync(new URL('../experiments/v0/compare/prune.js', import.meta.url), 'utf8').replace(/MAXSIB = \d+/, `MAXSIB = ${opt.maxsib}`);
const b = await launch();
try {
  await b.goto(url, opt.settle);
  if (opt.scroll) { await b.evaluate(`scrollBy(0, ${opt.scroll})`); await sleep(1800); }
  const html = await b.evaluate(prune);
  writeFileSync(out, html);
  console.log(`${out}: ${html.length} bytes`);
} finally {
  await b.close();
}
