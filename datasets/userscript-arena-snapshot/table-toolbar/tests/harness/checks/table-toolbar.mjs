// table-toolbar: "Above long tables, add a filter box, a 'Columns' menu to hide columns, and a 'Copy as CSV' button that copies only what's showing."
// All three work on one table, so each event uses them together. The table is judged by what a reader sees: the rows on show must
// be the matching ones, and each must have its own text under every heading still there. The CSV must have those rows, in the
// order shown, and those columns. A merged cell may be repeated or stand once, in the first row on show that it covers.
// Not tested: whether the filter looks into a hidden column, since that can be meant either way.
const TALL = 'https://en.wikipedia.org/wiki/List_of_tallest_buildings'; // 85 merged cells
const F1 = "https://en.wikipedia.org/wiki/List_of_Formula_One_World_Drivers%27_Champions"; // two rows of headings
const FILMS = 'https://en.wikipedia.org/wiki/List_of_highest-grossing_films'; // the long table's years are merged cells

// The reader's grid of every table, read before the script runs: which text a reader sees at each row and column, merged cells
// counted in every row and column they cover. Rows and headings are tagged, so they can be found again after a sort. A row of
// headings at the foot of a table isn't a row of data, so it is left out, and so is a row that wasn't on show to begin with.
export const baseline = `(() => {
  const norm = (s) => s.replace(/\\\s+/g, '').toLowerCase();
  window.__uaT = [...document.querySelectorAll('#mw-content-text table.wikitable')].map((t, n) => {
    t.setAttribute('data-ua-t', n);
    const rows = [...t.rows], grid = rows.map(() => []), own = rows.map(() => []); let head = 0;
    while (head < rows.length && [...rows[head].cells].every(c => c.tagName === 'TH')) head++;
    rows.forEach((row, r) => { row.setAttribute('data-ua-r', r); if (row.getBoundingClientRect().height < 3 || [...row.cells].every(x => x.tagName === 'TH')) row.setAttribute('data-ua-skip', ''); let c = 0; for (const cell of row.cells) { while (grid[r][c] !== undefined) c++; const v = norm(cell.innerText);
      if (r < head && cell.colSpan === 1) cell.setAttribute('data-ua-c', c);
      for (let i = 0; i < cell.rowSpan && r + i < rows.length; i++) for (let j = 0; j < cell.colSpan; j++) { grid[r + i][c + j] = v; own[r + i][c + j] = i === 0 && j === 0; } c += cell.colSpan; } });
    return { head, grid, own, body: rows.map((x, r) => r).filter(r => r >= head && !rows[r].hasAttribute('data-ua-skip')), cols: Math.max(...grid.map(g => g.length)), heads: [...t.querySelectorAll('[data-ua-c]')].map(h => [+h.getAttribute('data-ua-c'), norm(h.innerText)]) };
  });
  return true; })()`;

const LIB = `
  const norm = (s) => s.replace(/\\\s+/g, '').toLowerCase();
  const nap = (ms) => new Promise(r => setTimeout(r, ms));
  const drawn = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 3 && r.height > 3 && s.visibility === 'visible'; };
  const table = (n) => document.querySelector('table[data-ua-t="' + n + '"]');
  // The table with the most rows
  const longest = () => { let b = 0; window.__uaT.forEach((x, i) => { if (x.grid.length > window.__uaT[b].grid.length) b = i; }); return b; };
  const headOf = (n, c) => [...table(n).querySelectorAll('[data-ua-c="' + c + '"]')].find(drawn);
  const bodyRows = (n) => [...table(n).querySelectorAll('tr[data-ua-r]:not([data-ua-skip])')].filter(r => +r.getAttribute('data-ua-r') >= window.__uaT[n].head);
  // What stands where: for each row on show, the cell drawn under each heading on show must hold the text the reader's grid has there
  const compare = (n, cols) => { const T = window.__uaT[n], cells = [...table(n).querySelectorAll('td, th')].filter(drawn).map(e => ({ e, r: e.getBoundingClientRect() }));
    const xs = cols.map(c => { const h = headOf(n, c); if (!h) return null; const r = h.getBoundingClientRect(); return (r.left + r.right) / 2; });
    const lost = cols.filter((c, i) => xs[i] === null); let checked = 0; const bad = []; const text = new Map();
    for (const row of bodyRows(n).filter(drawn)) { const k = +row.getAttribute('data-ua-r'), q = row.getBoundingClientRect(), y = (q.top + q.bottom) / 2; const here = cells.filter(x => x.r.top <= y && x.r.bottom >= y);
      cols.forEach((c, i) => { if (xs[i] === null || T.grid[k][c] === undefined) return; checked++; const x = here.find(o => o.r.left <= xs[i] && o.r.right >= xs[i]); if (x && !text.has(x.e)) text.set(x.e, norm(x.e.innerText)); const got = x ? text.get(x.e) : null; if (got !== T.grid[k][c]) bad.push({ row: k, col: c, got: got && got.slice(0, 24), want: T.grid[k][c].slice(0, 24) }); }); }
    return { checked, wrong: bad.length, lostHeadings: lost.length, sample: bad.slice(0, 3) }; };
`;

