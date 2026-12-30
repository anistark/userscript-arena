// Preview tool for the screenshot-and-preview ablation. Opens a live page in headless Chrome, optionally injects a draft bundle the way the extension would (CSS + JS in an isolated world, once, after load), runs actions, evaluates an expression and saves a screenshot.
// Usage: node preview.mjs --url URL [--bundle draft.json] [--actions "scroll:2000,key:n,wait:1500,click:SELECTOR"] [--eval "JS expression"] [--shot out.png] [--width 1400] [--height 900] [--timeout 120]
// Every call stops after --timeout seconds (default 120, at most 300): it prints what it got so far with an error, and exits with code 2. Chrome and its profile go with it (lib/cdp.mjs cleans up on exit).
// Only the tasks' sites may be opened: en.wikipedia.org, meta.discourse.org, github.com and developer.mozilla.org.
// Nor the task's held-out pages (lib/heldout.mjs), listed in the file PREVIEW_HELD_OUT names: refused before loading,
// and a call that navigates onto one (a click, the eval) reports nothing but the refusal.
// Clipboard writes are stubbed the same way the scorer stubs them (lib/clipstub.mjs), in the page and in the draft's isolated world.
// A draft runs where the extension would run it: on every full page load its `match` covers, the first page and any page an
// action loads, and never on in-app navigation. "injected" says whether it ran on the first page, "loads" lists later ones.
// A draft with no `match` yet runs everywhere, and the output says so.
// Every copy made during the run is listed in the output's "clipboard" field.
import { readFileSync, writeFileSync } from 'node:fs';
import { launch, sleep } from './lib/cdp.mjs';
import { CLIP_STUB, CLIP_READ } from './lib/clipstub.mjs';
import { loadHeldOut, isHeldOut, REFUSED } from './lib/heldout.mjs';
import { matches } from './lib/match.mjs';

const args = {}; const av = process.argv.slice(2);
for (let i = 0; i < av.length; i += 2) args[av[i].replace(/^--/, '')] = av[i + 1];
if (!args.url) { console.log('usage: node preview.mjs --url URL [--bundle f.json] [--actions "..."] [--eval "expr"] [--shot out.png] [--width 1400] [--height 900] [--timeout 120]'); process.exit(1); }
const host = new URL(args.url).hostname;
const SITES = ['en.wikipedia.org', 'meta.discourse.org', 'github.com', 'developer.mozilla.org'];
if (!SITES.includes(host)) { console.log(`refused: only ${SITES.join(', ')}`); process.exit(1); }
// Pages the task grades on but the model may not open (PREVIEW_HELD_OUT names the list)
const HELD = loadHeldOut();
if (isHeldOut(args.url, HELD)) { console.log(JSON.stringify({ refused: REFUSED }, null, 1)); process.exit(1); }
const W = +(args.width || 1400), H = +(args.height || 900);
const LIMIT = Math.min(Math.max(+args.timeout || 120, 10), 300);
const out = {}; let ctx = null;
const print = () => { const txt = JSON.stringify(out, null, 1); console.log(txt.length > 20000 ? txt.slice(0, 20000) + '\n...(truncated)' : txt); };
// A page or Chrome that hangs must not hang the run: stop, report what we have, and let the exit handler close Chrome.
const deadline = setTimeout(() => { out.error = `timed out after ${LIMIT} s, so Chrome was closed. Results gathered before that are above. Try fewer or shorter actions.`; print(); process.exit(2); }, LIMIT * 1000);
const b = await launch();
try {
  await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await b.goto(args.url, 3000);
  const draft = args.bundle ? JSON.parse(readFileSync(args.bundle, 'utf8')) : null;
  const patterns = draft && draft.match ? [].concat(draft.match) : [];
  // Set up a freshly loaded document. Returns whether the draft ran in it
  const setUp = async () => {
    ctx = null;
    await b.evaluate(`window.__uaDoc = true; ${CLIP_STUB}`);
    if (!draft) return false;
    const url = await b.evaluate('location.href');
    if (isHeldOut(url, HELD)) return false; // the last check refuses the call if it ends here
    if (patterns.length && !patterns.some((p) => typeof p === 'string' && matches(p, url))) return false;
    const r = await b.inject(draft, { before: CLIP_STUB }); ctx = r.ctx;
    if (r.error) out.scriptError = r.error;
    await sleep(800);
    return true;
  };
  // An action may have loaded a new document, which has no mark: set it up as the first page was
  const follow = async () => {
    try {
      if (await b.evaluate('!!window.__uaDoc')) return;
      for (let i = 0; i < 20 && (await b.evaluate('document.readyState')) !== 'complete'; i++) await sleep(250);
      const ran = await setUp();
      (out.loads ||= []).push({ url: await b.evaluate('location.href'), ...(draft ? { injected: ran } : {}) });
    } catch { /* mid-navigation: the next action, or the last check before the eval, picks the page up */ }
  };
  const ran = await setUp();
  if (draft) {
    out.injected = ran;
    if (!patterns.length) out.injectedNote = 'the draft has no match yet, so it ran on this page whatever its address';
    else if (!ran) out.injectedNote = `the draft did not run: no pattern in its match covers ${await b.evaluate('location.href')}`;
  }
  for (const a of (args.actions || '').split(',').map((s) => s.trim()).filter(Boolean)) {
    const [k, ...rest] = a.split(':'); const v = rest.join(':');
    if (k === 'scroll') await b.evaluate(`scrollTo(0, ${+v})`);
    else if (k === 'scrollby') await b.evaluate(`scrollBy(0, ${+v})`);
    else if (k === 'wait') await sleep(Math.min(+v, 15000));
    else if (k === 'key') { for (const type of ['keyDown', 'char', 'keyUp']) await b.send('Input.dispatchKeyEvent', { type, key: v, text: type === 'char' ? v : undefined, code: v.length === 1 ? 'Key' + v.toUpperCase() : v, windowsVirtualKeyCode: v.length === 1 ? v.toUpperCase().charCodeAt(0) : 0 }); }
    else if (k === 'click') await b.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(v)}); if (e) e.click(); return !!e; })()`);
    else { out.badAction = a; }
    await sleep(400);
    await follow();
  }
  if (args.eval) { try { out.eval = await b.evaluate(args.eval); } catch (e) { out.evalError = e.message.split('\n')[0]; } }
  try { const clip = [...(await b.evaluate(CLIP_READ)), ...(ctx ? await b.evaluate(CLIP_READ, ctx) : [])]; if (clip.length) out.clipboard = clip; } catch { out.clipboardNote = 'page changed, clipboard log lost'; }
  out.url = await b.evaluate('location.href'); out.scrollY = await b.evaluate('Math.round(scrollY)');
  // A click or the eval may have navigated to a held-out page: report nothing from it
  if (isHeldOut(out.url, HELD)) { for (const k of Object.keys(out)) delete out[k]; out.refused = REFUSED; args.shot = ''; }
  if (args.shot) { const s = await b.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(args.shot, Buffer.from(s.data, 'base64')); out.screenshot = args.shot; }
} catch (e) { out.error = e.message.split('\n')[0]; }
finally { await b.close(); }
clearTimeout(deadline);
print();
