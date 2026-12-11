// Trimmed DOM snapshots given to the models.
import { readFileSync, writeFileSync } from 'node:fs';
import { launch, sleep } from '../v0/compare/cdp.mjs';
const prune = readFileSync(new URL('../v0/compare/prune.js', import.meta.url), 'utf8');
const b = await launch({ port: 9420 });
const save = async (n) => { const s = await b.evaluate(prune); writeFileSync(new URL(`snapshots/${n}.html`, import.meta.url), s); console.log(n, s.length); };
try {
  await b.goto('https://meta.discourse.org/t/discouragement-of-the-first-time-discourse-admin/391379', 3000);
  await b.evaluate('(async () => { scrollBy(0, 2400); await new Promise(r => setTimeout(r, 1500)); })()');
  await save('discourse-thread-mid');
  await b.goto('https://en.wikipedia.org/wiki/List_of_tallest_buildings', 2500);
  await save('wikipedia-tallest-buildings');
} finally { await b.close(); }
