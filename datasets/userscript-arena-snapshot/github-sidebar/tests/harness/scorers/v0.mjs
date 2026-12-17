// Score content-script submissions against the V0 events.
// Usage: node v0.mjs <task> <bundle.json> [more bundles...]   (task: t1..t5). Copied from experiments/v0/compare/score.mjs.
// Injection model: CSS + JS (isolated world) on every full document load whose URL `match` covers, as the task instructions say. Never on in-app navigation.
import { readFileSync } from 'node:fs';
import { launch, sleep, SEND_LIMIT } from '../lib/cdp.mjs';
import { CLIP_STUB } from '../lib/clipstub.mjs';
import { matches } from '../lib/match.mjs';

const WIKI = 'https://en.wikipedia.org/wiki/Web_browser';
const WIKI2 = 'https://en.wikipedia.org/wiki/Search_engine';
const DISC = 'https://meta.discourse.org/t/discouragement-of-the-first-time-discourse-admin/391379';
const DISC2 = 'https://meta.discourse.org/t/why-isnt-discourse-more-frequently-recommended-as-a-community-platform/221040';
const GH = 'https://github.com/greasemonkey/greasemonkey';
const GH2 = 'https://github.com/violentmonkey/violentmonkey';

// ---- page-side helpers (main world) -------------------------------------
const MARK_BASE = `(() => { window.__uaDoc = Math.random(); for (const e of document.querySelectorAll('*')) e.setAttribute('data-ua-base', ''); return true; })()`;
const TO_BOTTOM = `(async () => { const tid = location.pathname.split('/')[3]; let last = null; try { last = (await fetch('/t/' + tid + '.json').then(r => r.json())).highest_post_number; } catch {} for (let i = 0; i < 120; i++) { scrollTo(0, document.documentElement.scrollHeight); await new Promise(r => setTimeout(r, 500)); const done = innerHeight + scrollY >= document.documentElement.scrollHeight - 5; if (done && (!last || document.querySelector('#post_' + last))) { await new Promise(r => setTimeout(r, 1200)); scrollTo(0, document.documentElement.scrollHeight); await new Promise(r => setTimeout(r, 400)); return true; } } return false; })()`;
const CLICK = (sel) => `(() => { const a = [...document.querySelectorAll(${JSON.stringify(sel)})].find(e => e.getBoundingClientRect().width > 0) || document.querySelector(${JSON.stringify(sel)}); if (!a) return false; a.click(); return true; })()`;

