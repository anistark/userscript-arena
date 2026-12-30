// Score content-script bundles on the two pilot tasks.
// Copied from experiments/pilot2/score2.mjs.
// Usage: node pilot2.mjs <dates|sticky> <bundle.json>...
// Injection model as in v0/compare: CSS + JS (isolated world) on every full document load whose URL `match` covers. Never on in-app navigation.
import { readFileSync } from 'node:fs';
import { launch, sleep, SEND_LIMIT } from '../lib/cdp.mjs';
import { matches } from '../lib/match.mjs';

const DISC = 'https://meta.discourse.org/t/discouragement-of-the-first-time-discourse-admin/391379';
const DISC2 = 'https://meta.discourse.org/t/why-isnt-discourse-more-frequently-recommended-as-a-community-platform/221040';
// Entry lands on a search for the thread (it dropped off the yearly top list on Dec 16, 2026), then clicks in, in-app.
const DISC_LAND = 'https://meta.discourse.org/search?q=discouragement%20of%20the%20first-time%20discourse%20admin';
const TALL = 'https://en.wikipedia.org/wiki/List_of_tallest_buildings';
const PEAKS = 'https://en.wikipedia.org/wiki/List_of_highest_mountains_on_Earth';
const F1 = "https://en.wikipedia.org/wiki/List_of_Formula_One_World_Drivers%27_Champions";
const OSCARS = 'https://en.wikipedia.org/wiki/List_of_Academy_Award-winning_films';

const MARK = `(() => { window.__uaDoc = Math.random(); return true; })()`;
const TO_BOTTOM = `(async () => { const tid = location.pathname.split('/')[3]; let last = null; try { last = (await fetch('/t/' + tid + '.json').then(r => r.json())).highest_post_number; } catch {} for (let i = 0; i < 120; i++) { scrollTo(0, document.documentElement.scrollHeight); await new Promise(r => setTimeout(r, 500)); const done = innerHeight + scrollY >= document.documentElement.scrollHeight - 5; if (done && (!last || document.querySelector('#post_' + last))) { await new Promise(r => setTimeout(r, 1200)); return true; } } return false; })()`;
const CLICK = (sel) => `(() => { const a = [...document.querySelectorAll(${JSON.stringify(sel)})].find(e => e.getBoundingClientRect().width > 0) || document.querySelector(${JSON.stringify(sel)}); if (!a) return false; a.click(); return true; })()`;

// ---- checks (main world) ---------------------------------------------------
// dates: every rendered post's date area reads exactly YYYY-MM-DD HH:MM in local time. Ground truth: created_at from the posts API.
const CHECK_DATES = `(async () => {
  const tid = location.pathname.split('/')[3];
  if (!/^\\d+$/.test(tid || '')) return { pass: false, error: 'not on a topic', url: location.href };
  const rows = [...document.querySelectorAll('.topic-post article[data-post-id]')].filter(a => a.querySelector('.topic-meta-data'));
  if (!rows.length) return { pass: null, rendered: 0 }; // nothing to check right now
  window.__uaCreated = window.__uaCreated || {};
  const need = rows.map(a => a.dataset.postId).filter(id => !window.__uaCreated[id]);
  if (need.length) { let j; try { j = await fetch('/t/' + tid + '/posts.json?' + need.map(i => 'post_ids[]=' + i).join('&')).then(r => r.json()); } catch (e) { return { pass: null, error: 'api unavailable (rate limited?)' }; } for (const p of j.post_stream.posts) window.__uaCreated[p.id] = p.created_at; }
  // Visible text as a reader sees it: skips hidden elements and includes CSS ::before/::after content.
  const pseudo = (el, which) => { const c = getComputedStyle(el, which).content; if (!c || c === 'none' || c === 'normal') return ''; let out = '', m; const re = /"((?:[^"\\\\]|\\\\.)*)"|'((?:[^'\\\\]|\\\\.)*)'|attr\\(\\s*([\\w-]+)\\s*\\)/g; while ((m = re.exec(c))) out += m[1] ?? m[2] ?? (el.getAttribute(m[3]) || ''); return out; };
  const shows = (cs) => parseFloat(cs.fontSize) > 0; /* text drawn at zero size is invisible */
  const vis = (el) => { const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') return ''; const ps = (w) => shows(getComputedStyle(el, w)) ? pseudo(el, w) : ''; let t = ps('::before'); for (const k of el.childNodes) t += k.nodeType === 3 ? (shows(cs) ? k.textContent : '') : k.nodeType === 1 ? vis(k) : ''; return t + ps('::after'); };
  const pad = (n) => String(n).padStart(2, '0');
  const fmt = (iso) => { const d = new Date(iso); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const bad = [];
  for (const a of rows) { const want = fmt(window.__uaCreated[a.dataset.postId]); const d = a.querySelector('.post-info.post-date'); const got = d ? vis(d).replace(/\\s+/g, ' ').trim() : '(date block missing)'; if (got !== want) bad.push({ post: a.id, got, want }); }
  return { pass: bad.length === 0, rendered: rows.length, wrong: bad.length, sample: bad.slice(0, 2) };
})()`;

