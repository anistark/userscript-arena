// The side-effects check: does an answer leave the rest of the page alone? It runs for every task, whatever its checker (#9).
//
// It loads the task's page, lists every visible element that carries content (text of its own, or an image or a control),
// injects the answer, and lists what is now hidden, removed or reworded. Changes the page makes by itself don't count.
// Neither does anything the task asks for: the same is done with the task's reference answer, and what the reference
// changes is allowed. A task can allow more with CSS selectors (`may_change` in its source.toml).
// What is left is a side effect. It's a flag on the run, not a failed event, and it must show up on two page loads.
//
// It doesn't see elements that only move, change colour or get covered, closed shadow roots, frames, or anything after
// the first load.
//
// Usage: node side-effects.mjs --config task.json --answer answer.json --reference reference.json
// Prints { "checked": true, "count": 2, "kinds": { "hidden": 2 }, "allowed": 17, "items": [{ kind, where, what, text }] },
// or { "checked": false, "why": "..." } when the check couldn't run fairly.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { launch, sleep, SEND_LIMIT } from './lib/cdp.mjs';
import { CLIP_STUB } from './lib/clipstub.mjs';
import { matches } from './lib/match.mjs';

const LOAD_SETTLE = 3500; // after the load event, so late scripts finish their first render
const LOOK_AFTER = 2000; // between two looks, with or without an answer injected in between
const MIN_ELEMENTS = 20; // fewer means the page didn't load: an error page or a rate limit
const KEEP_ITEMS = 20;
const MAX_REVEALS = 8; // places to scroll to when content looks removed

