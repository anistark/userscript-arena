import { readFileSync, writeFileSync } from 'node:fs';
import { launch } from '../v0/compare/cdp.mjs';
const prune = readFileSync(new URL('../v0/compare/prune.js', import.meta.url), 'utf8');
const b = await launch();
try {
  await b.goto('https://meta.discourse.org/t/why-isnt-discourse-more-frequently-recommended-as-a-community-platform/221040', 3500);
  await b.evaluate('(async () => { scrollBy(0, 2400); await new Promise(r => setTimeout(r, 1800)); })()');
  const s = await b.evaluate(prune); writeFileSync(new URL('snapshots/discourse-221040-mid.html', import.meta.url), s); console.log(s.length, (s.match(/id="post_\d+"/g) || []).join(' '), (s.match(/topic-owner/g) || []).length);
} finally { await b.close(); }
