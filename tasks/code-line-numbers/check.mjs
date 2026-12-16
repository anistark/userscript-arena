// code-line-numbers: "Show line numbers in the code examples."
// MDN draws each code example inside the shadow root of an <mdn-code-example>, so the page's own DOM has no <pre> and page
// CSS can't reach the lines. Numbers are read from Chrome's layout (shadow trees and CSS generated text included): a line
// number is the first text run on its visual line, inside the code's vertical span, and is just a number. Pass:
// every code example shows exactly 1 to N in order, N being its number of lines.
const MAP = 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/map';
const PROMISE = 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise';
const FETCH = 'https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch';

// Mark each code example and return its line count and its code box in page coordinates
const MARK = `(() => {
  document.querySelectorAll('[data-ua-c]').forEach(e => e.removeAttribute('data-ua-c'));
  const out = {};
  [...document.querySelectorAll('mdn-code-example')].filter(h => h.shadowRoot && h.getBoundingClientRect().height > 0).forEach((h, i) => {
    const pre = h.shadowRoot.querySelector('pre'); if (!pre) return;
    const code = pre.querySelector('code') || pre;
    // The code's own text, without anything a script added: Lit's comment markers aside, text nodes not inside added elements
    const text = [...code.childNodes].length ? (() => { let s = ''; const w = document.createTreeWalker(code, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) { if (n.parentElement.closest('[data-ua-ln], .ua-ln')) continue; s += n.textContent; } return s; })() : '';
    const lines = text.replace(/\\n+$/, '').split('\\n').length;
    h.setAttribute('data-ua-c', String(i));
    const r = pre.getBoundingClientRect();
    out[i] = { lines, top: r.top + scrollY, bottom: r.bottom + scrollY };
  });
  return out;
})()`;

export default async (t) => {
  const check = async () => {
    await t.sleep(800);
    const ex = await t.evaluate(MARK);
    const keys = Object.keys(ex);
    if (!keys.length) return { pass: null, invalid: 'no code examples' };
    const runs = await t.rendered('data-ua-c', { runs: true });
    const bad = [];
    for (const k of keys) {
      const { lines, top, bottom } = ex[k];
      const inCode = (runs[k] || []).filter((r) => r.y + r.h / 2 > top - 2 && r.y + r.h / 2 < bottom + 2 && r.t.trim());
      const isNum = (r) => /^\s*\d+\s*[.:)]?\s*$/.test(r.t);
      // Group the runs into visual lines: a line number is the first run of its line and is just a number (long lines wrap,
      // and a wrapped part starts at the left edge without one)
      const byLine = [];
      for (const r of [...inCode].sort((a, b) => a.y - b.y || a.x - b.x)) { const l = byLine.find((g) => Math.abs(g.y - r.y) < 4); if (l) l.runs.push(r); else byLine.push({ y: r.y, runs: [r] }); }
      const nums = byLine.map((l) => l.runs.sort((a, b) => a.x - b.x)[0]).filter(isNum).map((r) => parseInt(r.t, 10));
      const want = Array.from({ length: lines }, (_, i) => i + 1);
      if (nums.join(',') !== want.join(',')) bad.push({ example: +k, lines, shows: nums.slice(0, 12).join(',') + (nums.length > 12 ? '…' : '') });
    }
    return { pass: bad.length === 0, examples: keys.length, wrong: bad.length, sample: bad.slice(0, 3) };
  };
  await t.goto(MAP); t.res.after = await check();
  await t.reload(); t.res.reload = await check();
  await t.goto(PROMISE); t.res.otherPage = await check();
  await t.back(); t.res.back = await check();
  await t.goto(FETCH); t.res.unseen = await check();
};
