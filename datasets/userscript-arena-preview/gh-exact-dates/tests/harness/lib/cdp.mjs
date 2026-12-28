// Minimal Chrome DevTools Protocol driver, first written for the V0 model comparison (experiments/v0/compare/cdp.mjs). Launches a throwaway headless Chrome (own temp profile), one page, 1400x900.
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// CHROME_PATH wins. Otherwise Chrome on macOS, or Chromium in the Linux task images.
const CHROME = process.env.CHROME_PATH || (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : '/usr/bin/chromium');
// Chromium refuses to start as root without --no-sandbox, and its sandbox cannot start in an unprivileged container
// (the task images set CHROME_NO_SANDBOX=1).
const NO_SANDBOX = process.env.CHROME_NO_SANDBOX === '1' || (typeof process.getuid === 'function' && process.getuid() === 0) ? ['--no-sandbox'] : [];
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Freeze detection for the scorers: once a DevTools call has waited SEND_LIMIT ms, the page is asked to evaluate `1`. A call
// can be slow for a good reason (a check fetching the topic's JSON from a slow site), but then the page's main thread is free
// and answers at once. If the probe gets no answer in PROBE_LIMIT ms either, the page is frozen. The preview tool leaves this
// off, so an agent's own expression there behaves as before.
export const SEND_LIMIT = 60000;
const PROBE_LIMIT = 30000;
// Errors from a frozen page start with this, so the runner can tell them from harness errors
export const FROZEN = 'The page stopped responding';

// A kill signal (a harness timeout, Ctrl-C) skips Node's exit handlers, which would leave Chrome and its profile behind.
// Turn the common signals into a normal exit so every launch's cleanup runs. Registered once per process.
for (const [sig, code] of [['SIGTERM', 143], ['SIGINT', 130], ['SIGHUP', 129]]) {
  if (!process.listenerCount(sig)) process.once(sig, () => process.exit(code));
}

