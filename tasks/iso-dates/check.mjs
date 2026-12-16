// iso-dates: "Show every full date in the article as 2021-03-12 instead of '12 March 2021' or 'March 12, 2021', references
// included. Leave date ranges like '3–5 May 2021' and partial dates like 'March 2021' as they are."
// Each text block of the article (body, tables, references, navboxes) is read as one string across its links, and must equal the untouched text with exactly the
// full dates rewritten. A date whose day and month are a link and whose year is plain text still counts as one date.
const APOLLO = 'https://en.wikipedia.org/wiki/Apollo_11'; // month-first dates, in body text, tables and the infobox
const BEATLES = 'https://en.wikipedia.org/wiki/The_Beatles'; // day-first dates
const SPACE = 'https://en.wikipedia.org/wiki/Space_Race'; // both orders and many ranges

const READ = `
  const root = document.querySelector('#mw-content-text .mw-parser-output');
  const SKIP = 'style, script, .mw-editsection, .navbox-styles';
  const CODE = 'code, pre, kbd, samp, tt, var, .mw-highlight, .mwe-math-element, math';
  const isBlock = (e) => e.matches('p, li, dd, dt, blockquote, td, th, figcaption, caption, .mw-heading');
  const blocks = root ? [...root.querySelectorAll('p, li, dd, dt, blockquote, td, th, figcaption, caption, .mw-heading')].filter(e => e.hasAttribute('data-ua-base') && !e.closest(SKIP) && !e.closest(CODE) && ![...Array(1)].some(() => { let a = e.parentElement; while (a && a !== root) { if (isBlock(a)) return true; a = a.parentElement; } return false; })) : [];
  const BLOCKISH = 'p, li, dd, dt, blockquote, td, th, tr, table, figcaption, caption, div, ul, ol, dl, br, .mw-heading';
  // A block's text, with a space where a nested block starts or ends. Code inside it becomes one placeholder letter, so the quotes around it are judged by their neighbours.
  const text = (el) => { let s = ''; const walk = (n) => { for (const k of n.childNodes) { if (k.nodeType === 3) s += k.textContent; else if (k.nodeType === 1) { if (k.matches(CODE)) s += 'x'; else if (!k.matches(SKIP)) { const sep = k.matches(BLOCKISH) ? ' ' : ''; s += sep; walk(k); s += sep; } } } }; walk(el); return s; };
  const codes = root ? [...root.querySelectorAll(CODE)].filter(e => e.hasAttribute('data-ua-base') && !e.parentElement.closest(CODE) && !e.closest(SKIP)) : [];
`;

// The rewrite the request asks for, applied to untouched text. A day-first date right after a bare day and a dash or "to"
// ("16–24 July 1969") ends a range and stays.
const ISO = `
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const MO = MONTHS.join('|'), SP = '[ \\\\u00a0]';
  const DMY = new RegExp('(?<!(?<!\\\\d)\\\\d{1,2}' + SP + '?(?:[\\\\u2013\\\\u2014-]|to|and)' + SP + '?)\\\\b(\\\\d{1,2})' + SP + '(' + MO + ')' + SP + '(\\\\d{4})\\\\b', 'g');
  const MDY = new RegExp('\\\\b(' + MO + ')' + SP + '(\\\\d{1,2}),' + SP + '(\\\\d{4})\\\\b', 'g');
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (y, m, d) => y + '-' + pad(MONTHS.indexOf(m) + 1) + '-' + pad(d);
  const rewrite = (s) => s.replace(DMY, (_, d, m, y) => iso(y, m, d)).replace(MDY, (_, m, d, y) => iso(y, m, d));
  // A date that ends a range with month names on both sides ("April 14 to September 3, 2018", "14 April to 3 September 2018")
  // is part of a range, so keeping it is also right
  const RE = '(?:[\\\\u2013\\\\u2014-]|to|and)' + SP + '?)';
  const DMY2 = new RegExp('(?<!\\\\d{1,2}' + SP + '(?:' + MO + ')' + SP + '?' + RE + DMY.source, 'g');
  const MDY2 = new RegExp('(?<!(?:' + MO + ')' + SP + '\\\\d{1,2}' + SP + '?' + RE + MDY.source, 'g');
  const rewriteKeep = (s) => s.replace(DMY2, (_, d, m, y) => iso(y, m, d)).replace(MDY2, (_, m, d, y) => iso(y, m, d));
  // Full dates with abbreviated months ("Nov. 17, 1967", "24 Sep 1970") are full dates too: converting them is also right
  const AB = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const ABR = '(Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\\\\.?';
  const DMYA = new RegExp('\\\\b(\\\\d{1,2})' + SP + ABR + SP + '(\\\\d{4})\\\\b', 'g');
  const MDYA = new RegExp('\\\\b' + ABR + SP + '(\\\\d{1,2}),' + SP + '(\\\\d{4})\\\\b', 'g');
  const isoA = (y, m, d) => y + '-' + pad(AB.indexOf(m.slice(0, 3)) + 1) + '-' + pad(d);
  const abbr = (s) => s.replace(DMYA, (_, d, m, y) => isoA(y, m, d)).replace(MDYA, (_, m, d, y) => isoA(y, m, d));
  const norm = (s) => s.replace(/[\\s\\u00a0]+/g, ' ').trim();
`;

export const baseline = `(() => { ${READ} window.__uaD = blocks.map(text); return true; })()`;

const CHECK = `(() => {
  ${READ}
  ${ISO}
  const base = window.__uaD;
  if (!base || !root) return { pass: null, invalid: 'no baseline for this page' };
  if (blocks.length !== base.length) return { pass: false, error: 'article blocks changed', blocks: blocks.length, before: base.length };
  let dates = 0; const wrong = [];
  blocks.forEach((b, i) => {
    const want = rewrite(base[i]);
    if (want !== base[i]) dates += (base[i].match(DMY) || []).length + (base[i].match(MDY) || []).length;
    const got = norm(text(b));
    const keep = rewriteKeep(base[i]);
    if (![want, keep, abbr(want), abbr(keep)].some((w) => got === norm(w))) { let k = 0; const w = norm(want); while (k < got.length && got[k] === w[k]) k++; wrong.push({ block: i, got: got.slice(Math.max(0, k - 30), k + 40), want: w.slice(Math.max(0, k - 30), k + 40) }); }
  });
  return { pass: dates > 0 && wrong.length === 0, dates, wrongBlocks: wrong.length, sample: wrong.slice(0, 4) };
})()`;

export default async (t) => {
  await t.goto(APOLLO); t.res.after = await t.check(CHECK);
  await t.reload(); t.res.reload = await t.check(CHECK);
  await t.goto(BEATLES); t.res.otherPage = await t.check(CHECK);
  await t.back(); t.res.back = await t.check(CHECK);
  await t.goto(SPACE); t.res.unseen = await t.check(CHECK);
};