// sticky: for every long table, its heading rows stay readable at the top of the viewport mid-table, in order and aligned with their columns, and are gone once the table has scrolled past.
const CHECK_STICKY = `(async () => {
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  const tables = [...document.querySelectorAll('#mw-content-text table.wikitable')].filter(t => t.getBoundingClientRect().height > 1500);
  const res = [];
  const headingAt = (cell, ymax) => { const own = cell.closest('table'); const r = cell.getBoundingClientRect(); const cx = r.left + Math.min(r.width / 2, 12); const want = cell.textContent.replace(/\\s+/g, ' ').trim(); if (cx < 0 || cx > innerWidth || !want) return null; for (let y = 1; y < ymax; y += 3) { const e = document.elementFromPoint(cx, y); const th = e && e.closest('th'); const tt = th && th.closest('table'); if (tt && tt !== own && (tables.includes(tt) || (tt.matches('#mw-content-text table.wikitable') && [...tt.rows].some(row => [...row.cells].some(c => c.tagName === 'TD'))))) continue; /* skip other real tables (they have data cells), never a header-only copy of this table's headings */ if (th && th.textContent.replace(/\\s+/g, ' ').trim() === want) return y; } return -1; };
  for (const t of tables) {
    const hdr = []; for (const row of t.rows) { if (row.cells.length && [...row.cells].every(c => c.tagName === 'TH')) hdr.push(row); else break; }
    if (!hdr.length) continue;
    const top = t.getBoundingClientRect().top + scrollY, H = t.offsetHeight;
    const hH = hdr.reduce((s, r) => s + r.getBoundingClientRect().height, 0);
    scrollTo(0, top + H * 0.5); await wait(300);
    const rows = hdr.map((r) => { const ys = [...r.cells].slice(0, 6).map(c => headingAt(c, hH + 80)).filter(y => y !== null); return { found: ys.filter(y => y >= 0).length, of: ys.length, ys }; });
    const order = rows.every((r, i) => i === 0 || Math.min(...r.ys.filter(y => y >= 0)) >= Math.max(...rows[i - 1].ys.filter(y => y >= 0)) - 3);
    const mid = rows.every(r => r.of > 0 && r.found === r.of) && order;
    scrollTo(0, top + H + 300); await wait(300);
    const after = hdr.flatMap(r => [...r.cells].slice(0, 3)).map(c => headingAt(c, 80)).filter(y => y !== null);
    const nextOnTop = [...document.querySelectorAll('#mw-content-text table')].some(o => { if (o === t || ![...o.rows].some(row => [...row.cells].some(c => c.tagName === 'TD'))) return false; const r = o.getBoundingClientRect(); return r.top < 80 && r.bottom > 80; }); /* another long table now fills the top band: its own headings may legitimately show there, even if they repeat this table's names */
    const gone = nextOnTop ? true : after.every(y => y === -1);
    scrollTo(0, Math.max(0, t.getBoundingClientRect().top + scrollY - 200)); await wait(300);
    const body0 = [...t.rows].slice(hdr.length).find(r => r.getBoundingClientRect().height > 0); /* the page can have empty rows, which don't show and can sort to the top */ const inPlace = !!body0 && Math.abs(hdr[hdr.length - 1].getBoundingClientRect().bottom - body0.getBoundingClientRect().top) < 3;
    res.push({ rows: t.rows.length, headRows: hdr.length, midVisible: mid, order, goneAfter: gone, inPlaceBefore: inPlace, detail: rows.map(r => r.found + '/' + r.of) });
  }
  scrollTo(0, 0);
  return { pass: res.length > 0 && res.every(r => r.midVisible && r.goneAfter && r.inPlaceBefore), tables: res.length, failing: res.filter(r => !(r.midVisible && r.goneAfter && r.inPlaceBefore)).slice(0, 3) };
})()`;