export async function launch({ port = 0, profileDir, sendLimit = 0 } = {}) { // port 0: Chrome picks a free port and writes it to DevToolsActivePort, so parallel runs never share a browser
  const dir = profileDir || mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'ua-chrome-'));
  // A throwaway profile is deleted when Chrome closes, or when this process exits without closing it (an error or a crash).
  // Before Dec 9 these were never deleted, and about 950 of them filled the disk.
  let cleaned = false;
  const cleanup = () => { if (cleaned) return; cleaned = true; try { proc.kill('SIGKILL'); } catch {} if (!profileDir) { try { rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); } catch {} } };
  process.once('exit', cleanup);
  const proc = spawn(CHROME, [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`,
    '--no-first-run', '--no-default-browser-check', '--disable-features=BackForwardCache', '--window-size=1400,900', ...NO_SANDBOX, 'about:blank',
  ], { stdio: 'ignore' });
  const exited = new Promise((r) => proc.once('exit', r));
  let targets;
  for (let i = 0; i < 75 && !port; i++) { try { port = Number(readFileSync(join(dir, 'DevToolsActivePort'), 'utf8').split('\n')[0]) || 0; } catch {} if (!port) await sleep(200); }
  if (!port) throw new Error('Chrome did not report a debugging port');
  for (let i = 0; i < 50; i++) {
    try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (targets.find((t) => t.type === 'page')) break; } catch {}
    await sleep(200);
  }
  const page = targets.find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const pending = new Map(); const listeners = [];
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) { const { res, rej } = pending.get(msg.id); pending.delete(msg.id); msg.error ? rej(new Error(msg.error.message)) : res(msg.result); }
    else if (msg.method) for (const l of listeners) l(msg);
  };
  // A script can freeze the page (an observer that wakes itself forever), and then Chrome never answers. With sendLimit set, a
  // watchdog probes the page when a call has waited that long. A frozen page fails every pending and later call at once, so it
  // fails its remaining events in about a minute and a half instead of running into the verifier's time limit.
  let frozen = null;
  const send = (method, params = {}) => new Promise((res, rej) => {
    if (frozen) return rej(new Error(frozen));
    const i = ++id;
    pending.set(i, { res, rej, method, at: Date.now() });
    ws.send(JSON.stringify({ id: i, method, params }));
  });
  let probing = false, lastProbe = 0;
  const watchdog = sendLimit && setInterval(async () => {
    const now = Date.now();
    const slow = [...pending.values()].find((p) => now - p.at > sendLimit);
    if (!slow || probing || frozen || now - lastProbe < sendLimit) return;
    probing = true; lastProbe = now;
    let timer;
    const answered = await Promise.race([
      send('Runtime.evaluate', { expression: '1' }).then(() => true, () => true),
      new Promise((r) => { timer = setTimeout(() => r(false), PROBE_LIMIT); }),
    ]);
    clearTimeout(timer);
    probing = false;
    if (answered || frozen) return;
    frozen = `${FROZEN} (${slow.method} got no answer in ${Math.round((Date.now() - slow.at) / 1000)} s, and the page did not answer a check either)`;
    for (const [i, p] of pending) { pending.delete(i); p.rej(new Error(frozen)); }
  }, 5000);
  if (watchdog) watchdog.unref();
  // once: resolves with the first matching event's params, or null after ms. Accepts one method or a list, and cleans up either way.
  const once = (method, ms = 30000) => new Promise((res) => {
    const methods = [].concat(method);
    const drop = () => { const i = listeners.indexOf(l); if (i >= 0) listeners.splice(i, 1); };
    const t = setTimeout(() => { drop(); res(null); }, ms);
    const l = (m) => { if (methods.includes(m.method)) { clearTimeout(t); drop(); res({ method: m.method, ...m.params }); } };
    listeners.push(l);
  });

  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false });
  const ua = (await send('Browser.getVersion')).userAgent.replace('HeadlessChrome', 'Chrome');
  await send('Network.setUserAgentOverride', { userAgent: ua });
  const frameId = (await send('Page.getFrameTree')).frameTree.frame.id;

  const evaluate = async (expression, contextId) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, ...(contextId ? { contextId } : {}) });
    if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text);
    // JSON has no -0, NaN or Infinity, so Chrome sends those as text in another field. Math.round(-0.3) is -0: read it as 0
    const special = r.result.unserializableValue;
    if (special !== undefined && !special.endsWith('n')) return special === '-0' ? 0 : Number(special);
    return r.result.value;
  };
  const goto = async (url, settle = 2000) => { const l = once('Page.loadEventFired'); await send('Page.navigate', { url }); await l; await sleep(settle); };
  const reload = async (settle = 2000) => { const l = once('Page.loadEventFired'); await send('Page.reload'); await l; await sleep(settle); };
  // back: waits for the previous entry to finish loading (a full load) or to commit (an in-app history entry), up to 20 s, then settles.
  // It used to sleep a fixed 2.5 s, which under load could check a page mid-load.
  const back = async (settle = 2500) => {
    const h = await send('Page.getNavigationHistory'); const e = h.entries[h.currentIndex - 1];
    const done = once(['Page.loadEventFired', 'Page.navigatedWithinDocument'], 20000);
    await send('Page.navigateToHistoryEntry', { entryId: e.id });
    const ev = await done; await sleep(settle);
    return ev ? (ev.method === 'Page.loadEventFired' ? 'load' : 'in-app') : 'timeout';
  };
  // Extension-style injection: CSS into the document, JS into a fresh isolated world.
  // opts.before: an expression run in the new isolated world before the bundle (used for the clipboard stub).
  const inject = async (bundle, opts = {}) => {
    const w = await send('Page.createIsolatedWorld', { frameId: (await send('Page.getFrameTree')).frameTree.frame.id, worldName: 'ua-content-script' });
    const ctx = w.executionContextId;
    if (opts.before) await evaluate(opts.before, ctx);
    if (bundle.css) await evaluate(`(() => { const s = document.createElement('style'); s.dataset.ua = '1'; s.textContent = ${JSON.stringify(bundle.css)}; (document.head || document.documentElement).appendChild(s); })()`, ctx);
    let error = null;
    if (bundle.js) { try { await evaluate(`(() => {\n${bundle.js}\n})()`, ctx); } catch (e) { error = e.message.split('\n')[0]; } }
    return { ctx, error };
  };
  const close = async () => { clearInterval(watchdog); try { ws.close(); } catch {} try { proc.kill('SIGKILL'); } catch {} await Promise.race([exited, sleep(3000)]); cleanup(); process.removeListener('exit', cleanup); };
  // pages: the browser's open page targets (tabs), read from its /json list
  const pages = async () => (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).filter((t) => t.type === 'page');
  const closePage = async (id) => { try { await fetch(`http://127.0.0.1:${port}/json/close/${id}`); } catch {} };
  return { send, once, evaluate, goto, reload, back, inject, close, sleep, frameId, pages, closePage };
}