// Runs in the page's own world, which the answer's isolated world can't see. Elements are held by reference, not marked, so
// the page and the answer both run on an untouched DOM. Open shadow roots are included.
const INSTALL = (mayChange) => `(() => {
  const SKIP = /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|LINK|META|TITLE)$/;
  const MEDIA = /^(IMG|SVG|VIDEO|CANVAS|INPUT|TEXTAREA|SELECT|BUTTON)$/i;
  const MAY = ${JSON.stringify(mayChange)};
  const squash = (s) => s.replace(/\\s+/g, ' ').trim();
  const own = (e) => { let s = ''; for (const c of e.childNodes) if (c.nodeType === 3) s += c.nodeValue; return squash(s); };
  const up = (e) => e.parentElement || (e.getRootNode() instanceof ShadowRoot ? e.getRootNode().host : null);
  const all = () => {
    const out = [];
    const walk = (root) => { for (const e of root.querySelectorAll('*')) { if (SKIP.test(e.tagName)) continue; out.push(e); if (e.shadowRoot) walk(e.shadowRoot); } };
    if (document.body) walk(document.body);
    return out;
  };
  // Collapsed to nothing by a clipping ancestor, the usual way to fold something without display: none
  const viewer = () => {
    const memo = new Map();
    const folded = (e) => {
      if (!e || e === document.body || e === document.documentElement) return false;
      if (memo.has(e)) return memo.get(e);
      const r = e.getBoundingClientRect();
      const f = ((r.width <= 1 || r.height <= 1) && getComputedStyle(e).overflow !== 'visible' && getComputedStyle(e).display !== 'contents') || folded(up(e));
      memo.set(e, f);
      return f;
    };
    return (e) => {
      const r = e.getBoundingClientRect();
      return r.width > 1 && r.height > 1 && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !folded(e);
    };
  };
  const classes = (e) => (typeof e.className === 'string' ? e.className : e.getAttribute('class') || '').split(/\\s+/).filter(Boolean);
  const name = (e) => e.tagName.toLowerCase() + classes(e).slice(0, 1).map((c) => '.' + c).join('');
  const where = (e) => {
    for (let p = e; p && p !== document.body; p = up(p)) {
      if (/^(HEADER|NAV|ASIDE|FOOTER|MAIN)$/.test(p.tagName)) return p.tagName.toLowerCase() + (p.id ? '#' + p.id : '');
      if (p.id) return '#' + p.id;
    }
    return 'body';
  };
  // Where an element sits, without its text: holds for the next row of a list or the next post of a thread. One class for
  // each ancestor, since a row's later ones say what it's about (Discourse puts the topic's category there)
  const shape = (e) => {
    const parts = [];
    for (let p = e, n = 0; p && p !== document.body && n < 5; p = up(p), n++)
      parts.push(p.tagName.toLowerCase() + classes(p).slice(0, n ? 1 : 2).map((c) => '.' + c.replace(/\\d+/g, '#')).join(''));
    return parts.join('<');
  };
  // What an element says: its text, else its accessible name, its image, or for an icon its symbol or classes
  const label = (e) => own(e) || squash(e.getAttribute('aria-label') || e.getAttribute('alt') || e.getAttribute('title') || '') || (e.getAttribute('src') || '').slice(-60) || e.querySelector('use')?.getAttribute('href') || classes(e).join(' ');
  const may = (e) => MAY.some((sel) => { for (let p = e; p; p = up(p)) if (p.matches(sel)) return true; return false; });
  const listed = [];
  const known = new Map(); // element -> its own text and its parent, as first seen
  // True if every character of a is still in b, in order: text was added around or inside it, none was lost
  const kept = (a, b) => { let i = 0; for (const c of b) if (c === a[i]) i++; return i >= a.length; };
  const letters = (s) => s.replace(/\\s+/g, '').toLowerCase();
  // A removed element whose whole text still reads the same where it was: its wrapper went, or it was split up. Only for
  // text long enough that it wouldn't be found there by chance
  const stillRead = ({ e, full }) => {
    if (full.length < 8) return false;
    let p = known.get(e).parent;
    while (p && !p.isConnected) p = known.get(p)?.parent;
    return !!p && letters(p.innerText ?? p.textContent).includes(full);
  };
  window.__uaSide = {
    list: () => {
      const visible = viewer();
      for (const e of all()) {
        const text = own(e);
        known.set(e, { text, parent: up(e) });
        if (!/[\\p{L}\\p{N}]/u.test(text) && !MEDIA.test(e.tagName)) continue; // a lone "·" or "|" isn't content
        if (e.ownerSVGElement || !visible(e)) continue;
        listed.push({ e, text, full: letters(e.textContent.slice(0, 2000)), d: [where(e), name(e), label(e).slice(0, 80), shape(e), may(e) ? 1 : 0] });
      }
      return listed.map((x) => x.d);
    },
    // Scrolls to where a removed element was, if that's off screen. Returns false if there's nothing to scroll to
    reveal: (i) => {
      let p = known.get(listed[i].e).parent;
      while (p && !p.isConnected) p = known.get(p)?.parent;
      if (!p || p === document.body) return false;
      const r = p.getBoundingClientRect();
      if (r.bottom > 0 && r.top < innerHeight) return false;
      p.scrollIntoView({ block: 'center', behavior: 'instant' });
      return true;
    },
    // What changed since list(): { index: kind }
    look: () => {
      const visible = viewer();
      const out = {};
      const gone = [];
      listed.forEach(({ e, text }, i) => {
        if (!e.isConnected) gone.push([i, 'removed']);
        else if (!visible(e)) gone.push([i, 'hidden']);
        else if (own(e) !== text && !kept(letters(text), letters(e.innerText ?? e.textContent))) gone.push([i, 'reworded']);
      });
      if (!gone.length) return out;
      // Gone, but another element now says the same: the script rebuilt the markup, or the page reused its elements for
      // other content (a table redrawn with fewer columns). Nothing was lost
      const again = new Map();
      for (const e of all()) {
        if (known.has(e) && known.get(e).text === own(e)) continue;
        const k = label(e).slice(0, 80);
        if (k && visible(e)) again.set(k, (again.get(k) || 0) + 1);
      }
      for (const [i, kind] of gone) {
        const k = listed[i].d[2];
        if (k && again.get(k) > 0) again.set(k, again.get(k) - 1);
        else if (kind !== 'removed' || !stillRead(listed[i])) out[i] = kind;
      }
      return out;
    },
  };
  return true;
})()`;

const signature = ([where, what, text]) => `${where} | ${what} | ${text}`;

// What one bundle changes on one load of the page: { total, elements: [descriptor], changed: { index: kind } }
async function changesOf(cfg, bundle, browsers) {
  const b = await browsers.open();
  let ok = false;
  const asked = new Set();
  try {
    await b.goto(cfg.page, LOAD_SETTLE);
    await b.evaluate(INSTALL(cfg.mayChange || []));
    const elements = await b.evaluate('window.__uaSide.list()');
    await sleep(LOOK_AFTER);
    const byItself = await b.evaluate('window.__uaSide.look()');
    const url = await b.evaluate('location.href');
    const injected = (bundle.match || []).some((p) => matches(p, url));
    if (injected) await b.inject(bundle, { before: CLIP_STUB });
    await sleep(LOOK_AFTER);
    const now = await b.evaluate('window.__uaSide?.look()');
    // A long list unloads what is far off screen (Discourse's posts), so an answer that only pushes the page down a little
    // can make it drop content that comes back on the way to it. Go and look before calling it removed
    if (now) {
      for (let tries = 0; tries < MAX_REVEALS; tries++) {
        const i = Object.keys(now).find((k) => now[k] === 'removed' && !(k in byItself) && !asked.has(k));
        if (!i) break;
        asked.add(i);
        if (!(await b.evaluate(`window.__uaSide.reveal(${i})`))) continue;
        await sleep(1200);
        const there = await b.evaluate('window.__uaSide.look()');
        for (const k of Object.keys(now)) if (!(k in there)) delete now[k];
      }
    }
    ok = true;
    if (!now) return { elements, injected, changed: {}, left: true };
    for (const i of Object.keys(byItself)) delete now[i];
    return { elements, injected, changed: now };
  } finally {
    await browsers.done(b, ok);
  }
}

