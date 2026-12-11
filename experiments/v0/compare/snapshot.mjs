// Capture trimmed DOM snapshots of each V0 page state into snapshots/.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { launch, sleep } from './cdp.mjs';

const here = new URL('.', import.meta.url).pathname;
const prune = readFileSync(here + 'prune.js', 'utf8');
mkdirSync(here + 'snapshots', { recursive: true });
const b = await launch({ port: 9333 });
const save = async (name) => { const s = await b.evaluate(prune); writeFileSync(here + `snapshots/${name}.html`, s); console.log(name, s.length); };
try {
  await b.goto('https://en.wikipedia.org/wiki/Web_browser');
  await save('wikipedia-web-browser');
  await b.goto('https://meta.discourse.org/t/discouragement-of-the-first-time-discourse-admin/391379', 3000);
  await b.evaluate(`(async () => { scrollBy(0, 2400); await new Promise(r => setTimeout(r, 1500)); })()`);
  await save('discourse-thread-mid');
  await b.evaluate(`(async () => { for (let i = 0; i < 120; i++) { scrollBy(0, 1500); await new Promise(r => setTimeout(r, 200)); if (innerHeight + scrollY >= document.documentElement.scrollHeight - 5 && document.querySelector('.more-topics__container')) break; } await new Promise(r => setTimeout(r, 1000)); })()`);
  await save('discourse-thread-bottom');
  await b.goto('https://github.com/greasemonkey/greasemonkey', 2500);
  await save('github-repo-home');
} finally { await b.close(); }
