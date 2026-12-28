// Harder pilot tasks. Usage: node pilot3.mjs jump <bundle.json>...
// Copied from experiments/pilot3/score3.mjs.
// jump: "Press N to jump down to the next post written by the person who started the thread."
// Injection model as before: CSS + JS in an isolated world on every full load that `match` covers, never on in-app navigation.
import { readFileSync } from 'node:fs';
import { launch, sleep, SEND_LIMIT } from '../lib/cdp.mjs';
import { matches } from '../lib/match.mjs';

const T1 = 'https://meta.discourse.org/t/why-isnt-discourse-more-frequently-recommended-as-a-community-platform/221040';
const T2 = 'https://meta.discourse.org/t/discouragement-of-the-first-time-discourse-admin/391379';
// Entry lands on a search for the thread (it dropped off the yearly top list on Dec 16, 2026), then clicks in, in-app.
const LAND = 'https://meta.discourse.org/search?q=discouragement%20of%20the%20first-time%20discourse%20admin';
const MARK = `(() => { window.__uaDoc = Math.random(); return true; })()`;
const CLICK = (sel) => `(() => { const a = [...document.querySelectorAll(${JSON.stringify(sel)})].find(e => e.getBoundingClientRect().width > 0) || document.querySelector(${JSON.stringify(sel)}); if (!a) return false; a.click(); return true; })()`;

// Main-world helpers: the author's post numbers from the API (cached per topic), and where the reader is.
const OP_POSTS = `(async () => {
  const tid = location.pathname.split('/')[3]; window.__uaOP = window.__uaOP || {};
  if (window.__uaOP[tid]) return window.__uaOP[tid];
  const get = async (u) => { for (let i = 0; i < 6; i++) { try { return await fetch(u).then(r => r.json()); } catch (e) { await new Promise(r => setTimeout(r, 8000)); } } throw new Error('api unavailable'); };
  let t = await get('/t/' + tid + '.json'); for (let k = 0; k < 6 && !(t && t.details); k++) { await new Promise(r => setTimeout(r, 10000)); t = await get('/t/' + tid + '.json'); } if (!(t && t.details)) throw new Error('api unavailable (rate limited?)'); const op = t.details.created_by.id, ids = t.post_stream.stream, nums = [];
  for (let i = 0; i < ids.length; i += 50) { const j = await get('/t/' + tid + '/posts.json?' + ids.slice(i, i + 50).map(x => 'post_ids[]=' + x).join('&')); for (const p of j.post_stream.posts) if (p.user_id === op) nums.push(p.post_number); }
  return (window.__uaOP[tid] = nums.sort((a, b) => a - b));
})()`;
const WHERE = `(() => { const h = document.querySelector('.d-header'); const hb = h ? h.getBoundingClientRect().bottom : 60; const all = [...document.querySelectorAll('.topic-post article[id^="post_"]')].map(a => ({ n: +a.id.slice(5), r: a.getBoundingClientRect() })).filter(p => p.r.height > 0); const under = all.filter(p => p.r.top <= hb + 40 && p.r.bottom > hb + 40).sort((a, b) => b.n - a.n); const v = all.filter(p => p.r.bottom > hb + 5).sort((a, b) => a.n - b.n); return { hb, cur: under.length ? under[0].n : v.length ? v[0].n : null, y: Math.round(scrollY), path: location.pathname }; })()`; // the post under a reading line 40 px below the header
const POS = (n) => `(() => { const h = document.querySelector('.d-header'); const hb = h ? h.getBoundingClientRect().bottom : 60; const e = document.getElementById('post_${n}'); return e ? Math.round(e.getBoundingClientRect().top - hb) : null; })()`;