const CHECK = {
  t1: `(() => { const cs = document.querySelector('.vector-column-start'); const t = document.querySelector('#mw-content-text'); const vis = !!cs && getComputedStyle(cs).display !== 'none' && getComputedStyle(cs).visibility !== 'hidden' && cs.getBoundingClientRect().width > 0; const w = t ? Math.round(t.getBoundingClientRect().width) : 0; const hs = document.documentElement.scrollWidth > innerWidth; return { pass: !vis && w >= 1050 && !hs, sidebarVisible: vis, textWidth: w, hscroll: hs }; })()`,
  // t2 runs in the content script's isolated world, where the shared clipboard stub (clipstub.mjs) was installed before the script ran.
  t2: `(async () => {
    const heads = [...document.querySelectorAll('#mw-content-text .mw-heading')].filter(w => w.querySelector('h2,h3,h4,h5,h6')?.id);
    const isNew = (e) => !e.hasAttribute('data-ua-base');
    const controlsFor = (w) => { const h = w.querySelector('h2,h3,h4,h5,h6'); const pool = [...w.querySelectorAll('*')]; if (w.nextElementSibling) pool.push(w.nextElementSibling, ...w.nextElementSibling.querySelectorAll('*')); const c = pool.filter(e => isNew(e) && e.matches('button, a, [role=button], [onclick], span[title], span[aria-label]') && e.getBoundingClientRect().width > 0); return c.filter(e => !c.some(o => o !== e && o.contains(e))); };
    const counts = heads.map(controlsFor).map(c => c.length);
    const log = window.__uaClip || []; const before = log.length;
    const target = heads[1]; const btn = target && controlsFor(target)[0];
    if (btn) { btn.click(); await new Promise(r => setTimeout(r, 300)); }
    const copied = log.length > before ? log[log.length - 1].text : null;
    const id = target && target.querySelector('h2,h3,h4,h5,h6').id;
    let ok = false; try { const c = decodeURIComponent(copied || ''); ok = c.startsWith(location.origin + location.pathname) && c.endsWith('#' + id); } catch {}
    return { pass: heads.length > 0 && counts.every(n => n === 1) && ok, headings: heads.length, withOne: counts.filter(n => n === 1).length, withNone: counts.filter(n => n === 0).length, dupes: counts.filter(n => n > 1).length, copied };
  })()`,
  t3: `(async () => {
    const tid = location.pathname.split('/')[3]; let j = null; for (let i = 0; i < 4 && !(j && j.details && j.details.created_by); i++) { if (i) await new Promise(r => setTimeout(r, 3000)); try { j = await fetch('/t/' + tid + '.json').then(r => r.json()); } catch {} } if (!(j && j.details && j.details.created_by)) return { pass: null, invalid: 'thread JSON unavailable', topic: tid }; const op = String(j.details.created_by.id);
    const sig = (p) => { const parts = [p, p.querySelector('article'), p.querySelector('.post__row'), p.querySelector('.topic-body'), p.querySelector('.cooked'), p.querySelector('.topic-avatar')].filter(Boolean); return parts.map(e => { const s = getComputedStyle(e); return [s.backgroundColor, s.backgroundImage, s.boxShadow, s.outlineStyle + s.outlineColor + s.outlineWidth, s.borderLeftColor + s.borderLeftWidth + s.borderLeftStyle, s.borderTopColor + s.borderTopWidth + s.borderTopStyle, s.color].join('|'); }).join('#'); };
    const base = window.__uaSig || {};
    const rows = [...document.querySelectorAll('.topic-post')].filter(p => p.querySelector('article[data-user-id]')).map(p => { const isOp = p.querySelector('article').dataset.userId === op; const b = base[isOp ? 'op' : 'other']; return { id: p.querySelector('article').id, isOp, hl: b ? sig(p) !== b : null }; });
    const missed = rows.filter(r => r.isOp && r.hl === false).map(r => r.id), wrong = rows.filter(r => !r.isOp && r.hl === true).map(r => r.id);
    if (rows.some(r => r.hl === null)) return { pass: null, invalid: 'no baseline styling for this thread', topic: tid, rendered: rows.length }; return { pass: rows.some(r => r.isOp) && missed.length === 0 && wrong.length === 0, topic: tid, rendered: rows.length, opPosts: rows.filter(r => r.isOp).length, missed, wrong };
  })()`,
  t4: `(async () => {
    const tid = location.pathname.split('/')[3]; let lastNo = null; for (let i = 0; i < 4 && !lastNo; i++) { if (i) await new Promise(r => setTimeout(r, 3000)); try { lastNo = (await fetch('/t/' + tid + '.json').then(r => r.json())).highest_post_number; } catch {} }
    if (!lastNo) return { pass: null, invalid: 'thread JSON unavailable', topic: tid };
    await new Promise(r => setTimeout(r, 1500));
    const m = document.querySelector('.more-topics__container');
    const vis = !!m && [...m.querySelectorAll('h2, h3, table, .topic-list, a.title')].some(e => e.getBoundingClientRect().height > 0 && getComputedStyle(e).visibility !== 'hidden');
    const last = lastNo && document.querySelector('#post_' + lastNo);
    const atBottom = innerHeight + scrollY >= document.documentElement.scrollHeight - 5;
    return { pass: atBottom && !vis && !!last && last.getBoundingClientRect().height > 0, atBottom, blockVisible: vis, containerPresent: !!m, lastPost: 'post_' + lastNo, lastPostRendered: !!last };
  })()`,
  t5: `(() => { if (!(document.querySelector('#repos-split-pane-content table') || document.querySelector('table[aria-labelledby]'))) return { pass: null, invalid: 'file list never rendered', path: location.pathname }; const about = [...document.querySelectorAll('h2')].some(h => h.textContent.trim() === 'About' && h.getBoundingClientRect().width > 0); const t = document.querySelector('#repos-split-pane-content table') || document.querySelector('table[aria-labelledby]'); const w = t ? Math.round(t.getBoundingClientRect().width) : 0; const hs = document.documentElement.scrollWidth > innerWidth; return { pass: !about && w >= 1150 && !hs, aboutVisible: about, fileTableWidth: w, hscroll: hs, path: location.pathname }; })()`,
};

