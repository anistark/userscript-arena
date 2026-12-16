// curly-quotes: "Use curly quotes and apostrophes in the article text, but leave code as it is."
// Article text: block elements of the article body, without references, navboxes and code. Each block's text is read as one
// string across its links and inline tags, so a quote at the edge of a link is judged by the text around it.
const JS_PAGE = 'https://en.wikipedia.org/wiki/JavaScript'; // code samples inline and in blocks
const BEATLES = 'https://en.wikipedia.org/wiki/The_Beatles'; // hundreds of quoted song titles that are links
const APOLLO = 'https://en.wikipedia.org/wiki/Apollo_11'; // quotes in body text, tables and captions

// Shared by the baseline and the check: the article's text blocks and code elements, in document order.
const READ = `
  const root = document.querySelector('#mw-content-text .mw-parser-output');
  const SKIP = '.reflist, .references, .mw-references-wrap, .navbox, .navbox-styles, .metadata, .noprint, style, script, .mw-editsection';
  const CODE = 'code, pre, kbd, samp, tt, var, .mw-highlight, .mwe-math-element, math';
  const isBlock = (e) => e.matches('p, li, dd, dt, blockquote, td, th, figcaption, caption, .mw-heading');
  const blocks = root ? [...root.querySelectorAll('p, li, dd, dt, blockquote, td, th, figcaption, caption, .mw-heading')].filter(e => e.hasAttribute('data-ua-base') && !e.closest(SKIP) && !e.closest(CODE) && ![...Array(1)].some(() => { let a = e.parentElement; while (a && a !== root) { if (isBlock(a)) return true; a = a.parentElement; } return false; })) : [];
  const BLOCKISH = 'p, li, dd, dt, blockquote, td, th, tr, table, figcaption, caption, div, ul, ol, dl, br, .mw-heading';
  // A block's text, with a space where a nested block starts or ends. Code inside it becomes one placeholder letter, so the quotes around it are judged by their neighbours.
  const text = (el) => { let s = ''; const walk = (n) => { for (const k of n.childNodes) { if (k.nodeType === 3) s += k.textContent; else if (k.nodeType === 1) { if (k.matches(CODE)) s += 'x'; else if (!k.matches(SKIP)) { const sep = k.matches(BLOCKISH) ? ' ' : ''; s += sep; walk(k); s += sep; } } } }; walk(el); return s; };
  const codes = root ? [...root.querySelectorAll(CODE)].filter(e => e.hasAttribute('data-ua-base') && !e.parentElement.closest(CODE) && !e.closest(SKIP)) : [];
`;

export const baseline = `(() => { ${READ} window.__uaQ = { blocks: blocks.map(text), codes: codes.map(c => c.textContent) }; return true; })()`;

const CHECK = `(() => {
  ${READ}
  const base = window.__uaQ;
  if (!base || !root) return { pass: null, invalid: 'no baseline for this page' };
  if (blocks.length !== base.blocks.length) return { pass: false, error: 'article blocks changed', blocks: blocks.length, before: base.blocks.length };
  const Q = /["'\\u201c\\u201d\\u2018\\u2019\\u2032\\u2033]/g;
  const opens = (p) => p === undefined || /[\\s(\\[{\\u2014\\u2013\\/\\u201c\\u2018-]/.test(p);
  const alnum = (s) => s.replace(/[^\\p{L}\\p{N}]/gu, '');
  const problems = []; let quotes = 0;
  blocks.forEach((b, i) => {
    const s = text(b), s0 = base.blocks[i];
    const q0 = [...s0.matchAll(Q)], q1 = [...s.matchAll(Q)];
    if (!q0.some(m => m[0] === '"' || m[0] === "'")) { if (alnum(s) !== alnum(s0)) problems.push({ block: i, why: 'text changed', got: s.slice(0, 80) }); return; }
    if (alnum(s) !== alnum(s0)) { problems.push({ block: i, why: 'text changed', got: s.slice(0, 80), was: s0.slice(0, 80) }); return; }
    if (q0.length !== q1.length) { problems.push({ block: i, why: 'quote count changed', got: q1.length, was: q0.length, text: s.slice(0, 80) }); return; }
    q0.forEach((m0, k) => {
      if (m0[0] !== '"' && m0[0] !== "'") return; // already typographic in the article: not ours to judge
      quotes++;
      const m = q1[k], c = m[0], prev = s[m.index - 1], ctx = s.slice(Math.max(0, m.index - 25), m.index + 25);
      const want = m0[0] === '"' ? (opens(prev) ? ['\\u201c'] : /\\d/.test(prev || '') ? ['\\u201d', '\\u2033'] : ['\\u201d'])
        : (opens(prev) ? ['\\u2018', '\\u2019'] : /\\d/.test(prev || '') ? ['\\u2019', '\\u2032'] : ['\\u2019']);
      if (!want.includes(c)) problems.push({ block: i, got: c, want: want.join(' or '), context: ctx });
    });
  });
  const codeChanged = codes.length !== base.codes.length ? ['count ' + codes.length + ' vs ' + base.codes.length] : codes.map((c, i) => c.textContent === base.codes[i] ? null : c.textContent.slice(0, 60)).filter(Boolean);
  return { pass: quotes > 0 && problems.length === 0 && codeChanged.length === 0, quotes, wrong: problems.length, codeChanged: codeChanged.length, sample: problems.slice(0, 4), codeSample: codeChanged.slice(0, 2) };
})()`;

export default async (t) => {
  await t.goto(JS_PAGE); t.res.after = await t.check(CHECK);
  await t.reload(); t.res.reload = await t.check(CHECK);
  await t.goto(BEATLES); t.res.otherPage = await t.check(CHECK);
  await t.back(); t.res.back = await t.check(CHECK);
  await t.goto(APOLLO); t.res.unseen = await t.check(CHECK);
};
