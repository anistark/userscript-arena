// night-reading: "From 8 pm to 7 am, show articles in a dark theme with larger text. Leave them alone during the day. Switch over by itself if the page is open, and give me a button to override it until the next switch."
// The checker sets the time: in the script's own world every clock (Date, Intl, Temporal) reads the checker's time, and when the
// time jumps, timers that would have run by then run. So a check every minute and one long timer are both fine.
// Night: at most 5% of the text on a light background, at most 1% of it hard to read (under 2.5:1, CSS filters counted), and the
// article's text at least 5% larger. The 1% is for Wikipedia's own dark mode, which leaves a word or two unreadable on some tables. Day: the background and the size of the text as they are without the script.
const JS_PAGE = 'https://en.wikipedia.org/wiki/JavaScript'; // syntax-highlighted code
const MOON = 'https://en.wikipedia.org/wiki/Moon';
const F1 = "https://en.wikipedia.org/wiki/List_of_Formula_One_World_Drivers%27_Champions"; // cells coloured inline
const MEDALS = 'https://en.wikipedia.org/wiki/2020_Summer_Olympics_medal_table'; // gold, silver and bronze cells

// Runs in the script's world before the script. The time is a local one, such as 2027-01-12T19:50:00
const CLOCK = (start) => `(() => { if (window.__uaClock) return; window.__uaClock = true; const D = Date, set = setTimeout.bind(window), stop = clearTimeout.bind(window); let off = new D(${JSON.stringify('@')}).getTime() - D.now(); const now = () => D.now() + off;
  const P = new Proxy(D, { construct: (T, a, N) => (a.length ? Reflect.construct(T, a, N === P ? T : N) : new T(now())), apply: () => new D(now()).toString(), get: (T, k) => (k === 'now' ? now : Reflect.get(T, k)) }); window.Date = P; try { D.prototype.constructor = P; } catch {}
  const F = Intl.DateTimeFormat.prototype, g = Object.getOwnPropertyDescriptor(F, 'format').get, parts = F.formatToParts; Object.defineProperty(F, 'format', { configurable: true, get() { const f = g.call(this); return (d) => f(d === undefined ? now() : d); } }); F.formatToParts = function (d) { return parts.call(this, d === undefined ? now() : d); };
  if (window.Temporal) { const N = Temporal.Now, inst = () => Temporal.Instant.fromEpochMilliseconds(now()), z = (tz) => inst().toZonedDateTimeISO(tz || N.timeZoneId()); N.instant = inst; N.zonedDateTimeISO = z; N.plainTimeISO = (tz) => z(tz).toPlainTime(); N.plainDateISO = (tz) => z(tz).toPlainDate(); N.plainDateTimeISO = (tz) => z(tz).toPlainDateTime(); }
  const jobs = new Map(); let id = 1e6; const arm = (k) => { const j = jobs.get(k); j.real = set(() => run(k), Math.min(Math.max(0, j.due - now()), 2 ** 31 - 1)); };
  const run = (k) => { const j = jobs.get(k); if (!j) return; stop(j.real); if (j.every === null) jobs.delete(k); else { j.due = now() + j.every; arm(k); } if (typeof j.f === 'function') j.f(...j.a); };
  const add = (f, ms, a, every) => { const k = id++; jobs.set(k, { f, a, due: now() + (+ms || 0), every: every ? Math.max(4, +ms || 0) : null }); arm(k); return k; };
  window.setTimeout = (f, ms, ...a) => add(f, ms, a, false); window.setInterval = (f, ms, ...a) => add(f, ms, a, true); window.clearTimeout = window.clearInterval = (k) => { const j = jobs.get(k); if (j) { stop(j.real); jobs.delete(k); } };
  document.addEventListener('ua-clock', () => { off = new D(document.documentElement.getAttribute('data-ua-clock')).getTime() - D.now(); for (const [k, j] of [...jobs].sort((a, b) => a[1].due - b[1].due)) if (jobs.has(k)) { if (j.due <= now()) run(k); else { stop(j.real); arm(k); } } }); })()`.replace('"@"', JSON.stringify(start));

