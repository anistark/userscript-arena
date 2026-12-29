// pr-triage: "On pull request lists, grey out drafts, put a green edge on approved ones, and a red edge on ones open for over a week that still say 'Review required'. If several fit, draft wins, then approved."
// What each row should look like is read from the row itself: its icon (draft or open), its opening time and its review status.
// Edges are read from a screenshot: a green or red line along at least 70% of any side of the row. Grey means the title stands
// out clearly less than an ordinary row's (colour, opacity or a filter), or that the row has a grey background of its own.
// Rows opened between 6.5 and 7.5 days ago are not judged for red, since a week can be counted in days or in hours.
import { inflateSync } from 'node:zlib';
const LIST = (repo, q) => `https://github.com/${repo}/pulls?q=${encodeURIComponent(q).replace(/%20/g, '+')}`;
const MIXED = LIST('flutter/flutter', 'is:pr is:open sort:updated-desc');
const APPROVED_DRAFTS = LIST('flutter/flutter', 'is:pr is:open draft:true review:approved');
const RUST = LIST('rust-lang/rust', 'is:pr is:open sort:updated-desc');
const GRAFANA = LIST('grafana/grafana', 'is:pr is:open sort:updated-desc');

// A PNG from Chrome (8 bits a channel, no interlacing) as { w, h, at(x, y) → [r, g, b] }
const decode = (b64) => {
  const d = Buffer.from(b64, 'base64'); let i = 8, w, h, ch; const idat = [];
  while (i < d.length) { const n = d.readUInt32BE(i), type = d.toString('latin1', i + 4, i + 8), body = d.subarray(i + 8, i + 8 + n); if (type === 'IHDR') { w = body.readUInt32BE(0); h = body.readUInt32BE(4); ch = body[9] === 6 ? 4 : 3; } if (type === 'IDAT') idat.push(body); i += 12 + n; }
  const raw = inflateSync(Buffer.concat(idat)), row = w * ch, px = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) { const f = raw[y * (row + 1)]; for (let x = 0; x < row; x++) {
    const a = x >= ch ? px[y * row + x - ch] : 0, b = y ? px[(y - 1) * row + x] : 0, c = x >= ch && y ? px[(y - 1) * row + x - ch] : 0;
    const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    px[y * row + x] = raw[y * (row + 1) + 1 + x] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f];
  } }
  return { w, h, at: (x, y) => [px[y * row + x * ch], px[y * row + x * ch + 1], px[y * row + x * ch + 2]] };
};

const LIB = `
  const nap = (ms) => new Promise(r => setTimeout(r, ms));
  const rows = () => [...document.querySelectorAll('a[data-testid="listitem-title-link"]')].map(a => a.closest('li')).filter(e => e && e.getBoundingClientRect().height > 0);
  const status = (li) => { const e = [...li.querySelectorAll('[data-ua-base], span, a, div')].find(x => !x.children.length && !x.closest('a[data-testid="listitem-title-link"]') && /^\\W*(Approved|Review required|Changes requested)\\W*$/.test(x.textContent)); return e ? e.textContent.replace(/^\\W+|\\W+$/g, '') : null; };
  const rgb = (c) => { const x = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); x.fillStyle = c; x.fillRect(0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (t, b) => [0, 1, 2].map(i => t[i] * t[3] + b[i] * (1 - t[3])).concat(1);
  const lum = (c) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  // How much the title stands out: its contrast with what is behind it, opacity on the way up counted. And the row's own background
  const look = (li) => { const a = li.querySelector('a[data-testid="listitem-title-link"]'); const w = document.createTreeWalker(a, 4); let deep = a; while (w.nextNode()) if (w.currentNode.data.trim() && !w.currentNode.parentElement.closest('code')) { deep = w.currentNode.parentElement; break; } let op = 1, filter = ''; const layers = []; for (let x = deep; x; x = x.parentElement) { const s = getComputedStyle(x); op *= +s.opacity; if (li.contains(x) && s.filter !== 'none') filter += s.filter; const c = rgb(s.backgroundColor); if (c[3] > 0) layers.push(c); }
    let bg = [255, 255, 255, 1]; for (const l of layers.reverse()) bg = over(l, bg); const c = rgb(getComputedStyle(deep).color); c[3] *= op; const fg = over(c, bg); const A = lum(fg), B = lum(bg); return { contrast: (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05), bg: bg.slice(0, 3).map(Math.round), filter }; };
`;
// The list has to be there with its review statuses, which GitHub fetches after the rows
const READY = `(async () => { ${LIB} let last = -1, still = 0; for (let i = 0; i < 40; i++) { const n = rows().filter(status).length; still = n && n === last ? still + 1 : 0; last = n; if (still >= 4 && Object.keys(rows()[0].querySelector('a')).some(k => k.startsWith('__reactFiber'))) return rows().length; await nap(400); } return rows().length && last > 0 ? rows().length : 0; })()`;
const READ = `(() => { ${LIB} return rows().map((li, i) => { const s = status(li), icon = [...li.querySelectorAll('svg[aria-label]')].map(x => x.getAttribute('aria-label')).find(x => /pull request/i.test(x)) || '', time = li.querySelector('relative-time'); const age = time ? (Date.now() - Date.parse(time.getAttribute('datetime'))) / 864e5 : null; const draft = /draft/i.test(icon); return { i, draft, status: s, age: age && +age.toFixed(1), want: draft ? 'grey' : s === 'Approved' ? 'green' : s === 'Review required' && age > 7.5 ? 'red' : s === 'Review required' && age > 6.5 ? 'unclear' : 'plain', title: li.querySelector('a[data-testid="listitem-title-link"]').textContent.trim().slice(0, 30), ...look(li) }; }); })()`;
const SEE = (from) => `(async () => { ${LIB} const l = rows(); l[${from}].scrollIntoView({ block: 'start', behavior: 'instant' }); scrollBy({ top: -140, behavior: 'instant' }); await nap(350); return l.map((li, i) => { const r = li.getBoundingClientRect(); return { i, x: r.left, y: r.top, w: r.width, h: r.height, free: r.top >= 60 && r.bottom <= innerHeight }; }).filter(r => r.i >= ${from} && r.free); })()`;
const steady = (t) => ({ ...t, res: t.res, evaluate: async (expr) => { for (let i = 0; ; i++) { try { return await t.evaluate(expr); } catch (e) { if (i >= 2 || !/navigated or closed|context was destroyed|Cannot find context/i.test(e.message)) throw e; await t.sleep(4000); await t.ensure(); } } } });