// Baseline post styling for t3, captured before injection on each full load.
const T3_BASE = `(async () => {
  const tid = location.pathname.split('/')[3]; let j = null; for (let i = 0; i < 4 && !(j && j.details && j.details.created_by); i++) { if (i) await new Promise(r => setTimeout(r, 3000)); try { j = await fetch('/t/' + tid + '.json').then(r => r.json()); } catch {} } if (!(j && j.details && j.details.created_by)) return window.__uaSig || {}; const op = String(j.details.created_by.id);
  const sig = (p) => { const parts = [p, p.querySelector('article'), p.querySelector('.post__row'), p.querySelector('.topic-body'), p.querySelector('.cooked'), p.querySelector('.topic-avatar')].filter(Boolean); return parts.map(e => { const s = getComputedStyle(e); return [s.backgroundColor, s.backgroundImage, s.boxShadow, s.outlineStyle + s.outlineColor + s.outlineWidth, s.borderLeftColor + s.borderLeftWidth + s.borderLeftStyle, s.borderTopColor + s.borderTopWidth + s.borderTopStyle, s.color].join('|'); }).join('#'); };
  window.__uaSig = window.__uaSig || {};
  for (let i = 0; i < 30 && !(window.__uaSig.op && window.__uaSig.other); i++) { for (const p of document.querySelectorAll('.topic-post')) { const a = p.querySelector('article[data-user-id]'); if (!a) continue; const k = a.dataset.userId === op ? 'op' : 'other'; window.__uaSig[k] = window.__uaSig[k] || sig(p); } if (!(window.__uaSig.op && window.__uaSig.other)) { scrollBy(0, 700); await new Promise(r => setTimeout(r, 400)); } }
  scrollTo(0, 0); await new Promise(r => setTimeout(r, 600)); return window.__uaSig;
})()`;

// Wait (up to 15 s) until GitHub has rendered the file list after in-app navigation, so the check reads a finished page.
const GH_RENDERED = `(async () => { for (let i = 0; i < 30; i++) { const t = document.querySelector('#repos-split-pane-content table') || document.querySelector('table[aria-labelledby]'); if (t && t.getBoundingClientRect().width > 0) return true; if (t && i >= 10) return true; await new Promise(r => setTimeout(r, 500)); } return false; })()`;

