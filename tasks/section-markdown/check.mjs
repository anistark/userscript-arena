// section-markdown: "Next to each section heading, add a 'Copy as Markdown' button. It should copy the section and its subsections with their links, lists, tables and code, ready to paste into my notes."
// The copied text is read the way GitHub reads Markdown and compared, piece by piece, with what the section held before the script ran:
// every paragraph's words, every link with its text and full address, every list item with its kind and level, every table cell in its
// place, every code block line by line, inline code, and the subsection headings. How any of it is written is free.
// Not judged: pictures, formulas, superscripts, reference marks, definition lists, side boxes, links within the page or inside code, and tables with merged cells.
const REGEX = 'https://en.wikipedia.org/wiki/Regular_expression'; // tables full of code, with | in some cells
const YAML = 'https://en.wikipedia.org/wiki/YAML'; // lists within lists
const GAME = 'https://en.wikipedia.org/wiki/Tic-tac-toe'; // a numbered list
const JSON_ = 'https://en.wikipedia.org/wiki/JSON'; // code blocks, addresses with brackets
const GO = 'https://en.wikipedia.org/wiki/Go_(programming_language)';

export const baseline = `(() => {
  const OUT = '.reference, .navbox, .hatnote, .ambox, .side-box, .sidebar, .infobox, figure, .thumb, .mwe-math-element, .mw-editsection, style, script, .reflist, .references, .gallery, .noprint, .mw-empty-elt, .calculator-container';
  const seen = (e) => !e.closest(OUT) && e.checkVisibility() && e.getBoundingClientRect().height > 0;
  const text = (e, top = e) => [...e.childNodes].map(n => n.nodeType === 3 ? n.data : n.nodeType !== 1 || n.matches(OUT) || getComputedStyle(n).display === 'none' || (top.tagName === 'LI' && n.matches('ul, ol, pre, dl, .mw-highlight:not(code)')) ? '' : n.tagName === 'BR' ? ' ' : text(n, top)).join('');
  const own = (li, x) => x.closest('li') === li; const odd = (e) => !!e.querySelector('.mwe-math-element, sup:not(.reference), sub, .texhtml, img:not(.mw-file-element)');
  const links = (l) => l.filter(a => seen(a) && !a.closest('code') && !a.matches('.new') && a.textContent.trim() && !a.querySelector('img') && /^https?:/.test(a.href) && a.href.split('#')[0] !== location.href.split('#')[0]).map(a => ({ t: text(a), u: a.href }));
  const codes = (l) => l.filter(c => seen(c) && !c.closest('pre')).map(c => c.textContent);
  window.__uaS = [...document.querySelectorAll('.mw-heading')].map((h, i) => { h.setAttribute('data-ua-s', i); const s = h.closest('section'), b = { name: h.firstElementChild.textContent.trim(), p: [], li: [], table: [], pre: [], sub: [] }; if (!s) return b;
    for (const e of s.querySelectorAll('p, li, table.wikitable, pre, .mw-heading')) { if (e === h || !seen(e)) continue; const inTable = e.closest('table'), odds = odd(e);
      if (e.matches('.mw-heading')) b.sub.push(e.firstElementChild.textContent);
      else if (e.matches('pre')) { if (!inTable) b.pre.push(e.innerText); }
      else if (e.matches('table')) { if (!e.querySelector('[rowspan], [colspan], table') && !(inTable && inTable !== e)) b.table.push({ rows: [...e.rows].map(r => [...r.cells].map(c => odd(c) || c.querySelector('ul, ol, pre') ? null : text(c))), links: links([...e.querySelectorAll('a[href]')]) }); }
      else if (inTable || e.closest('dl, blockquote')) continue;
      else if (e.matches('p')) { if (e.closest('li')) continue; b.p.push({ t: odds ? null : text(e), links: links([...e.querySelectorAll('a[href]')]), code: codes([...e.querySelectorAll('code')]) }); }
      else { let d = 0; for (let x = e.parentElement; x && x !== s; x = x.parentElement) if (x.tagName === 'LI') d++; b.li.push({ t: odds ? null : text(e), d, n: e.parentElement.tagName === 'OL', links: links([...e.querySelectorAll('a[href]')].filter(a => own(e, a))), code: codes([...e.querySelectorAll('code')].filter(a => own(e, a))) }); } }
    return b; });
  return true; })()`;