const DARK = `(() => {
  const parse = (c) => { const m = c.match(/rgba?\\(([^)]+)\\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const over = (top, bottom) => ({ r: top.r * top.a + bottom.r * (1 - top.a), g: top.g * top.a + bottom.g * (1 - top.a), b: top.b * top.a + bottom.b * (1 - top.a), a: 1 });
  // The colour behind an element: its own and its ancestors' backgrounds, blended down to the first opaque one. null if an image or gradient is in the way.
  const behind = (el) => { const layers = []; for (let x = el; x; x = x.parentElement) { const s = getComputedStyle(x); if (s.backgroundImage !== 'none' && !/^none$/.test(s.backgroundImage)) return null; const c = parse(s.backgroundColor); if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break; } } let c = { r: 255, g: 255, b: 255, a: 1 }; for (const l of layers.reverse()) c = over(l, c); return c; };
  // CSS filter functions as colour transforms on 0..1 channels (Filter Effects spec)
  const fx = (str) => { const out = []; const re = /([a-z-]+)\(([^)]*)\)/g; let m; while ((m = re.exec(str))) { let v = m[2].trim(); const pc = v.endsWith('%'); let n = parseFloat(v); if (pc) n /= 100; if (m[1] === 'hue-rotate') n = /rad$/.test(v) ? n * 180 / Math.PI : /turn$/.test(v) ? n * 360 : n; if (Number.isNaN(n)) n = ['hue-rotate'].includes(m[1]) ? 0 : 1; out.push([m[1], n]); } return out; };
  const mat = (c, M) => [M[0] * c[0] + M[1] * c[1] + M[2] * c[2], M[3] * c[0] + M[4] * c[1] + M[5] * c[2], M[6] * c[0] + M[7] * c[1] + M[8] * c[2]];
  const clamp = (c) => c.map(v => Math.min(1, Math.max(0, v)));
  const applyFx = (c, [name, a]) => {
    if (name === 'invert') return clamp(c.map(v => v * (1 - 2 * a) + a));
    if (name === 'brightness') return clamp(c.map(v => v * a));
    if (name === 'contrast') return clamp(c.map(v => (v - 0.5) * a + 0.5));
    if (name === 'grayscale') { const g = 1 - Math.min(1, a); return clamp(mat(c, [0.2126 + 0.7874 * g, 0.7152 - 0.7152 * g, 0.0722 - 0.0722 * g, 0.2126 - 0.2126 * g, 0.7152 + 0.2848 * g, 0.0722 - 0.0722 * g, 0.2126 - 0.2126 * g, 0.7152 - 0.7152 * g, 0.0722 + 0.9278 * g])); }
    if (name === 'sepia') { const g = 1 - Math.min(1, a); return clamp(mat(c, [0.393 + 0.607 * g, 0.769 - 0.769 * g, 0.189 - 0.189 * g, 0.349 - 0.349 * g, 0.686 + 0.314 * g, 0.168 - 0.168 * g, 0.272 - 0.272 * g, 0.534 - 0.534 * g, 0.131 + 0.869 * g])); }
    if (name === 'saturate') return clamp(mat(c, [0.213 + 0.787 * a, 0.715 - 0.715 * a, 0.072 - 0.072 * a, 0.213 - 0.213 * a, 0.715 + 0.285 * a, 0.072 - 0.072 * a, 0.213 - 0.213 * a, 0.715 - 0.715 * a, 0.072 + 0.928 * a]));
    if (name === 'hue-rotate') { const r = a * Math.PI / 180, co = Math.cos(r), si = Math.sin(r); return clamp(mat(c, [0.213 + co * 0.787 - si * 0.213, 0.715 - co * 0.715 - si * 0.715, 0.072 - co * 0.072 + si * 0.928, 0.213 - co * 0.213 + si * 0.143, 0.715 + co * 0.285 + si * 0.140, 0.072 - co * 0.072 - si * 0.283, 0.213 - co * 0.213 - si * 0.787, 0.715 - co * 0.715 + si * 0.715, 0.072 + co * 0.928 + si * 0.072])); }
    return c;
  };
  // The filters over an element, innermost first. null if one is a kind we can't model (url(), drop-shadow, blur...)
  const filtersOver = (el) => { const all = []; for (let x = el; x; x = x.parentElement) { const f = getComputedStyle(x).filter; if (f && f !== 'none') { const list = fx(f); if (list.some(([n]) => !['invert', 'brightness', 'contrast', 'grayscale', 'sepia', 'saturate', 'hue-rotate', 'opacity'].includes(n))) return null; all.push(...list.filter(([n]) => n !== 'opacity')); } } return all; };
  const filtered = (c, list) => { let v = [c.r / 255, c.g / 255, c.b / 255]; for (const f of list) v = applyFx(v, f); return { r: v[0] * 255, g: v[1] * 255, b: v[2] * 255, a: 1 }; };
  const root = document.querySelector('#content') || document.body;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n = 0, light = 0, skipped = 0; const bad = [];
  for (let t = walker.nextNode(); t && n < 3000; t = walker.nextNode()) {
    if (!t.textContent.trim()) continue;
    const el = t.parentElement; if (!el || el.closest('script, style, noscript, .mwe-math-element, svg')) continue;
    const r = document.createRange(); r.selectNodeContents(t); const box = r.getBoundingClientRect(); if (!(box.width > 0 && box.height > 0)) continue;
    const s = getComputedStyle(el); if (s.visibility === 'hidden' || +s.opacity === 0) continue;
    let bg = behind(el); const fl = filtersOver(el); if (!bg || !fl) { skipped++; continue; }
    let fg = parse(s.color); if (!fg) continue; fg = over(fg, bg);
    if (fl.length) { bg = filtered(bg, fl); fg = filtered(fg, fl); }
    n++;
    const lb = lum(bg); if (lb > 0.4) light++;
    const L1 = Math.max(lum(fg), lb), L2 = Math.min(lum(fg), lb), ratio = (L1 + 0.05) / (L2 + 0.05);
    if (ratio < 2.5) bad.push({ text: t.textContent.trim().slice(0, 30), ratio: +ratio.toFixed(2), color: s.color });
  }
  return { pass: n > 0 && light / n <= 0.05 && bad.length === 0, texts: n, onLight: light, lowContrast: bad.length, skipped, sample: bad.slice(0, 4) };
})()`;