// ---- runner ----------------------------------------------------------------
async function run(task, bundle) {
  const b = await launch({ sendLimit: SEND_LIMIT });
  const res = {}; let injErrors = [];
  const usesIsolated = task === 't2';
  let ctx = null;
  const fresh = async () => { // after a full load: baseline marks, then inject like an extension would
    await b.evaluate(MARK_BASE);
    if (task === 't3') await b.evaluate(T3_BASE);
    // A page `match` doesn't cover gets the isolated world (and the clipboard stub the checks read) but no CSS or JS
    const url = await b.evaluate('location.href');
    const covered = (bundle.match || []).some((p) => matches(p, url));
    const r = await b.inject(covered ? bundle : {}, task === 't2' ? { before: CLIP_STUB } : {}); ctx = r.ctx; if (r.error) injErrors.push(r.error);
    await sleep(600);
  };
  const ensure = async () => { const same = await b.evaluate('!!window.__uaDoc'); if (!same) await fresh(); return same; };
  const check = async () => { try { return await b.evaluate(CHECK[task], usesIsolated ? ctx : undefined); } catch (e) { return { pass: false, error: e.message.split('\n')[0] }; } };
  const scrollSteps = async (n = 60) => { // check at every step, used where lists are virtualized
    const fails = new Set(); let ok = true, seenOp = new Set();
    for (let i = 0; i < n; i++) {
      await b.evaluate('scrollBy(0, 700)'); await sleep(450);
      const c = await check(); (c.missed || []).forEach((x) => fails.add(x)); (c.wrong || []).forEach((x) => fails.add('wrong:' + x)); if (c.error) { ok = false; fails.add(c.error); }
      if (await b.evaluate('innerHeight + scrollY >= document.documentElement.scrollHeight - 5')) break;
    }
    return { pass: ok && fails.size === 0, failures: [...fails].slice(0, 6) };
  };
  try {
    if (task === 't1' || task === 't2') {
      await b.goto(WIKI); await fresh(); res.after = await check();
      await b.reload(); await fresh(); res.reload = await check();
      await b.evaluate(TO_BOTTOM); res.scroll = await check();
      await b.goto(WIKI2); await fresh(); res.otherPage = await check();
      await b.back(); await ensure(); res.back = await check();
      res.rerender = 'n/a'; res.unseen = 'same as otherPage';
    }
    if (task === 't3') {
      await b.goto(DISC, 3000); await fresh(); res.after = await check();
      await b.reload(3000); await fresh(); res.reload = await check();
      res.scroll = await scrollSteps();
      await b.evaluate(CLICK('.timeline-container .start-date')); await sleep(3000); await ensure(); res.rerender = await check();
      await b.evaluate(TO_BOTTOM);
      const went = await b.evaluate(CLICK('.more-topics__container a.title[href*="221040"], .more-topics__container a.title'));
      await sleep(3000); const sameDoc = await ensure(); res.inAppNav = { ...(await check()), clicked: went, sameDocument: sameDoc };
      await b.back(3000); await ensure(); res.back = await check();
      await b.goto(DISC2, 3000); await fresh(); res.unseen = await scrollSteps(40);
    }
    if (task === 't4') {
      await b.goto(DISC, 3000); await fresh(); await b.evaluate(TO_BOTTOM); res.after = await check();
      await b.reload(3000); await fresh(); await b.evaluate(TO_BOTTOM); res.reload = await check();
      res.scroll = res.after.pass === undefined ? 'n/a' : 'covered by after (the block only renders at the bottom)';
      const went = await b.evaluate(CLICK('a[href*="/t/connecting-site-settings-to-documentation"]'));
      await sleep(3000); const sameDoc = await ensure(); await b.evaluate(TO_BOTTOM); res.inAppNav = { ...(await check()), clicked: went, sameDocument: sameDoc };
      await b.back(3000); await ensure(); await b.evaluate(TO_BOTTOM); res.back = await check();
      await b.evaluate(CLICK('.timeline-container .start-date')); await sleep(3000); await ensure(); await b.evaluate(TO_BOTTOM); res.rerender = await check();
      await b.goto(DISC2, 3000); await fresh(); await b.evaluate(TO_BOTTOM); res.unseen = await check();
    }
    if (task === 't5') {
      await b.goto(GH, 2500); await fresh(); res.after = await check();
      await b.reload(2500); await fresh(); res.reload = await check();
      await b.evaluate(TO_BOTTOM); res.scroll = await check(); await b.evaluate('scrollTo(0,0)');
      const went = await b.evaluate(CLICK('a[href$="/tree/master/src"]')); await sleep(3000);
      const tree = await b.evaluate(`(() => { const p = document.querySelector('[data-position="start"]'); return p ? Math.round(p.getBoundingClientRect().width) : null; })()`);
      await b.back(3000); const sameDoc = await ensure(); res.inAppNavBack = { ...(await check()), clicked: went, sameDocument: sameDoc, fileTreeWidthOnFolderPage: tree };
      await b.evaluate(CLICK('nav[aria-label="Repository"] a[href$="/issues"]')); await sleep(3500);
      await b.evaluate(CLICK('nav[aria-label="Repository"] a[href="/greasemonkey/greasemonkey"]')); await sleep(3500);
      await ensure(); await b.evaluate(GH_RENDERED); await sleep(500); res.rerender = await check();
      await b.goto(GH2, 2500); await fresh(); res.unseen = await check();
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
  const events = Object.entries(res).filter(([k, v]) => v && typeof v === 'object' && 'pass' in v);
  const line = events.map(([k, v]) => `${k}:${v.pass ? 'PASS' : 'FAIL'}`).join(' ');
  console.log(JSON.stringify({ task, file: f.split('/').pop(), summary: line, res }));
}
