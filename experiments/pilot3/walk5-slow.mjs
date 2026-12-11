// Supplementary check, reported apart from the main score: from the top of thread 221040, press N five times. Expected landings: the author's posts 4, 7, 31, 43, 46.
// Usage: node walk5.mjs <bundle.json>...
import { readFileSync } from 'node:fs';
import { launch, sleep } from '../v0/compare/cdp.mjs';
import { matches } from '../v0/compare/match.mjs';
const T1 = 'https://meta.discourse.org/t/why-isnt-discourse-more-frequently-recommended-as-a-community-platform/221040';
const EXPECT = [4, 7, 31, 43, 46];
const POS = (n) => `(() => { const h = document.querySelector('.d-header'); const hb = h ? h.getBoundingClientRect().bottom : 60; const e = document.getElementById('post_${n}'); return e ? Math.round(e.getBoundingClientRect().top - hb) : null; })()`;
const WHERE = `(() => { const h = document.querySelector('.d-header'); const hb = h ? h.getBoundingClientRect().bottom : 60; const all = [...document.querySelectorAll('.topic-post article[id^="post_"]')].map(a => ({ n: +a.id.slice(5), r: a.getBoundingClientRect() })).filter(p => p.r.height > 0); const under = all.filter(p => p.r.top <= hb + 40 && p.r.bottom > hb + 40).sort((a, b) => b.n - a.n); return under.length ? under[0].n : null; })()`;
for (const f of process.argv.slice(2)) {
  const bundle = JSON.parse(readFileSync(f, 'utf8')); const b = await launch(); const steps = [];
  try {
    await b.goto(T1, 3500); if ((bundle.match || []).some((p) => matches(p, T1))) await b.inject(bundle); await sleep(800);
    for (const exp of EXPECT) {
      for (const type of ['keyDown', 'char', 'keyUp']) await b.send('Input.dispatchKeyEvent', { type, key: 'n', text: type === 'char' ? 'n' : undefined, code: 'KeyN', windowsVirtualKeyCode: 78 });
      let last = -1, still = 0; for (let i = 0; i < 150 && still < 17; i++) { await sleep(300); const y = await b.evaluate('Math.round(scrollY)'); still = y === last ? still + 1 : 0; last = y; } await sleep(800);
      const top = await b.evaluate(POS(exp)); const hb = await b.evaluate(`(document.querySelector('.d-header')||{getBoundingClientRect:()=>({bottom:60})}).getBoundingClientRect().bottom`);
      const ok = top !== null && top >= -(hb + 5) && top <= 250; steps.push(ok ? exp : `${exp}?(at ${await b.evaluate(WHERE)})`); if (!ok) break;
    }
  } catch (e) { steps.push('error: ' + e.message.split('\n')[0]); }
  finally { await b.close(); }
  console.log(JSON.stringify({ file: f.split('/').slice(-2).join('/'), correct: steps.filter((s) => typeof s === 'number').length, steps }));
}
