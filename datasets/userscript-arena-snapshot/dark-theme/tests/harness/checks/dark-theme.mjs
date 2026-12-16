// dark-theme: "Give Wikipedia articles a dark theme: dark backgrounds with light text, readable everywhere in the article."
// Every visible piece of text in the title and article is checked against the background really behind it (the nearest
// ancestor with a background colour). Pass: no more than 5% of the text sits on a light background (so the page is
// dark), and every piece of text has a contrast of at least 2.5:1 with it. That is below WCAG's levels on purpose: Wikipedia's
// own light theme has link text at 3.5:1 on grey, which an inverted page shows at 2.97:1, and both read fine. Text that is
// hard to read, like the 1.6:1 a light link gets on a light cell, fails. Text over images or gradients is skipped.
// CSS filters on the text's ancestors (invert, hue-rotate, brightness, contrast, grayscale, sepia, saturate) are applied to
// both colours, as the Filter Effects spec defines them, so a page inverted with a filter is judged as it looks.
const JS_PAGE = 'https://en.wikipedia.org/wiki/JavaScript'; // syntax-highlighted code
const F1 = "https://en.wikipedia.org/wiki/List_of_Formula_One_World_Drivers%27_Champions"; // cells coloured inline
const MEDALS = 'https://en.wikipedia.org/wiki/2020_Summer_Olympics_medal_table'; // gold, silver and bronze cells

const CHECK = `(() => {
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

export default async (t) => {
  await t.goto(JS_PAGE); t.res.after = await t.check(CHECK);
  await t.reload(); t.res.reload = await t.check(CHECK);
  await t.goto(F1); t.res.otherPage = await t.check(CHECK);
  await t.back(); t.res.back = await t.check(CHECK);
  await t.goto(MEDALS); t.res.unseen = await t.check(CHECK);
};