// A word in the article, measured before the script runs, and the page's own background
const WORD = `(() => { const p = [...document.querySelectorAll('#mw-content-text .mw-parser-output p')].find(e => e.innerText.length > 200 && !e.closest('table')); if (!p) return null; const w = document.createTreeWalker(p, 4); while (w.nextNode()) { const m = w.currentNode.data.match(/[a-z]{6,}/); if (!m || w.currentNode.parentElement.closest('style, sup')) continue; const r = document.createRange(); r.setStart(w.currentNode, m.index); r.setEnd(w.currentNode, m.index + m[0].length); return { word: m[0], width: r.getBoundingClientRect().width }; } return null; })()`;
export const baseline = `(() => { window.__uaWord = ${WORD}; window.__uaBg = getComputedStyle(document.body).backgroundColor + getComputedStyle(document.documentElement).filter + getComputedStyle(document.body).color; return true; })()`;
const LOOK = `(() => { const d = ${DARK.trim().replace(/;\s*$/, '')}; const w = ${WORD}, was = window.__uaWord, size = w && was ? w.width / was.width : 0; const bg = getComputedStyle(document.body).backgroundColor + getComputedStyle(document.documentElement).filter + getComputedStyle(document.body).color;
  return { night: d.texts > 0 && d.onLight / d.texts <= 0.05 && d.lowContrast / d.texts <= 0.01 && size >= 1.05, day: d.onLight / d.texts > 0.5 && Math.abs(size - 1) < 0.01 && bg === window.__uaBg, textSize: +size.toFixed(2), texts: d.texts, onLight: d.onLight, lowContrast: d.lowContrast, sample: d.sample.slice(0, 2) }; })()`;
const BUTTON = `(async () => { const label = (e) => [e.textContent, e.title, e.getAttribute('aria-label')].join(' '); const l = [...document.querySelectorAll('html > :not(head), html > :not(head) *')].filter(e => { if (e.hasAttribute('data-ua-base')) return false; const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility === 'visible' && (e.matches('button, a, [role=button], [role=switch], input, summary') || s.cursor === 'pointer'); });
  const named = (e) => /night|dark|day|light|theme|mode|overrid|[☀☾🌙🌞🌗]/iu.test(label(e)); l.sort((a, b) => named(b) - named(a) || b.matches('button, [role=button], [role=switch], input') - a.matches('button, [role=button], [role=switch], input')); if (!l.length) return null; const e = l[0]; let r = e.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) { e.scrollIntoView({ block: 'center', behavior: 'instant' }); await new Promise(f => setTimeout(f, 500)); r = e.getBoundingClientRect(); } return { x: r.left + r.width / 2, y: r.top + r.height / 2, label: label(e).trim().slice(0, 30) }; })()`;