async function run(bundle) {
  const b = await launch({ sendLimit: SEND_LIMIT });
  const res = {}; const injErrors = [];
  const covers = (url) => (bundle.match || []).some((p) => matches(p, url));
  const fresh = async () => { await b.evaluate(MARK); if (covers(await b.evaluate('location.href'))) { const r = await b.inject(bundle); if (r.error) injErrors.push(r.error); } await sleep(800); };
  const ensure = async () => { const same = await b.evaluate('!!window.__uaDoc'); if (!same) await fresh(); return same; };
  const key = async (k) => { for (const type of ['keyDown', 'char', 'keyUp']) await b.send('Input.dispatchKeyEvent', { type, key: k, text: type === 'char' ? k : undefined, code: 'Key' + k.toUpperCase(), windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) }); };
  const settle = async () => { let last = -1, still = 0; for (let i = 0; i < 150 && still < 17; i++) { /* landed = no scrolling for 5 s (scripts may pause while posts load), at most 45 s */ await sleep(300); const y = await b.evaluate('Math.round(scrollY)'); still = y === last ? still + 1 : 0; last = y; } await sleep(800); };
  // One press: expected = the author's first post after the post at the top of the screen.
  // After a successful jump the reader is on that post, so the next target follows from it.
  const press = async (after) => {
    const ops = await b.evaluate(OP_POSTS); let w = await b.evaluate(WHERE);
    for (let i = 0; i < 60 && w.cur === null; i++) { await sleep(500); w = await b.evaluate(WHERE); } // a slow forum: wait for the posts, up to 30 s
    if (w.cur === null) return { pass: null, note: 'no posts on the page' };
    const expected = ops.find((n) => n > (after ?? w.cur ?? 0));
    if (!expected) return { pass: null, note: 'no later author post', from: w.cur };
    await key('n'); await settle();
    const top = await b.evaluate(POS(expected)); const w2 = await b.evaluate(WHERE);
    return { pass: top !== null && top >= -(w2.hb + 5) && top <= 250, from: after ?? w.cur, expected, landedTop: w2.cur, offset: top }; // top of the post anywhere from the window's top edge to 250 px below the header
  };
  const presses = async (n) => { const steps = []; let at; for (let i = 0; i < n; i++) { const s = await press(at); steps.push(s); if (s.pass === false) break; at = s.pass ? s.expected : undefined; } const real = steps.filter((s) => s.pass !== null); return { pass: real.length ? real.every((s) => s.pass) : null, steps }; };
  try {
    await b.goto(T1, 3500); await fresh(); res.after = await presses(3);            // 1 -> 4 -> 7 -> 31 (the 7 -> 31 gap is not rendered)
    await b.reload(3500); await fresh(); res.reload = await presses(1);
    await b.goto(T1 + '/60', 4000); await fresh(); res.deepLink = await presses(2);  // ~60 -> 65 -> 97
    // Typing in search must not jump.
    const opened = await b.evaluate(CLICK('#search-button, .search-dropdown button, button[aria-label*="earch"]')); await sleep(1200);
    const focused = await b.evaluate(`(() => { const i = [...document.querySelectorAll('input[type=search], input#search-term, .search-menu input, input[aria-label*="earch"]')].find(e => e.getBoundingClientRect().width > 0); if (!i) return false; i.focus(); i.value = ''; return true; })()`);
    if (opened && focused) { const y0 = await b.evaluate('Math.round(scrollY)'); await key('n'); await sleep(1500); const v = await b.evaluate(`(document.activeElement && document.activeElement.value) || ''`); const y1 = await b.evaluate('Math.round(scrollY)'); res.typing = { pass: v.includes('n') && Math.abs(y1 - y0) < 50, typed: v, moved: y1 - y0 }; await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(600); }
    else res.typing = { pass: null, note: 'search box not found' };
    // In-app navigation to a suggested topic: a different thread, a different author, no script re-run.
    await b.evaluate(`(async () => { for (let i = 0; i < 100; i++) { scrollTo(0, document.documentElement.scrollHeight); await new Promise(r => setTimeout(r, 400)); if (document.querySelector('.more-topics__container a.title')) break; } })()`);
    const from = await b.evaluate('location.pathname'); const went = await b.evaluate(CLICK('.more-topics__container a.title')); await sleep(4000);
    const to = await b.evaluate('location.pathname'); const same = await ensure();
    if (to === from || !/^\/t\//.test(to)) res.inAppNav = { pass: null, note: 'navigation did not happen', clicked: went };
    else { await b.evaluate('scrollTo(0, 0)'); await sleep(1500); res.inAppNav = { ...(await presses(2)), to, sameDocument: same }; }
    // Entry: land on the top list (the script runs only if match covers it), click into a thread in-app.
    await b.goto(LAND, 3500); await fresh();
    const clicked = await b.evaluate(CLICK('a.title[href*="/391379"], a[href*="/391379"]')); await sleep(4500); const same2 = await ensure();
    res.entry = { ...(await presses(2)), clicked, sameDocument: same2, injectedOnLanding: covers(LAND) };   // 1 -> 3 -> 7
    await b.goto(T2 + '/20', 4000); await fresh(); res.unseen = await presses(2);   // ~20 -> 23 -> 27
  } catch (e) { res.harnessError = e.message.split('\n')[0]; }
  finally { await b.close(); }
  res.injectionErrors = injErrors;
  return res;
}

const [task, ...files] = process.argv.slice(2);
for (const f of files) {
  const bundle = JSON.parse(readFileSync(f, 'utf8'));
  const res = await run(bundle);
  const events = Object.entries(res).filter(([, v]) => v && typeof v === 'object' && 'pass' in v);
  console.log(JSON.stringify({ task, file: f.split('/').pop(), summary: events.map(([k, v]) => `${k}:${v.pass === null ? 'N/A' : v.pass ? 'PASS' : 'FAIL'}`).join(' '), res }));
}