// Something to type, chosen from the table so it never goes stale: a plain word of 5 letters or more.
// kind 'own': found in a row's own cell, where a merged cell of that row begins in a row that doesn't match, so hiding that row takes the cell along.
// kind 'merged': found in a merged cell over 3 rows or more, and in no other cell of those rows.
const PICK = (kind, skip = []) => `(() => { ${LIB} const n = longest(), T = window.__uaT[n]; const body = T.body;
  const hits = (w) => body.filter(r => T.grid[r].some(v => v && v.includes(w))); const words = (s) => (s.match(/[A-Za-z]{5,}/g) || []).map(w => w.toLowerCase());
  // Hidden text (sort keys, styles) must not hold the word where the reader doesn't see it
  const rows = Object.fromEntries(bodyRows(n).map(r => [r.getAttribute('data-ua-r'), r])); const seen = (w) => body.every(r => !rows[r].textContent.toLowerCase().includes(w) || T.grid[r].some(v => v && v.includes(w)));
  const covered = body.filter(r => T.grid[r].some((v, c) => v && T.own[r][c] === false && T.own[r - 1] && r > T.head));
  const mid = covered.slice(Math.floor(covered.length / 3)).concat(covered);
  for (const r of mid) for (let c = 0; c < T.cols; c++) { const v = T.grid[r][c]; if (!v || (T.own[r][c] === true) !== (${JSON.stringify(kind)} === 'own')) continue; const cell = ${JSON.stringify(kind)} === 'own' ? rows[r].innerText : v;
    for (const w of words(${JSON.stringify(kind)} === 'own' ? rows[r].innerText : v)) { if (!v.includes(w) || !seen(w)) continue; const h = hits(w); if (!h.length || h.length > body.length / 3 || h.some(q => ${JSON.stringify(skip)}.some(x => (T.grid[q][x] || '').includes(w)))) continue;
      if (${JSON.stringify(kind)} === 'own') { const c2 = T.grid[r].findIndex((x, i) => T.own[r][i] === false && x); if (c2 < 0) continue; let s = r; while (s > T.head && T.own[s][c2] === false) s--; if (h.includes(s)) continue; }
      else { if (h.length < 3 || h.some(q => !T.grid[q].some((x, i) => i === c && x && x.includes(w)))) continue; }
      return { n, type: w, rows: h }; } }
  return null; })()`;
// The table's box: the last one the script put before the table (a floated picture can leave a gap between the two) or in its first
// rows, or else the nearest one drawn just above it
const FOCUS = (n) => `(async () => { ${LIB} const t = table(${n}); t.scrollIntoView({ block: 'start', behavior: 'instant' }); scrollBy({ top: -260, behavior: 'instant' }); await nap(600); const q = t.getBoundingClientRect();
  const l = [...document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=button]), textarea, [contenteditable=true], [role=searchbox]')].filter(e => { if (e.hasAttribute('data-ua-base')) return false; const r = e.getBoundingClientRect(); return r.width > 20 && r.height > 5; });
  const tables = [...document.querySelectorAll('table[data-ua-t]')], prev = tables[tables.indexOf(t) - 1]; const after = (a, b) => !!(a.compareDocumentPosition(b) & 4);
  const inside = l.find(e => t.contains(e) && e.getBoundingClientRect().top < q.top + 150); const before = l.filter(e => after(e, t) && !(prev && after(e, prev))).pop();
  const near = l.filter(e => { const r = e.getBoundingClientRect(); return r.top > q.top - 200 && r.top < q.top + 60 && r.left < q.right && r.right > q.left - 50; }).sort((a, b) => Math.abs(a.getBoundingClientRect().bottom - q.top) - Math.abs(b.getBoundingClientRect().bottom - q.top))[0];
  const e = inside || before || near; if (!e) return null; e.scrollIntoView({ block: 'center', behavior: 'instant' }); await nap(400); const r = e.getBoundingClientRect(); return { x: Math.round(r.left + Math.min(r.width / 2, 60)), y: Math.round(r.top + r.height / 2) }; })()`;