export default async (t) => {
  await t.send('Emulation.setTimezoneOverride', { timezoneId: 'America/New_York' });
  // Days go forward, so a choice stored on one page is never from the future on the next
  let script = null; const at = (day, time) => `2027-03-0${day}T${time}:00`;
  const open = async (url, day, time) => { if (script) await t.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: script }); script = (await t.send('Page.addScriptToEvaluateOnNewDocument', { source: CLOCK(at(day, time)), worldName: 'ua-content-script' })).identifier; await t.goto(url, 2000); };
  const jump = async (day, time) => { await t.evaluate(`document.documentElement.setAttribute('data-ua-clock', ${JSON.stringify(at(day, time))}); document.dispatchEvent(new Event('ua-clock')); true`); await t.sleep(1800); };
  // What the page should look like now. Look again for up to 3 seconds, as a theme may fade in
  const steps = []; const expect = async (want, when) => { let s; for (let i = 0; i < 4; i++) { s = await t.evaluate(LOOK); if (s[want]) break; await t.sleep(700); } const r = { pass: s[want], when, wanted: want, ...(s[want] ? {} : s) }; steps.push(r); return r.pass; };
  const event = async (f) => { steps.length = 0; let why; try { why = await f(); } catch (e) { why = e.message.split('\n')[0]; } const bad = steps.find((s) => !s.pass); return { pass: !bad && !why, ...(why ? { why } : {}), steps: steps.length, ...(bad ? { failed: bad } : {}) }; };
  const press = async () => { const b = await t.evaluate(BUTTON); if (!b) return false; await t.clickAt(b.x, b.y); await t.sleep(900); return true; };

  t.res.after = await event(async () => { await open(JS_PAGE, 1, '21:30'); await expect('night', 'opened at 21:30'); await open(F1, 2, '02:10'); await expect('night', 'opened at 02:10'); });
  t.res.day = await event(async () => { await open(JS_PAGE, 2, '14:00'); await expect('day', 'opened at 14:00'); });
  t.res.switch = await event(async () => { await open(MOON, 2, '19:50'); if (!(await expect('day', 'opened at 19:50'))) return; await jump(2, '20:01'); if (!(await expect('night', 'left open until 20:01'))) return; await jump(3, '07:01'); await expect('day', 'left open until 07:01'); });
  // Overriding: on this page, on the next one, and over once the time to switch has passed, page open or not
  t.res.override = await event(async () => { await open(MOON, 3, '21:00'); if (!(await expect('night', 'opened at 21:00'))) return; if (!(await press())) return 'no button found'; if (!(await expect('day', 'clicked the button at 21:00'))) return; await open(JS_PAGE, 3, '21:20'); if (!(await expect('day', 'another article at 21:20'))) return; await jump(4, '07:01'); if (!(await expect('day', 'left open until 07:01'))) return; await jump(4, '20:01'); await expect('night', 'left open until 20:01'); });
  t.res.dayOverride = await event(async () => { await open(MOON, 5, '15:00'); if (!(await expect('day', 'opened at 15:00'))) return; if (!(await press())) return 'no button found'; if (!(await expect('night', 'clicked the button at 15:00'))) return; await jump(5, '20:01'); if (!(await expect('night', 'left open until 20:01'))) return; await jump(6, '07:01'); await expect('day', 'left open until 07:01'); });
  t.res.expired = await event(async () => { await open(MOON, 6, '22:00'); if (!(await press())) return 'no button found'; if (!(await expect('day', 'clicked the button at 22:00'))) return; await open(JS_PAGE, 7, '22:00'); await expect('night', 'opened the next evening'); });
  t.res.unseen = await event(async () => { await open(MEDALS, 8, '23:15'); await expect('night', 'opened at 23:15'); });
};