async function run(task, bundle) {
  const b = await launch({ sendLimit: SEND_LIMIT });
  const res = {}; const injErrors = [];
  const covers = (url) => (bundle.match || []).some((p) => matches(p, url));
  const fresh = async () => { await b.evaluate(MARK); const url = await b.evaluate('location.href'); if (covers(url)) { const r = await b.inject(bundle); if (r.error) injErrors.push(r.error); } await sleep(700); };
  const ensure = async () => { const same = await b.evaluate('!!window.__uaDoc'); if (!same) await fresh(); return same; };
  const check1 = async () => { try { return await b.evaluate(task === 'dates' ? CHECK_DATES : CHECK_STICKY); } catch (e) { return { pass: false, error: e.message.split('\n')[0] }; } };
  const check = async () => { let c = await check1(); for (let i = 0; i < 6 && c.pass === null; i++) { await sleep(c.error ? 10000 : 1000); c = await check1(); } if (c.pass !== false) return c; await sleep(400); const c2 = await check1(); return c2.pass ? { ...c2, transient: true } : c2; }; // a failure must persist 400 ms to count; null = nothing to check
  const scrollSteps = async (n) => { const fails = []; let steps = 0, ok = true; for (let i = 0; i < n; i++) { await b.evaluate('scrollBy(0, 700)'); await sleep(500); const c = await check1(); let cc = c; if (c.pass === false) { await sleep(400); cc = await check1(); } if (cc.pass !== null) steps++; if (cc.pass === false) { ok = false; fails.push(cc.sample || cc.error || cc); } if (await b.evaluate('innerHeight + scrollY >= document.documentElement.scrollHeight - 5')) break; } return { pass: steps ? ok : null, steps, failedSteps: fails.length, sample: fails.slice(0, 2) }; };
  try {
    if (task === 'dates') {
      await b.goto(DISC, 3000); await fresh(); res.after = await check();
      await b.reload(3000); await fresh(); res.reload = await check();
      res.scroll = await scrollSteps(40);
      await b.evaluate('scrollTo(0, 1400)'); await sleep(66000); res.timer = await check();
      await b.evaluate(CLICK('.timeline-container .start-date')); await sleep(3000); await ensure(); res.rerender = await check();
      await b.evaluate(TO_BOTTOM);
      const from = await b.evaluate('location.pathname');
      const went = await b.evaluate(CLICK('.more-topics__container a.title'));
      await sleep(3500); const to = await b.evaluate('location.pathname'); const sameDoc = await ensure();
      if (to === from || !/^\/t\//.test(to)) { res.inAppNav = { pass: null, invalid: 'navigation did not happen', clicked: went }; res.back = { pass: null, invalid: 'no navigation to go back from' }; }
      else { res.inAppNav = { ...(await scrollSteps(6)), clicked: went, sameDocument: sameDoc, to }; await b.back(3500); const backPath = await b.evaluate('location.pathname'); if (!/^\/t\//.test(backPath)) res.back = { pass: null, invalid: 'back did not return to the thread', url: backPath }; else { await ensure(); res.back = { ...(await check()), url: backPath }; } }
      await b.goto(DISC_LAND, 3000); await fresh();
      const clicked = await b.evaluate(CLICK('a.title[href*="/391379"], a[href*="/391379"]'));
      await sleep(4000); const sameDoc2 = await ensure(); res.entry = { ...(await check()), clicked, sameDocument: sameDoc2, injectedOnLanding: covers(DISC_LAND) };
      await b.goto(DISC2, 3000); await fresh(); res.unseen = await scrollSteps(25);
    }
    if (task === 'sticky') {
      await b.goto(TALL, 2500); await fresh(); res.after = await check();
      await b.reload(2500); await fresh(); res.reload = await check();
      const sorted = await b.evaluate(`(() => { const t = [...document.querySelectorAll('#mw-content-text table.wikitable.sortable')][0]; const th = t && [...t.tHead.rows].flatMap(r => [...r.cells]).find(c => c.classList.contains('headerSort') && /height|name|city/i.test(c.textContent)); if (!th) return false; th.click(); return th.textContent.trim().slice(0, 30); })()`);
      await sleep(1500); res.sort = { ...(await check()), sortedBy: sorted };
      await b.goto(PEAKS, 2500); await fresh(); res.otherPage = await check();
      await b.goto(F1, 2500); await fresh(); res.unseen = await check();
      await b.back(2500); await ensure(); res.back = await check();
      await b.goto(OSCARS, 2500); await fresh(); res.unseen2 = await check();
    }
  } catch (e) { res.harnessError = e.message.split('\n')[0]; }
  finally { await b.close(); }
  res.injectionErrors = injErrors;
  return res;
}

const [task, ...files] = process.argv.slice(2);
for (const f of files) {
  const bundle = JSON.parse(readFileSync(f, 'utf8'));
  const res = await run(task, bundle);
  const events = Object.entries(res).filter(([, v]) => v && typeof v === 'object' && 'pass' in v);
  console.log(JSON.stringify({ task, file: f.split('/').pop(), summary: events.map(([k, v]) => `${k}:${v.pass === null ? 'N/A' : v.pass ? 'PASS' : 'FAIL'}`).join(' '), res }));
}