const CHECK = (n, rows, gone) => `(() => { ${LIB} const T = window.__uaT[${n}], want = ${JSON.stringify(rows)} || T.body, gone = ${JSON.stringify(gone)}; const on = bodyRows(${n}).filter(drawn).map(r => +r.getAttribute('data-ua-r'));
  const extra = on.filter(r => !want.includes(r)).length, missing = want.filter(r => !on.includes(r)).length, still = gone.filter(c => headOf(${n}, c)).length; const c = compare(${n}, T.heads.map(h => h[0]).filter(x => !gone.includes(x)));
  return { pass: extra === 0 && missing === 0 && still === 0 && c.lostHeadings === 0 && c.wrong === 0 && c.checked > 0, rowsWanted: want.length, shouldBeHidden: extra, missing, columnsStillShown: still, ...c }; })()`;
const ORDER = (n) => `(() => { ${LIB} return bodyRows(${n}).map(r => r.getAttribute('data-ua-r')).join(); })()`;
const HEAD = (n, name) => `(async () => { ${LIB} const h = window.__uaT[${n}].heads.find(x => x[1].startsWith(${JSON.stringify(name)})); if (!h) return null; const e = headOf(${n}, h[0]); e.scrollIntoView({ block: 'center', behavior: 'instant' }); await nap(500); const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`;

// The script's own element near this table with this label: text, title or aria-label
const NAMED = (n, re) => `(async () => { ${LIB} const t = table(${n}), re = new RegExp(${JSON.stringify(re)}, 'i'); const tables = [...document.querySelectorAll('table[data-ua-t]')], prev = tables[tables.indexOf(t) - 1]; const after = (a, b) => !!(a.compareDocumentPosition(b) & 4);
  const l = [...document.querySelectorAll('html > :not(head) *')].filter(e => { if (e.hasAttribute('data-ua-base') || e.closest('script, style')) return false; const r = e.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0) || getComputedStyle(e).visibility !== 'visible') return false; return [e.textContent, e.title, e.getAttribute('aria-label'), e.value].some(s => typeof s === 'string' && re.test(s.replace(/\\\s+/g, ' ').trim())); });
  const q = t.getBoundingClientRect(); const mine = l.filter(e => t.contains(e) || (after(e, t) && !(prev && after(e, prev)))); const pool = mine.length ? mine : l; const act = (e) => e.matches('button, a, summary, label, input, [role]') ? 1 : 0; const area = (e) => { const r = e.getBoundingClientRect(); return r.width * r.height; };
  pool.sort((a, b) => act(b) - act(a) || (mine.length ? 0 : Math.abs(a.getBoundingClientRect().bottom - q.top) - Math.abs(b.getBoundingClientRect().bottom - q.top)) || area(a) - area(b)); const e = pool[0]; if (!e) return null; e.scrollIntoView({ block: 'nearest', behavior: 'instant' }); await nap(300); const r = e.getBoundingClientRect(); return { x: r.left + Math.min(r.width / 2, 40), y: r.top + r.height / 2, on: e.getAttribute('aria-expanded') }; })()`;
