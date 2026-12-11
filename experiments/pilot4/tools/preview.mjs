// Preview tool for the screenshot-and-preview ablation. Opens a live page in headless Chrome, optionally injects a draft bundle the way the extension would (CSS + JS in an isolated world, once, after load), runs actions, evaluates an expression and saves a screenshot.
// Usage: node preview.mjs --url URL [--bundle draft.json] [--actions "scroll:2000,key:n,wait:1500,click:SELECTOR"] [--eval "JS expression"] [--shot out.png] [--width 1400] [--height 900]
// Only en.wikipedia.org and meta.discourse.org pages may be opened.
// Clipboard writes are stubbed the same way the scorer stubs them (v0/compare/clipstub.mjs), in the page and in the draft's isolated world.
// Every copy made during the run is listed in the output's "clipboard" field.
import { readFileSync, writeFileSync } from 'node:fs';
import { launch, sleep } from '../../v0/compare/cdp.mjs';
import { CLIP_STUB, CLIP_READ } from '../../v0/compare/clipstub.mjs';

const args = {}; const av = process.argv.slice(2);
for (let i = 0; i < av.length; i += 2) args[av[i].replace(/^--/, '')] = av[i + 1];
if (!args.url) { console.log('usage: node preview.mjs --url URL [--bundle f.json] [--actions "..."] [--eval "expr"] [--shot out.png] [--width 1400] [--height 900]'); process.exit(1); }
const host = new URL(args.url).hostname;
if (!['en.wikipedia.org', 'meta.discourse.org'].includes(host)) { console.log('refused: only en.wikipedia.org and meta.discourse.org'); process.exit(1); }
const W = +(args.width || 1400), H = +(args.height || 900);
const b = await launch();
const out = {}; let ctx = null;
try {
  await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await b.goto(args.url, 3000);
  await b.evaluate(CLIP_STUB);
  if (args.bundle) { const r = await b.inject(JSON.parse(readFileSync(args.bundle, 'utf8')), { before: CLIP_STUB }); ctx = r.ctx; out.injected = true; if (r.error) out.scriptError = r.error; await sleep(800); }
  for (const a of (args.actions || '').split(',').map((s) => s.trim()).filter(Boolean)) {
    const [k, ...rest] = a.split(':'); const v = rest.join(':');
    if (k === 'scroll') await b.evaluate(`scrollTo(0, ${+v})`);
    else if (k === 'scrollby') await b.evaluate(`scrollBy(0, ${+v})`);
    else if (k === 'wait') await sleep(Math.min(+v, 15000));
    else if (k === 'key') { for (const type of ['keyDown', 'char', 'keyUp']) await b.send('Input.dispatchKeyEvent', { type, key: v, text: type === 'char' ? v : undefined, code: v.length === 1 ? 'Key' + v.toUpperCase() : v, windowsVirtualKeyCode: v.length === 1 ? v.toUpperCase().charCodeAt(0) : 0 }); }
    else if (k === 'click') await b.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(v)}); if (e) e.click(); return !!e; })()`);
    else { out.badAction = a; }
    await sleep(400);
  }
  if (args.eval) { try { out.eval = await b.evaluate(args.eval); } catch (e) { out.evalError = e.message.split('\n')[0]; } }
  try { const clip = [...(await b.evaluate(CLIP_READ)), ...(ctx ? await b.evaluate(CLIP_READ, ctx) : [])]; if (clip.length) out.clipboard = clip; } catch { out.clipboardNote = 'page changed, clipboard log lost'; }
  out.url = await b.evaluate('location.href'); out.scrollY = await b.evaluate('Math.round(scrollY)');
  if (args.shot) { const s = await b.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(args.shot, Buffer.from(s.data, 'base64')); out.screenshot = args.shot; }
} catch (e) { out.error = e.message.split('\n')[0]; }
finally { await b.close(); }
const txt = JSON.stringify(out, null, 1);
console.log(txt.length > 20000 ? txt.slice(0, 20000) + '\n...(truncated)' : txt);