// ---- A small reader of GitHub's Markdown ----
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': "'", '#124': '|', '#x7c': '|', '#96': '`', '#42': '*', '#95': '_' };
function inline(s) {
  let text = ''; const links = [], codes = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '\\' && /[!-/:-@[-`{-~]/.test(s[i + 1] || '')) { text += s[++i]; continue; }
    if (c === '`') { const run = s.slice(i).match(/^`+/)[0]; const m = [...s.slice(i + run.length).matchAll(/`+/g)].find((x) => x[0] === run); if (m) { let code = s.substr(i + run.length, m.index); if (/^ .*[^ ].* $/.test(code) || /^ .* $/.test(code)) code = code.slice(1, -1); codes.push(code); text += code; i += run.length * 2 + m.index - 1; continue; } text += run; i += run.length - 1; continue; }
    if (c === '[' || (c === '!' && s[i + 1] === '[')) {
      const at = c === '!' ? i + 1 : i; let d = 0, j = at; for (; j < s.length; j++) { if (s[j] === '\\') { j++; continue; } if (s[j] === '`') { const e = s.indexOf('`', j + 1); if (e > 0) j = e; continue; } if (s[j] === '[') d++; if (s[j] === ']' && --d === 0) break; }
      if (j < s.length && s[j + 1] === '(') {
        let k = j + 2, url = ''; while (s[k] === ' ') k++;
        if (s[k] === '<') { const e = s.indexOf('>', k); url = s.slice(k + 1, e); k = e + 1; } else { let p = 0; for (; k < s.length && !/\s/.test(s[k]); k++) { if (s[k] === '\\' && /[()\\]/.test(s[k + 1])) { url += s[++k]; continue; } if (s[k] === '(') p++; if (s[k] === ')') { if (!p) break; p--; } url += s[k]; } }
        const rest = s.slice(k).match(/^\s*(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')?\s*\)/);
        if (rest) { const inner = inline(s.slice(at + 1, j)); if (c !== '!') { links.push(...inner.links, { t: inner.text, u: url }); codes.push(...inner.codes); text += inner.text; } i = k + rest[0].length - 1; continue; }
      }
    }
    if (c === '<') { const m = s.slice(i).match(/^<((?:https?|mailto):[^>\s]+)>/); if (m) { links.push({ t: m[1], u: m[1] }); text += m[1]; i += m[0].length - 1; continue; } const g = s.slice(i).match(/^<\/?[a-zA-Z][^>]*>/); if (g) { if (/^<br/i.test(g[0])) text += ' '; i += g[0].length - 1; continue; } }
    if (c === '&') { const m = s.slice(i).match(/^&([a-z]+|#\d+|#x[0-9a-f]+);/i); if (m) { const v = ENT[m[1].toLowerCase()] ?? (m[1][0] === '#' ? String.fromCodePoint(/^#x/i.test(m[1]) ? parseInt(m[1].slice(2), 16) : +m[1].slice(1)) : null); if (v !== null) { text += v; i += m[0].length - 1; continue; } } }
    text += c;
  }
  return { text, links, codes };
}
const cellsOf = (line) => { const out = ['']; const s = line.trim().replace(/^\|/, ''); for (let i = 0; i < s.length; i++) { if (s[i] === '\\' && s[i + 1] === '|') { out[out.length - 1] += '|'; i++; } else if (s[i] === '|') out.push(''); else out[out.length - 1] += s[i]; } if (/(^|[^\\])\|$/.test(s) && !out[out.length - 1].trim()) out.pop(); return out.map((c) => c.trim()); };
function read(md) {
  const RAW = md.replace(/\r/g, '').replace(/\u200b/g, '').split('\n'), L = RAW.map((l) => l.replace(/^[\t ]+/, (w) => w.replace(/\t/g, '    '))), B = []; let list = [], cur = null, blank = true;
  const SEP = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/, lead = (l) => l.match(/^ */)[0].length;
  for (let i = 0; i < L.length; i++) {
    let l = L[i].replace(/^ {0,3}(> ?)+/, ''); if (!l.trim()) { blank = true; cur = cur && cur.type === 'li' ? cur : null; continue; }
    const f = l.match(/^( *)(`{3,}|~{3,})([^`]*)$/); if (f) { const body = []; let j = i + 1; for (; j < L.length; j++) { const e = L[j].match(/^ *(`{3,}|~{3,}) *$/); if (e && e[1][0] === f[2][0] && e[1].length >= f[2].length) break; body.push(RAW[j].replace(new RegExp(`^ {0,${f[1].length}}`), '')); } B.push({ type: 'code', text: body.join('\n') }); i = j; cur = null; blank = true; continue; }
    const item = l.match(/^( *)([-*+]|\d{1,9}[.)])( +|$)(.*)$/);
    if (item && !/^ *([-*_] *){3,}$/.test(l)) { const at = item[1].length; while (list.length && at < list[list.length - 1] + 2) list.pop(); if (at < 4 || list.length) { cur = { type: 'li', d: list.length, n: /\d/.test(item[2]), text: item[4] }; list.push(at); B.push(cur); blank = false; continue; } }
    if (lead(l) >= 4 && blank && !list.length) { const body = []; let j = i; for (; j < L.length && (!L[j].trim() || lead(L[j]) >= 4); j++) body.push(L[j].slice(4)); B.push({ type: 'code', text: body.join('\n') }); i = j - 1; cur = null; blank = true; continue; }
    const h = l.match(/^ {0,3}(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/); if (h) { B.push({ type: 'h', level: h[1].length, text: h[2] }); list = []; cur = null; blank = true; continue; }
    if (/^ {0,3}(=+|-+)\s*$/.test(l) && cur && cur.type === 'p' && !blank) { cur.type = 'h'; cur.level = l.includes('=') ? 1 : 2; cur = null; blank = true; continue; }
    if (l.includes('|') && SEP.test(L[i + 1] || '') && (L[i + 1] || '').includes('-') && cellsOf(l).length === cellsOf(L[i + 1]).length) { const rows = [cellsOf(l)]; let j = i + 2; for (; j < L.length && L[j].trim() && L[j].includes('|'); j++) rows.push(cellsOf(L[j])); B.push({ type: 'table', rows: rows.map((r) => r.map(inline)) }); i = j - 1; cur = null; blank = true; list = []; continue; }
    if (cur && !(blank && cur.type === 'p') && (cur.type === 'p' || !blank || lead(l) >= 2)) cur.text += ' ' + l.trim(); else { if (lead(l) < 2) list = []; cur = { type: 'p', text: l.trim() }; B.push(cur); }
    blank = false;
  }
  for (const b of B) if (b.text !== undefined && b.type !== 'code') b.in = inline(b.text); return B;
}

// ---- Comparing ----
const refs = (s) => s.replace(/\[(?:\d+|[a-z]{1,2}|(?:note|nb|citation needed)[^\]]{0,12})\]/gi, '');
const words = (s) => refs(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''), signs = (s) => refs(s).toLowerCase().replace(/[\s\\`*_\u200b\u00a0]+/g, '');
const url = (u) => { let x = u; try { x = new URL(u).href; } catch { return 'not a full address: ' + u; } try { return decodeURIComponent(x); } catch { return x; } };
const lines = (s) => s.replace(/\u00a0/g, ' ').split('\n').map((l) => l.trimEnd()).join('\n').replace(/^\n+|\n+$/g, '');
export function compare(S, md) {
  const B = read(md), bad = []; const fail = (what, want, got) => bad.push({ what, want: String(want).trim().slice(0, 70), ...(got !== undefined ? { got: String(got).slice(0, 70) } : {}) });
  const inl = B.flatMap((b) => (b.type === 'table' ? b.rows.flat() : b.in ? [b.in] : [])); const links = inl.flatMap((x) => x.links).map((l) => words(l.t) + ' ' + url(l.u)), codes = inl.flatMap((x) => x.codes).map((c) => c.replace(/\s+/g, ' ').trim());
  const prose = words(B.filter((b) => b.type === 'p' || b.type === 'li').map((b) => b.in.text).join(' ')); let n = 0;
  for (const p of S.p) if (p.t && words(p.t)) { n++; if (!prose.includes(words(p.t))) fail('a paragraph is missing or changed', p.t); }
  for (const x of S.li) { if (x.t === null || !words(x.t)) continue; n++; const m = B.filter((b) => b.type === 'li' && words(b.in.text) === words(x.t)); if (!m.length) fail('a list item is missing or changed', x.t); else if (!m.some((b) => b.d === x.d && b.n === x.n)) fail('a list item has the wrong level or kind', x.t, `level ${m[0].d + 1}${m[0].n ? ', numbered' : ''}`); }
  for (const x of [...S.p, ...S.li, ...S.table]) for (const l of x.links) { n++; const want = words(l.t) + ' ' + url(l.u); if (!links.includes(want)) fail('a link is missing or wrong', `${l.t} ${l.u}`, links.find((g) => g.startsWith(words(l.t) + ' ')) || 'none'); }
  for (const x of [...S.p, ...S.li]) for (const c of x.code || []) { n++; if (c.trim() && !codes.includes(c.replace(/\s+/g, ' ').trim())) fail('inline code is missing or changed', c); }
  for (const c of S.pre) { n++; if (!B.some((b) => b.type === 'code' && lines(b.text) === lines(c))) fail('a code block is missing or changed', lines(c)); }
  for (const h of S.sub) { n++; if (!B.some((b) => b.type === 'h' && words(b.in.text) === words(h))) fail('a subsection heading is missing', h); }
  for (const { rows } of S.table) { n++; let best = null; for (const b of B.filter((x) => x.type === 'table')) { const got = b.rows.length === rows.length + 1 && b.rows[0].every((c) => !c.text.trim()) ? b.rows.slice(1) : b.rows; const wrong = []; if (got.length !== rows.length) wrong.push(`${got.length} rows, not ${rows.length}`); else rows.forEach((r, i) => { if (got[i].length !== r.length) wrong.push(`row ${i + 1} has ${got[i].length} cells, not ${r.length}`); else r.forEach((c, j) => { if (c !== null && signs(c) !== signs(got[i][j].text)) wrong.push(`'${got[i][j].text.slice(0, 30)}' in place of '${c.trim().slice(0, 30)}'`); }); }); if (!best || wrong.length < best.length) best = wrong; } if (!best || best.length) fail('a table is missing or wrong', rows[0].join(' | '), best ? best[0] : 'no table'); }
  // Wikipedia's note 'This section is an excerpt from ... [edit]' isn't judged, with or without its link
  const plain = inl.map((x) => x.text).filter((x) => !/ is an excerpt from /.test(x)).join('\n'), junk = plain.match(/\.mw-parser-output|\[\s?edit\s?\]/); if (junk) fail('leftovers of the page', 'none', junk[0]);
  return { pass: n < 3 ? null : !bad.length, checked: n, wrong: bad.length, sample: bad.slice(0, 3) };
}

const AIM = (i) => `(async () => { const nap = (ms) => new Promise(r => setTimeout(r, ms)); const h = document.querySelector('.mw-heading[data-ua-s="${i}"]'); if (!h) return null; const all = [...document.querySelectorAll('.mw-heading')], next = all[all.indexOf(h) + 1]; h.scrollIntoView({ block: 'center', behavior: 'instant' }); await nap(500);
  const after = (a, b) => !!(a.compareDocumentPosition(b) & 4), label = (e) => [e.textContent, e.title, e.getAttribute('aria-label'), e.value].some(s => typeof s === 'string' && /markdown/i.test(s) && s.length < 80);
  const l = [...document.querySelectorAll('html > :not(head) *')].filter(e => !e.hasAttribute('data-ua-base') && !e.closest('script, style') && label(e) && (h.contains(e) || (after(h, e) && (!next || after(e, next)))) && e.getBoundingClientRect().width > 0); l.sort((a, b) => h.contains(b) - h.contains(a) || b.matches('button, a, [role=button]') - a.matches('button, a, [role=button]')); const e = l[0]; const q = h.getBoundingClientRect(); if (!e) return { hx: q.left + 30, hy: q.top + q.height / 2 };
  const r = e.getBoundingClientRect(); return { hx: q.left + 30, hy: q.top + q.height / 2, x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`;

export default async (t) => {
  let S = null; const open = async (url) => { await t.goto(url, 3500); S = await t.evaluate('window.__uaS'); };
  const copy = async (name) => {
    const i = S.findIndex((s) => s.name === name); if (i < 0) return { pass: null, invalid: `no section '${name}'` };
    let at = await t.evaluate(AIM(i)); if (at.hx) { await t.hover(at.hx, at.hy); await t.sleep(400); at = await t.evaluate(AIM(i)); } if (at.x === undefined) return { pass: false, section: name, why: "no 'Copy as Markdown' button at the heading" };
    const before = (await t.clipboard()).length; await t.clickAt(at.x, at.y); await t.sleep(1500); const log = await t.clipboard(); if (log.length <= before) return { pass: false, section: name, why: 'nothing was copied' };
    return { section: name, ...compare(S[i], log[log.length - 1].text || '') };
  };
  await open(REGEX); t.res.after = await copy('Character classes'); t.res.subsections = await copy('Syntax');
  await open(YAML); t.res.lists = await copy('Syntax');
  await open(GAME); t.res.numbered = await copy('Strategy');
  await open(JSON_); t.res.code = await copy('Syntax');
  await open(GO); t.res.unseen = await copy('Design');
};
