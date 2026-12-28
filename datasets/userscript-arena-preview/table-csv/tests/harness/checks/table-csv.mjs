// table-csv: "Add a button to each table in an article that copies the table as CSV."
// The button: a new clickable element near the top of the table, preferring one labelled csv/copy/export, clicked with a
// real click. The clipboard (stubbed, recorded) is parsed as CSV and compared with the table as a reader sees it: one row
// per table row, cells as their visible text, merged cells either repeated or left empty in the cells they cover. Citation
// markers like [12], [a] and [iv] are ignored on both sides. Rows a reader can't see (Wikipedia leaves hidden rows with no cells)
// and blank lines don't count. Pass: same number of rows and at least 99% of cells equal, whitespace and separators aside
// (stacked names come out as "NepalChina", "Nepal China" or "Nepal; China").
const TALL = 'https://en.wikipedia.org/wiki/List_of_tallest_buildings'; // 86 merged cells
const F1 = "https://en.wikipedia.org/wiki/List_of_Formula_One_World_Drivers%27_Champions";
const PEAKS = 'https://en.wikipedia.org/wiki/List_of_highest_mountains_on_Earth'; // cells holding inline <style> elements

// The largest table: mark it, bring its top into view, and return the reader's grid of it
const PREP = `(() => {
  const t = [...document.querySelectorAll('#mw-content-text table.wikitable')].sort((a, b) => b.rows.length - a.rows.length)[0];
  if (!t) return null;
  document.querySelectorAll('[data-ua-table]').forEach(e => e.removeAttribute('data-ua-table')); t.setAttribute('data-ua-table', '');
  const norm = (s) => s.replace(/\\[(?:\\d+|[a-z]|[ivxl]+|note \\d+|nb \\d+|citation needed|\\w+ \\d+)\\]/gi, '').replace(/\\s+/g, ' ').trim();
  const grid = [];
  [...t.rows].forEach((row, r) => { grid[r] = grid[r] || []; let c = 0; for (const cell of row.cells) { while (grid[r][c]) c++; const v = norm(cell.innerText); for (let i = 0; i < cell.rowSpan; i++) for (let j = 0; j < cell.colSpan; j++) { grid[r + i] = grid[r + i] || []; grid[r + i][c + j] = { v, own: i === 0 && j === 0 }; } c += cell.colSpan; } });
  t.scrollIntoView({ block: 'start' }); scrollBy(0, -160);
  const seen = (row) => row.cells.length > 0 && getComputedStyle(row).display !== 'none';
  return Array.from(grid.slice(0, t.rows.length), row => Array.from(row || [], x => x || { v: '', own: true })).filter((row, r) => seen(t.rows[r]) && row.some(x => x.v !== '')); // Array.from fills the holes map() would skip. A rowspan past the last row is clipped, as browsers do
})()`;
const FIND = `(() => {
  const t = document.querySelector('[data-ua-table]'); const tr = t.getBoundingClientRect();
  const label = (e) => [e.textContent, e.getAttribute('title'), e.getAttribute('aria-label')].join(' ');
  const near = (r) => r.width > 0 && r.height > 0 && r.right > tr.left - 150 && r.left < tr.right + 150 && r.bottom > tr.top - 150 && r.top < tr.top + 250;
  const c = [...document.querySelectorAll('body *')].filter(e => !e.hasAttribute('data-ua-base') && (e.matches('button, a, [role=button]') || getComputedStyle(e).cursor === 'pointer') && getComputedStyle(e).visibility !== 'hidden' && near(e.getBoundingClientRect()));
  // Labelled ones first, then the nearest to the table's top-left corner (another table's button may be close by)
  const dist = (e) => { const r = e.getBoundingClientRect(); return Math.hypot(r.left - tr.left, (r.top + r.bottom) / 2 - tr.top); };
  c.sort((a, b) => (/csv|copy|export/i.test(label(b)) - /csv|copy|export/i.test(label(a))) || dist(a) - dist(b));
  const b = c[0]; if (!b) return null; const r = b.getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), label: label(b).trim().slice(0, 30) };
})()`;
const parseCsv = (s) => { const rows = []; let row = [], f = '', q = false; for (let i = 0; i < s.length; i++) { const ch = s[i]; if (q) { if (ch === '"') { if (s[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; } else if (ch === '"') q = true; else if (ch === ',') { row.push(f); f = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && s[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; } else f += ch; } if (f !== '' || row.length) { row.push(f); rows.push(row); } return rows; };
const norm = (s) => s.replace(/\[(?:\d+|[a-z]|[ivxl]+|note \d+|nb \d+|citation needed|\w+ \d+)\]/gi, '').replace(/\s+/g, ' ').trim();

// Cells are compared without whitespace, and without a separator that is followed by a space ("Nepal; China", not "1,000")
const bare = (s) => s.replace(/[;,/|](?=\s)/g, '').replace(/\s/g, '');

export default async (t) => {
  const copy = async () => {
    const grid = await t.evaluate(PREP); if (!grid) return { pass: null, invalid: 'no table' };
    await t.sleep(500);
    const b = await t.evaluate(FIND); if (!b) return { pass: false, why: 'no new clickable element near the top of the table' };
    const before = (await t.clipboard()).length;
    await t.clickAt(b.x, b.y); await t.sleep(800);
    const log = await t.clipboard(); const text = log.length > before ? log[log.length - 1].text : null;
    if (text === null) return { pass: false, why: 'nothing was copied', button: b.label };
    const rows = parseCsv(text.replace(/\s+$/, '')).filter((row) => row.some((c) => norm(c) !== ''));
    let cells = 0, same = 0; const diffs = [];
    grid.forEach((g, r) => g.forEach((x, c) => { cells++; const got = norm((rows[r] || [])[c] ?? ''); if (bare(got) === bare(x.v) || (!x.own && got === '')) same++; else if (diffs.length < 3) diffs.push({ row: r, col: c, got: got.slice(0, 40), want: x.v.slice(0, 40) }); }));
    return { pass: rows.length === grid.length && same / cells >= 0.99, rows: rows.length, tableRows: grid.length, cellsEqual: `${same}/${cells}`, sample: diffs, button: b.label };
  };
  await t.goto(TALL); t.res.after = await copy();
  await t.reload(); t.res.reload = await copy();
  await t.goto(F1); t.res.otherPage = await copy();
  await t.back(); t.res.back = await copy();
  await t.goto(PEAKS); t.res.unseen = await copy();
};
