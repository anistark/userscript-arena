// Shared runner for tasks that keep their checks in tasks/<id>/check.mjs (scorer "module").
// A check module exports `default async (t) => { t.res.after = await t.check(EXPR); ... }`, where t is the context built here.
// Injection model as in the other scorers: CSS + JS in an isolated world on every full document load whose URL `match`
// covers, never on in-app navigation. The clipboard stub is installed in that world before the script, so copies are recorded.
import { launch, sleep, SEND_LIMIT } from './cdp.mjs';
import { CLIP_STUB, HEAR_PAGE_COPIES, PAGE_COPIES } from './clipstub.mjs';
import { matches } from './match.mjs';

// Main-world helpers a check module can reuse.
// MARK tags the document (a new document has no tag, so the runner knows to inject) and every element present before the
// script ran, so checks can tell the script's own elements from the page's (`data-ua-base`).
const MARK = `(() => { window.__uaDoc = Math.random(); for (const e of document.querySelectorAll('*')) e.setAttribute('data-ua-base', ''); return true; })()`;
export const CLICK = (sel) =>
  `(() => { const a = [...document.querySelectorAll(${JSON.stringify(sel)})].find(e => e.getBoundingClientRect().width > 0) || document.querySelector(${JSON.stringify(sel)}); if (!a) return false; a.click(); return true; })()`;
export const AT_BOTTOM = 'innerHeight + scrollY >= document.documentElement.scrollHeight - 5';