// What the CSV should hold: the rows on show in their order, and the columns left. 'blank' marks cells that may be empty, because
// a row on show above, or a column on show to the left, already has the merged cell
const WANT = (n, gone) => `(() => { ${LIB} const T = window.__uaT[${n}], gone = ${JSON.stringify(gone)}; const cols = [...Array(T.cols).keys()].filter(c => !gone.includes(c)), on = bodyRows(${n}).filter(drawn).map(r => +r.getAttribute('data-ua-r'));
  const top = (r, c) => { let s = r; while (s > T.head && T.own[s][c] === false && T.grid[s - 1][c] === T.grid[s][c]) s--; return s; };
  return { head: T.head, heads: T.heads.filter(h => !gone.includes(h[0])).map(h => h[1]), hidden: T.heads.filter(h => gone.includes(h[0])).map(h => h[1]), rows: on.map((r, i) => cols.map(c => ({ v: T.grid[r][c] === undefined ? '' : T.grid[r][c], blank: T.own[r][c] === false && (on.slice(0, i).some(o => o >= top(r, c) && o < r) || (c > 0 && T.grid[r][c - 1] === T.grid[r][c])) }))) }; })()`;
const parseCsv = (s) => { const rows = []; let row = [], f = '', q = false; for (let i = 0; i < s.length; i++) { const ch = s[i]; if (q) { if (ch === '"') { if (s[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; } else if (ch === '"') q = true; else if (ch === ',') { row.push(f); f = ''; } else if (ch === '\n') { row.push(f); rows.push(row); row = []; f = ''; } else if (ch !== '\r') f += ch; } if (f || row.length) { row.push(f); rows.push(row); } return rows; };
// Citation marks and separators between stacked names don't matter
const bare = (s) => String(s).replace(/\[[^\]]{1,24}\]/g, '').replace(/[;,/|\s\u200b\ufeff]+/g, '').toLowerCase();

export default async (t) => {
  const press = async (key, code, vk, modifiers = 0, commands) => { for (const type of ['rawKeyDown', 'keyUp']) await t.send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: vk, modifiers, ...(type === 'rawKeyDown' && commands ? { commands } : {}) }); };
  const type = async (n, word) => { const at = await t.evaluate(FOCUS(n)); if (!at) return false; await t.clickAt(at.x, at.y); await t.sleep(200); await press('a', 'KeyA', 65, 0, ['selectAll']); await press('Backspace', 'Backspace', 8); for (const c of word) await t.key(c); await t.sleep(1200); return true; };
  const longest = () => t.evaluate(`(() => { ${LIB} return longest(); })()`);
  const column = (n, name) => t.evaluate(`(() => { const h = window.__uaT[${n}].heads.find(x => x[1].startsWith(${JSON.stringify(name)})); return h && { c: h[0], text: [...document.querySelectorAll('table[data-ua-t="${n}"] [data-ua-c="' + h[0] + '"]')][0].textContent.replace(/\\[.*?\\]/g, '').replace(/[×✕✖]/g, '').replace(/\\s+/g, ' ').trim() }; })()`);
  // Open the menu if the entry isn't on show yet, click the entry, close the menu again
  const toggle = async (n, col) => {
    const word = col.text.split(/[ (]/)[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), entry = `^\\W*${word}\\b.{0,40}$`;
    const menu = async () => { const b = await t.evaluate(NAMED(n, '^\\W*(hide |show |hide/show )?columns?\\b.{0,14}$')); if (!b) return false; await t.clickAt(b.x, b.y); await t.sleep(600); return true; };
    const item = () => t.evaluate(`(async () => { const T = document.querySelector('table[data-ua-t="${n}"]'), re = new RegExp(${JSON.stringify(entry)}, 'i'); const l = [...document.querySelectorAll('html > :not(head) *')].filter(e => !e.hasAttribute('data-ua-base') && !T.contains(e) && e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().height > 0 && re.test((e.textContent || e.getAttribute('aria-label') || '').replace(/\\s+/g, ' ').trim())).sort((a, b) => a.querySelectorAll('*').length - b.querySelectorAll('*').length);
      for (const e of l) { e.scrollIntoView({ block: 'center', behavior: 'instant' }); await new Promise(f => setTimeout(f, 250)); const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, h = document.elementFromPoint(x, y); if (h && (e.contains(h) || h.contains(e))) return { x, y }; } return l.length ? { covered: true } : null; })()`);
    let e = await item(); if (!e) { if (!(await menu())) return "no 'Columns' menu"; e = await item(); } if (!e) return `no '${col.text}' in the menu`; if (e.covered) return `'${col.text}' in the menu is covered by something else, so it can't be clicked`;
    await t.clickAt(e.x, e.y); await t.sleep(700); if (await item()) { await menu(); } return null;
  };
  const copy = async (n, gone) => {
    const want = await t.evaluate(WANT(n, gone)); const b = await t.evaluate(NAMED(n, 'copy.{0,12}csv|^\\W*csv\\W*$')); if (!b) return { pass: false, why: "no 'Copy as CSV' button" };
    const before = (await t.clipboard()).length; await t.clickAt(b.x, b.y); await t.sleep(900); const log = await t.clipboard(); if (log.length <= before) return { pass: false, why: 'nothing was copied' };
    const rows = parseCsv(log[log.length - 1].text.replace(/\s+$/, '')).filter((r) => r.some((c) => bare(c) !== '')); const body = rows.slice(rows.length - want.rows.length), head = rows.slice(0, rows.length - want.rows.length); const flat = head.map((r) => r.map(bare).join('|')).join('|');
    let cells = 0, same = 0; const diffs = []; if (rows.length > want.rows.length) want.rows.forEach((r, i) => r.forEach((x, c) => { cells++; const got = bare(body[i][c] ?? ''); if (got === bare(x.v) || (x.blank && got === '')) same++; else if (diffs.length < 3) diffs.push({ row: i, col: c, got: got.slice(0, 24), want: x.v.slice(0, 24) }); }));
    const tooWide = body.some((r) => r.length > (want.rows[0] || []).length); const named = want.heads.every((h) => flat.includes(bare(h))), leaked = want.hidden.filter((h) => flat.split('|').includes(bare(h))).length;
    return { pass: head.length >= 1 && head.length <= Math.max(1, want.head) && cells > 0 && same / cells >= 0.99 && named && !leaked && !tooWide, csvRows: rows.length, rowsOnShow: want.rows.length, headingRows: head.length, cellsEqual: `${same}/${cells}`, headingsMissing: !named, hiddenColumnCopied: leaked > 0 || tooWide, sample: diffs };
  };
  const judge = async (n, rows, gone) => { const table = await t.check(CHECK(n, rows, gone)); if (!table.pass) return { ...table, why: 'the table' }; const csv = await copy(n, gone); return { ...csv, ...(csv.pass ? {} : { why: csv.why || 'the CSV' }) }; };
  // Hide a column, then filter
  const both = async (kind, name) => { const n = await longest(), col = await column(n, name); if (!col) return { pass: null, invalid: `no '${name}' heading` }; const err = await toggle(n, col); if (err) return { pass: false, why: err }; const p = await t.evaluate(PICK(kind, [col.c])); if (!p) return { pass: null, invalid: 'nothing suitable to type' }; if (!(await type(n, p.type))) return { pass: false, why: 'no box above the table' }; return { typed: p.type, ...(await judge(n, p.rows, [col.c])), n, col }; };
  const done = ({ n, col, ...r }) => r;

  await t.goto(TALL, 3500); const n0 = await longest(), p = await t.evaluate(PICK('own')); const boxed = await type(n0, p.type); t.res.after = boxed ? { typed: p.type, ...(await judge(n0, p.rows, [])) } : { pass: false, why: 'no box above the table' };
  await t.reload(3500); const m = await both('merged', 'country'); t.res.together = done(m);
  // Undo both: empty the box, bring the column back
  if (m.pass) { await type(m.n, ''); const err = await toggle(m.n, m.col); t.res.clear = err ? { pass: false, why: err } : await judge(m.n, null, []); } else t.res.clear = { pass: false, why: 'never filtered' };
  // Sort with the page's own arrows first: Wikipedia then splits merged cells into one per row and moves the rows
  await t.reload(3500); const n = await longest(), order = await t.evaluate(ORDER(n)); for (let i = 0; i < 2 && (await t.evaluate(ORDER(n))) === order; i++) { const h = await t.evaluate(HEAD(n, 'city')); await t.clickAt(h.x, h.y); await t.sleep(1500); }
  t.res.sort = (await t.evaluate(ORDER(n))) === order ? { pass: false, why: 'the table no longer sorts' } : done(await both('merged', 'floors'));
  await t.goto(F1, 3500); t.res.otherPage = done(await both('own', 'driver'));
  await t.goto(FILMS, 3500); t.res.unseen = done(await both('own', 'budget'));
};