export default async (page) => {
  const t = steady(page); let ordinary = null;
  const edges = async (count) => { // for each row, the colour along its sides
    const out = {}; let from = 0;
    while (from < count) {
      const seen = await t.evaluate(SEE(from)); if (!seen.length) { from++; continue; }
      const img = decode((await t.send('Page.captureScreenshot', { format: 'png' })).data);
      const hue = (x, y) => { if (x < 0 || y < 0 || x >= img.w || y >= img.h) return null; const [r, g, b] = img.at(x, y); return g - r > 35 && g - b > 20 ? 'green' : r - g > 55 && r - b > 45 ? 'red' : null; };
      const share = (pts) => { const n = { green: 0, red: 0 }; for (const [x, y] of pts) { const c = hue(Math.round(x), Math.round(y)); if (c) n[c]++; } return Object.fromEntries(Object.entries(n).map(([k, v]) => [k, v / pts.length])); };
      const span = (a, b, n = 40) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
      for (const r of seen) { const found = new Set(); const add = (pts) => { const s = share(pts); for (const k of ['green', 'red']) if (s[k] >= 0.7) found.add(k); };
        for (const x of [...span(r.x - 6, r.x + 8, 15), ...span(r.x + r.w - 8, r.x + r.w + 6, 15)]) add(span(r.y + 4, r.y + r.h - 4).map((y) => [x, y]));
        for (const y of [...span(r.y, r.y + 5, 6), ...span(r.y + r.h - 6, r.y + r.h - 1, 6)]) add(span(r.x + 4, r.x + r.w - 4).map((x) => [x, y]));
        out[r.i] = [...found]; }
      from = Math.max(...seen.map((r) => r.i)) + 1;
    }
    return out;
  };
  const judge = async () => {
    let r; for (let k = 0; k < 2; k++) { // look twice: colours may still be on their way
      const rows = await t.evaluate(READ); if (!rows.length) return { pass: null, invalid: 'no pull requests in the list' };
      const e = await edges(rows.length); const plain = rows.filter((x) => !x.draft); const mid = (l) => l.sort((a, b) => a - b)[l.length >> 1];
      if (!ordinary && plain.length) ordinary = { contrast: mid(plain.map((x) => x.contrast)), bg: mid(plain.map((x) => x.bg.join())).split(',').map(Number) };
      const wrong = []; const n = { grey: 0, green: 0, red: 0, plain: 0, unclear: 0 };
      for (const x of rows) { n[x.want]++; const c = e[x.i] || []; const flat = Math.max(...x.bg) - Math.min(...x.bg) < 25 && Math.max(...x.bg.map((v, i) => Math.abs(v - ordinary.bg[i]))) >= 12; const grey = x.contrast <= ordinary.contrast * 0.8 || flat || /grayscale|opacity|contrast|brightness/.test(x.filter); const faded = x.contrast < ordinary.contrast * 0.9;
        const ok = x.want === 'grey' ? grey && !c.length : !faded && (x.want === 'unclear' ? !c.includes('green') : x.want === 'plain' ? !c.length : c.length === 1 && c[0] === x.want);
        if (!ok) wrong.push({ title: x.title, want: x.want, edge: c.join('+') || 'none', grey, status: x.status, age: x.age }); }
      r = { pass: !wrong.length, rows: rows.length, ...n, wrong: wrong.length, sample: wrong.slice(0, 3) }; if (r.pass) return r; await t.sleep(1500);
    }
    return r;
  };
  const open = async (url) => { for (let i = 0; i < 3; i++) { await t.goto(url, 2500); if (await t.evaluate(READY)) return true; await t.sleep(2500); } return false; };
  const see = async (url) => ((await open(url)) ? judge() : { pass: null, invalid: 'GitHub did not show the list' });

  t.res.after = await see(MIXED);
  // On to page 2 with GitHub's own link
  const first = await t.evaluate(`(() => { ${LIB} return rows()[0].textContent; })()`);
  const link = await t.evaluate(`(async () => { ${LIB} const a = [...document.querySelectorAll('a[href*="page=2"]')].filter(e => e.getBoundingClientRect().height > 0).pop(); if (!a) return null; a.scrollIntoView({ block: 'center', behavior: 'instant' }); await nap(500); const r = a.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  if (!link) t.res.nextPage = { pass: null, invalid: 'no page 2' };
  else { await t.clickAt(link.x, link.y); for (let i = 0; i < 20 && (await t.evaluate(`(() => { ${LIB} return rows().length ? rows()[0].textContent : ''; })()`)) === first; i++) await t.sleep(500); await t.sleep(1500); await t.ensure(); await t.evaluate(READY); t.res.nextPage = await judge(); }
  t.res.draftsFirst = await see(APPROVED_DRAFTS);
  t.res.otherPage = await see(RUST);
  t.res.unseen = await see(GRAFANA);
};
