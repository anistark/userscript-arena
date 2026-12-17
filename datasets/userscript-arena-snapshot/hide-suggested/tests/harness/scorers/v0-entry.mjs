// Entry event: the user lands on another page of the site and browses in-app to the target. The extension injects only if `match` covers the landing URL (Chrome match-pattern rules).
// Usage: node v0-entry.mjs <task> <bundle.json>...   (t3, t4, t5). Copied from experiments/v0/compare/entry.mjs.
import { readFileSync } from 'node:fs';
import { launch, sleep, SEND_LIMIT } from '../lib/cdp.mjs';

import { matches } from '../lib/match.mjs';

// Entry lands on a search for the thread (it dropped off the yearly top list on Dec 16, 2026), then clicks in, in-app.
const SETUP = {
  t3: { land: 'https://meta.discourse.org/search?q=discouragement%20of%20the%20first-time%20discourse%20admin', link: 'a[href*="/391379"]', target: 'https://meta.discourse.org/t/discouragement-of-the-first-time-discourse-admin/391379' },
  t4: { land: 'https://meta.discourse.org/search?q=discouragement%20of%20the%20first-time%20discourse%20admin', link: 'a[href*="/391379"]', target: 'https://meta.discourse.org/t/discouragement-of-the-first-time-discourse-admin/391379' },
  t5: { land: 'https://github.com/greasemonkey', link: 'a[href="/greasemonkey/greasemonkey"]', target: 'https://github.com/greasemonkey/greasemonkey' },
};
const src = readFileSync(new URL('./v0.mjs', import.meta.url), 'utf8'); // reuses the v0 checks
const grab = (name) => { const i = src.indexOf(name + ': `'); const s = src.indexOf('`', i) + 1; return src.slice(s, src.indexOf('`,\n', s)); };
const CHECK = { t3: grab('t3'), t4: grab('t4'), t5: grab('t5') };
const T3_BASE = src.slice(src.indexOf('const T3_BASE = `') + 17, src.indexOf('})()`;', src.indexOf('const T3_BASE')) + 4);
const TO_BOTTOM = src.match(/const TO_BOTTOM = `([^`]*)`/)[1];

const [task, ...files] = process.argv.slice(2);
for (const f of files) {
  const bundle = JSON.parse(readFileSync(f, 'utf8'));
  const cfg = SETUP[task];
  const b = await launch({ port: 9900 + Math.floor(Math.random() * 90), sendLimit: SEND_LIMIT });
  const out = { task, file: f.split('/').pop() };
  try {
    let sig = null;
    if (task === 't3') { await b.goto(cfg.target, 3000); sig = await b.evaluate(T3_BASE); }
    await b.goto(cfg.land, 3000);
    await b.evaluate(`(() => { window.__uaDoc = 1; for (const e of document.querySelectorAll('*')) e.setAttribute('data-ua-base', ''); })()`);
    const injectedOnLanding = (bundle.match || []).some((p) => matches(p, cfg.land));
    if (injectedOnLanding) await b.inject(bundle);
    const clicked = await b.evaluate(`(() => { const a = document.querySelector(${JSON.stringify(cfg.link)}); if (!a) return false; a.click(); return true; })()`);
    await sleep(4000);
    const sameDoc = await b.evaluate('!!window.__uaDoc');
    const url = await b.evaluate('location.href');
    if (!sameDoc && (bundle.match || []).some((p) => matches(p, url))) await b.inject(bundle); // a full load re-injects as usual
    if (task === 't3') await b.evaluate(`window.__uaSig = ${JSON.stringify(sig)}`);
    if (task === 't4') await b.evaluate(TO_BOTTOM);
    await sleep(800);
    const c = await b.evaluate(CHECK[task]);
    Object.assign(out, { pass: c.pass, injectedOnLanding, clicked, sameDocument: sameDoc, url, check: c });
  } catch (e) { out.error = e.message.split('\n')[0]; }
  finally { await b.close(); }
  console.log(JSON.stringify(out));
}