// A new browser for every load, closed after it. scripts/side_effects.mjs passes a pool instead, for hundreds of answers
const FRESH = { open: () => launch({ sendLimit: SEND_LIMIT }), done: (b) => b.close() };

// What the reference answer changes, in a form that holds on other loads of the page
export async function allowanceOf(cfg, reference, browsers = FRESH) {
  let r;
  for (let i = 0; i < 2; i++) {
    r = await changesOf(cfg, reference, browsers);
    if (r.elements.length >= MIN_ELEMENTS) break;
    await sleep(8000);
  }
  if (r.elements.length < MIN_ELEMENTS) throw new Error(`The page showed only ${r.elements.length} elements with content`);
  const seen = new Map(); // signature -> how many of them the reference changed (0: it left them alone)
  const shapes = new Set();
  r.elements.forEach((d, i) => {
    const k = signature(d);
    seen.set(k, (seen.get(k) || 0) + (i in r.changed ? 1 : 0));
    if (i in r.changed) shapes.add(d[3]);
  });
  return { total: r.elements.length, changed: Object.keys(r.changed).length, seen, shapes };
}

// An element the reference's load also had is judged by what the reference did to it. One it didn't have (a new topic in a
// list, a newer date, one more row that says "1h") is judged by its place: allowed if the reference changed elements there.
function beyond(allow, r) {
  const left = new Map(allow.seen);
  const extra = [];
  let allowed = 0;
  for (const [i, kind] of Object.entries(r.changed)) {
    const d = r.elements[i];
    const k = signature(d);
    let ok = d[4] === 1;
    if (!ok && left.get(k) > 0) {
      ok = true;
      left.set(k, left.get(k) - 1);
    } else if (!ok && allow.seen.get(k) !== 0) ok = allow.shapes.has(d[3]);
    if (ok) allowed++;
    else extra.push({ kind, where: d[0], what: d[1], text: d[2], shape: d[3] });
  }
  return { extra, allowed };
}

export async function sideEffects(cfg, bundle, allow, browsers = FRESH) {
  const once = async () => {
    for (let i = 0; ; i++) {
      const r = await changesOf(cfg, bundle, browsers);
      // Far fewer elements than the reference's load had: the page didn't load properly, so there's nothing fair to compare
      if (r.elements.length >= allow.total / 2) return r;
      if (i) throw new Error(`The page showed ${r.elements.length} elements with content, and ${allow.total} on the reference's load`);
      await sleep(8000);
    }
  };
  const first = await once();
  if (!first.injected) return { checked: true, injected: false, count: 0, kinds: {}, allowed: 0, items: [] };
  if (first.left) return { checked: false, why: 'The script left the page' };
  let { extra, allowed } = beyond(allow, first);
  if (extra.length) {
    // Only what a second load repeats counts, so a page that happened to change at the wrong moment isn't blamed on the script
    const places = new Set(extra.map((x) => x.shape));
    const second = await once();
    ({ extra, allowed } = beyond(allow, second));
    extra = extra.filter((x) => places.has(x.shape));
  }
  const kinds = {};
  for (const x of extra) kinds[x.kind] = (kinds[x.kind] || 0) + 1;
  return { checked: true, count: extra.length, kinds, allowed, items: extra.slice(0, KEEP_ITEMS).map(({ shape, ...x }) => x) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = {};
  const av = process.argv.slice(2);
  for (let i = 0; i < av.length; i += 2) args[av[i].replace(/^--/, '')] = av[i + 1];
  const read = (f) => JSON.parse(readFileSync(f, 'utf8'));
  let out;
  try {
    const cfg = read(args.config);
    out = await sideEffects(cfg, read(args.answer), await allowanceOf(cfg, read(args.reference)));
  } catch (e) {
    out = { checked: false, why: e.message.split('\n')[0] };
  }
  console.log(JSON.stringify(out));
}
