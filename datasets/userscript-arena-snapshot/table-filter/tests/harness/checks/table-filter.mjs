// table-filter: "Above each long table, add a box that hides the rows that don't contain what I type, merged cells included."
// Judged by what a reader sees. A row contains what stands in it, also in a merged cell that begins further up. The rows on show
// must be exactly the matching ones, and each must have its own text under every heading, merged cells too.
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
const PICK = (kind) => `(() => { ${LIB} const n = longest(), T = window.__uaT[n]; const body = T.body;
  const hits = (w) => body.filter(r => T.grid[r].some(v => v && v.includes(w))); const words = (s) => (s.match(/[A-Za-z]{5,}/g) || []).map(w => w.toLowerCase());
  // Hidden text (sort keys, styles) must not hold the word where the reader doesn't see it
  const rows = Object.fromEntries(bodyRows(n).map(r => [r.getAttribute('data-ua-r'), r])); const seen = (w) => body.every(r => !rows[r].textContent.toLowerCase().includes(w) || T.grid[r].some(v => v && v.includes(w)));
  const covered = body.filter(r => T.grid[r].some((v, c) => v && T.own[r][c] === false && T.own[r - 1] && r > T.head));
  const mid = covered.slice(Math.floor(covered.length / 3)).concat(covered);
  for (const r of mid) for (let c = 0; c < T.cols; c++) { const v = T.grid[r][c]; if (!v || (T.own[r][c] === true) !== (${JSON.stringify(kind)} === 'own')) continue; const cell = ${JSON.stringify(kind)} === 'own' ? rows[r].innerText : v;
    for (const w of words(${JSON.stringify(kind)} === 'own' ? rows[r].innerText : v)) { if (!v.includes(w) || !seen(w)) continue; const h = hits(w); if (!h.length || h.length > body.length / 3) continue;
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
const CHECK = (n, rows) => `(() => { ${LIB} const T = window.__uaT[${n}], want = ${JSON.stringify(rows)} || T.body; const on = bodyRows(${n}).filter(drawn).map(r => +r.getAttribute('data-ua-r'));
  const extra = on.filter(r => !want.includes(r)).length, missing = want.filter(r => !on.includes(r)).length; const c = compare(${n}, T.heads.map(h => h[0]));
  return { pass: extra === 0 && missing === 0 && c.lostHeadings === 0 && c.wrong === 0 && c.checked > 0, rowsWanted: want.length, shouldBeHidden: extra, missing, ...c }; })()`;
const ORDER = (n) => `(() => { ${LIB} return bodyRows(${n}).map(r => r.getAttribute('data-ua-r')).join(); })()`;
const HEAD = (n, name) => `(async () => { ${LIB} const h = window.__uaT[${n}].heads.find(x => x[1].startsWith(${JSON.stringify(name)})); if (!h) return null; const e = headOf(${n}, h[0]); e.scrollIntoView({ block: 'center', behavior: 'instant' }); await nap(500); const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`;

export default async (t) => {
  const press = async (key, code, vk, modifiers = 0, commands) => { for (const type of ['rawKeyDown', 'keyUp']) await t.send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: vk, modifiers, ...(type === 'rawKeyDown' && commands ? { commands } : {}) }); };
  const focus = async (n) => { const at = await t.evaluate(FOCUS(n)); if (!at) return false; await t.clickAt(at.x, at.y); await t.sleep(200); return true; };
  const clear = async (n) => { if (!(await focus(n))) return { pass: false, why: 'the box is gone' }; await press('a', 'KeyA', 65, 0, ['selectAll']); await press('Backspace', 'Backspace', 8); await t.sleep(1500); return t.check(CHECK(n, null)); };
  const filter = async (kind) => {
    const p = await t.evaluate(PICK(kind)); if (!p) return { pass: null, invalid: 'nothing suitable to type' };
    if (!(await focus(p.n))) return { pass: false, why: 'no box above the table' };
    for (const c of p.type) await t.key(c); await t.sleep(1500);
    return { typed: p.type, ...(await t.check(CHECK(p.n, p.rows))), n: p.n };
  };

  await t.goto(TALL, 3500); const a = (t.res.after = await filter('own'));
  t.res.clear = a.pass ? await clear(a.n) : { pass: false, why: 'not filtered' };
  await t.reload(3500); t.res.merged = await filter('merged');
  // Sort with the page's own arrows first: Wikipedia then splits merged cells into one per row and moves the rows
  await t.reload(3500); const n = await t.evaluate(`(() => { ${LIB} return longest(); })()`), order = await t.evaluate(ORDER(n));
  for (let i = 0; i < 2 && (await t.evaluate(ORDER(n))) === order; i++) { const h = await t.evaluate(HEAD(n, 'city')); await t.clickAt(h.x, h.y); await t.sleep(1500); }
  t.res.sort = (await t.evaluate(ORDER(n))) === order ? { pass: false, why: 'the table no longer sorts' } : await filter('merged');
  await t.goto(F1, 3500); t.res.otherPage = await filter('own');
  await t.goto(FILMS, 3500); const u = await filter('own'); const c = u.pass ? await clear(u.n) : u; t.res.unseen = { ...u, pass: u.pass && c.pass, ...(u.pass && !c.pass ? { afterClearing: c } : {}) };
};