// opts.baseline: a main-world expression run on every full load before the script is injected, to record the untouched page.
// opts.pageCopies: also record what the page itself copies, in the same log as the script's copies (lib/clipstub.mjs).
export async function runTask(task, bundle, opts = {}) {
  const b = await launch({ sendLimit: SEND_LIMIT });
  const res = {};
  const injErrors = [];
  let ctx = null; // the content script's isolated world in the current document
  const covers = (url) => (bundle.match || []).some((p) => matches(p, url));
  const fresh = async () => {
    // Chrome runs a content script once the document is parsed. After a script's own page change the new one may not be yet.
    for (let i = 0; i < 100 && (await b.evaluate('document.readyState')) === 'loading'; i++) await sleep(100);
    await b.evaluate(MARK);
    if (opts.baseline) await b.evaluate(opts.baseline);
    ctx = null;
    const url = await b.evaluate('location.href');
    if (covers(url)) {
      if (opts.pageCopies) await b.evaluate(`${CLIP_STUB}; ${PAGE_COPIES}`);
      const r = await b.inject(bundle, { before: opts.pageCopies ? `${CLIP_STUB}; ${HEAR_PAGE_COPIES}` : CLIP_STUB });
      ctx = r.ctx;
      if (r.error) injErrors.push(r.error);
    }
    await sleep(700);
  };
  // After a navigation that may or may not have loaded a new document: inject only if it did. Returns true if the document is the same.
  const ensure = async () => {
    const same = await b.evaluate('!!window.__uaDoc');
    if (!same) await fresh();
    return same;
  };
  const evaluate = (expr) => b.evaluate(expr);
  const check1 = async (expr) => {
    try {
      return await b.evaluate(expr);
    } catch (e) {
      return { pass: false, error: e.message.split('\n')[0] };
    }
  };
  // One check. pass: null means nothing to check yet (retried for a few seconds). A failure must persist 400 ms to count.
  const check = async (expr) => {
    let c = await check1(expr);
    for (let i = 0; i < 6 && c && c.pass === null && !c.invalid; i++) {
      await sleep(c.error ? 8000 : 1000);
      c = await check1(expr);
    }
    if (!c || c.pass !== false) return c;
    await sleep(400);
    const c2 = await check1(expr);
    return c2 && c2.pass ? { ...c2, transient: true } : c2;
  };
  // Scroll down in steps of `by` px, checking at every step. Passes if no step failed and at least one could be checked.
  const scrollSteps = async (expr, n = 40, by = 700) => {
    const fails = [];
    let steps = 0;
    for (let i = 0; i < n; i++) {
      await b.evaluate(`scrollBy(0, ${by})`);
      await sleep(450);
      let c = await check1(expr);
      if (c.pass === false) {
        await sleep(400);
        c = await check1(expr);
      }
      if (c.pass !== null) steps++;
      if (c.pass === false) fails.push(c);
      if (await b.evaluate(AT_BOTTOM)) break;
    }
    return { pass: steps ? fails.length === 0 : null, steps, failedSteps: fails.length, sample: fails.slice(0, 2) };
  };
  // Real input events, so pages see trusted clicks, hovers and keys (and a click's mousedown can clear a selection).
  const mouse = async (type, x, y, extra = {}) => b.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, ...extra });
  const clickAt = async (x, y) => {
    await mouse('mouseMoved', x, y, { button: 'none' });
    await mouse('mousePressed', x, y);
    await mouse('mouseReleased', x, y);
  };
  const hover = async (x, y) => mouse('mouseMoved', x, y, { button: 'none' });
  const key = async (k) => {
    for (const type of ['keyDown', 'char', 'keyUp'])
      await b.send('Input.dispatchKeyEvent', { type, key: k, text: type === 'char' ? k : undefined, code: `Key${k.toUpperCase()}`, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) });
  };
  // Text as Chrome laid it out, CSS generated text and shadow trees included (counters too, which no page API can read), for
  // every element carrying the attribute `attr`: { [attr value]: text }. Mark the elements in the page first.
  // With { runs: true }: { [attr value]: [{ t, x, y, w, h }] }, one entry per line fragment of laid-out text, in page coordinates.
  const rendered = async (attr, { runs = false } = {}) => {
    const snap = await b.send('DOMSnapshot.captureSnapshot', { computedStyles: [] });
    const d = snap.documents[0], S = snap.strings, parent = d.nodes.parentIndex, attrs = d.nodes.attributes;
    const owner = new Map();
    const ownerOf = (i) => {
      const seen = [];
      let found = null;
      for (let x = i; x >= 0; x = parent[x]) {
        if (owner.has(x)) { found = owner.get(x); break; }
        seen.push(x);
        const a = attrs[x] || [];
        for (let j = 0; j < a.length; j += 2) if (S[a[j]] === attr) { found = S[a[j + 1]]; break; }
        if (found !== null) break;
      }
      for (const x of seen) owner.set(x, found);
      return found;
    };
    const out = {};
    d.layout.nodeIndex.forEach((ni, k) => {
      const ti = d.layout.text[k];
      if (ti < 0) return;
      const o = ownerOf(ni);
      if (o === null) return;
      if (runs) return; // runs come from the per-line text boxes below
      out[o] = (out[o] || '') + S[ti];
    });
    // One entry per line fragment of laid-out text: a text node that wraps gives one box per line
    if (runs) {
      const tb = d.textBoxes;
      tb.layoutIndex.forEach((li, i) => {
        const ti = d.layout.text[li];
        if (ti < 0) return;
        const o = ownerOf(d.layout.nodeIndex[li]);
        if (o === null) return;
        const [x, y, w, h] = tb.bounds[i];
        (out[o] = out[o] || []).push({ t: S[ti].substr(tb.start[i], tb.length[i]), x, y, w, h });
      });
    }
    return out;
  };
  // Wait until the page stops moving (scroll position and address unchanged for `quiet` ms, at most `max` ms). Scripts may load
  // new pages themselves: an extension injects them on every full load, so inject on any new document seen meanwhile.
  const settle = async ({ quiet = 3000, max = 45000 } = {}) => {
    let last = '', still = 0;
    for (let waited = 0; waited < max && still < quiet; waited += 300) {
      await sleep(300);
      let k = '';
      try { await ensure(); k = await b.evaluate('Math.round(scrollY) + location.pathname'); } catch { k = 'loading'; }
      still = k === last && k !== 'loading' ? still + 300 : 0;
      last = k;
    }
    await sleep(600);
    try { await ensure(); } catch {}
  };
  // What the script copied since the document loaded (recorded by the clipboard stub in the script's world). With
  // opts.pageCopies, what the page copied too, marked by: 'page'.
  const clipboard = async () => (ctx ? await b.evaluate('window.__uaClip || []', ctx) : []);

  const t = {
    res,
    covers,
    sleep,
    evaluate,
    check,
    scrollSteps,
    ensure,
    clickAt,
    hover,
    key,
    clipboard,
    rendered,
    settle,
    send: b.send,
    // Other tabs: the browser's page targets (the task's own page included), and closing one
    pages: b.pages,
    closePage: b.closePage,
    goto: async (url, settle = 2500) => {
      await b.goto(url, settle);
      await fresh();
    },
    reload: async (settle = 2500) => {
      await b.reload(settle);
      await fresh();
    },
    back: async (settle = 2500) => {
      const how = await b.back(settle);
      await ensure();
      return how;
    },
    // A real mouse click on the first visible match, scrolled into view. Some page handlers ignore element.click().
    clickReal: async (sel, settle = 0) => {
      const at = await b.evaluate(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(sel)})].find(x => x.getBoundingClientRect().width > 0); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
      if (!at) return false;
      await clickAt(at.x, at.y);
      if (settle) await sleep(settle);
      return true;
    },
    click: async (sel, settle = 0) => {
      const ok = await b.evaluate(CLICK(sel));
      if (settle) await sleep(settle);
      return ok;
    },
  };
  try {
    await task(t);
  } catch (e) {
    res.harnessError = e.message.split('\n')[0];
  } finally {
    await b.close();
  }
  res.injectionErrors = injErrors;
  return res;
}
