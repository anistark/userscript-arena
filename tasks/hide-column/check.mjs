// hide-column: "Let me hide any column of a table by clicking a small × in its heading."
// Judged by what a reader sees: under every heading still on show, each row must have the text it had before, wherever the script
// put it. So hiding cells, taking them out, narrowing merged cells or drawing the table anew are all judged alike.
const TALL = 'https://en.wikipedia.org/wiki/List_of_tallest_buildings'; // 85 merged cells
const F1 = "https://en.wikipedia.org/wiki/List_of_Formula_One_World_Drivers%27_Champions"; // two rows of headings
const NOBEL = 'https://en.wikipedia.org/wiki/List_of_Nobel_laureates_in_Physics'; // cells merged across rows and across columns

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

// Where to point: the column's heading, brought into view
const POINT = (name) => `(async () => { ${LIB} const n = longest(), h = window.__uaT[n].heads.find(x => x[1].startsWith(${JSON.stringify(name)})); if (!h) return null; const e = headOf(n, h[0]); if (!e) return null;
  e.scrollIntoView({ block: 'center', behavior: 'instant' }); await nap(500); const r = e.getBoundingClientRect(); return { n, col: h[0], x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`;
// Where to click to sort: the heading's middle, or the nearest part of it that is the page's own if the script's × is there
const SORTER = (n, c) => `(() => { ${LIB} const h = headOf(${n}, ${c}), r = h.getBoundingClientRect(), mx = r.left + r.width / 2, my = r.top + r.height / 2; const at = [];
  for (let x = r.left + 4; x < r.right - 3; x += 4) for (let y = r.top + 4; y < r.bottom - 3; y += 4) at.push([x, y]); at.sort((a, b) => Math.hypot(a[0] - mx, a[1] - my) - Math.hypot(b[0] - mx, b[1] - my));
  const own = ([x, y]) => { const e = document.elementFromPoint(Math.round(x), Math.round(y)); return e && h.contains(e) && e.hasAttribute('data-ua-base') && !e.closest('a, button'); }; const [x, y] = [[mx, my], ...at].find(own) || [mx, my]; return { x: Math.round(x), y: Math.round(y) }; })()`;
// The script's × in that heading: its own clickable element, one labelled like a × or 'hide' first, then the smallest
const CROSS = (n, c) => `(() => { ${LIB} const r = headOf(${n}, ${c}).getBoundingClientRect(); const label = (e) => [e.textContent, e.title, e.getAttribute('aria-label')].join(' ');
  const l = [...document.querySelectorAll('html > :not(head), html > :not(head) *')].filter(e => { if (e.hasAttribute('data-ua-base')) return false; const q = e.getBoundingClientRect(), s = getComputedStyle(e); const x = (q.left + q.right) / 2, y = (q.top + q.bottom) / 2; return q.width > 0 && q.height > 0 && s.visibility === 'visible' && (e.matches('button, a, [role=button]') || s.cursor === 'pointer') && x > r.left - 3 && x < r.right + 3 && y > r.top - 3 && y < r.bottom + 3; });
  const size = (e) => { const q = e.getBoundingClientRect(); return q.width * q.height; }; const named = (e) => /[×✕✖✗⨯]|^\\s*x\\b|hide|remove|close/i.test(label(e));
  l.sort((a, b) => named(b) - named(a) || size(a) - size(b)); if (!l.length) return null; const q = l[0].getBoundingClientRect(); return { x: Math.round(q.left + q.width / 2), y: Math.round(q.top + q.height / 2), label: label(l[0]).trim().slice(0, 20) }; })()`;
const ORDER = (n) => `(() => { ${LIB} return bodyRows(${n}).map(r => r.getAttribute('data-ua-r')).join(); })()`;
const OTHERS = (n) => `(() => { ${LIB} return window.__uaT.map((x, i) => i === ${n} || !table(i) ? 0 : [...table(i).querySelectorAll('td, th')].filter(drawn).length).join(); })()`;
const CHECK = (n, hidden) => `(() => { ${LIB} const T = window.__uaT[${n}], gone = ${JSON.stringify(hidden)}; const all = T.heads.map(h => h[0]); const still = gone.filter(c => headOf(${n}, c)).length;
  const c = compare(${n}, all.filter(x => !gone.includes(x))), rows = bodyRows(${n}).filter(drawn).length; return { pass: still === 0 && c.lostHeadings === 0 && c.wrong === 0 && c.checked > 50 && rows === T.body.length, hiddenColumns: gone.length, stillShown: still, rows, ...c }; })()`;

export default async (t) => {
  const hide = async (name, before = []) => {
    const at = await t.evaluate(POINT(name)); if (!at) return { pass: null, invalid: `no '${name}' heading` };
    const untouched = await t.evaluate(CHECK(at.n, before)); // what the table looks like before the click
    const order = await t.evaluate(ORDER(at.n)), others = await t.evaluate(OTHERS(at.n));
    await t.hover(at.x, at.y); await t.sleep(500);
    const b = await t.evaluate(CROSS(at.n, at.col)); if (!b) return { pass: false, why: `no × in the '${name}' heading`, at };
    await t.clickAt(b.x, b.y); await t.sleep(900); await t.hover(5, 5);
    const c = await t.check(CHECK(at.n, [...before, at.col]));
    const sorted = (await t.evaluate(ORDER(at.n))) !== order, spilled = (await t.evaluate(OTHERS(at.n))) !== others;
    return { ...c, pass: c.pass && !sorted && !spilled, column: name, button: b.label, alsoSorted: sorted, otherTablesChanged: spilled, wrongBefore: untouched.wrong, at };
  };
  // Sort by a column with the page's own arrows: Wikipedia then splits merged cells into one per row
  const sort = async (name, hidden) => {
    const at = await t.evaluate(POINT(name)); if (!at) return { pass: null, invalid: `no '${name}' heading` };
    const order = await t.evaluate(ORDER(at.n)), to = await t.evaluate(SORTER(at.n, at.col));
    await t.clickAt(to.x, to.y); await t.sleep(1500);
    if ((await t.evaluate(ORDER(at.n))) === order) { await t.clickAt(to.x, to.y); await t.sleep(1500); }
    if ((await t.evaluate(ORDER(at.n))) === order) return { pass: false, why: 'the table no longer sorts' };
    return t.check(CHECK(at.n, hidden));
  };

  await t.goto(TALL, 3500); const a = (t.res.after = await hide('country'));
  const b = (t.res.again = a.pass ? await hide('floors', [a.at.col]) : { pass: false, why: 'the first column was not hidden' });
  t.res.sort = b.pass ? await sort('city', [a.at.col, b.at.col]) : { pass: false, why: 'the columns were not hidden' };
  await t.goto(F1, 3500); t.res.otherPage = await hide('driver');
  await t.goto(NOBEL, 3500); t.res.unseen = await hide('country');
  for (const v of Object.values(t.res)) if (v) delete v.at;
};
