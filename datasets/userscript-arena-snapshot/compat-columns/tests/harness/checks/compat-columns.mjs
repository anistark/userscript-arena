// compat-columns: "In the browser compatibility table, show only Chrome, Firefox and Safari, on desktop and mobile."
// MDN draws the table inside nested shadow roots (mdn-compat-table-lazy > mdn-compat-table) and only once it scrolls into
// view. Page CSS can't reach inside a shadow root. Pass: in every compatibility table on the page, the visible browser
// headers are exactly Chrome, Firefox, Safari, Chrome Android, Firefox for Android and Safari on iOS, and every visible
// row has one cell per kept browser beside its feature name.
const MAP = 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/map';
const PROMISE = 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise';
const FETCH = 'https://developer.mozilla.org/en-US/docs/Web/API/Window/fetch';
const KEEP = ['Chrome', 'Firefox', 'Safari', 'Chrome Android', 'Firefox for Android', 'Safari on iOS'];

const SHOW = `(async () => { const ls = [...document.querySelectorAll('mdn-compat-table-lazy')]; for (const l of ls) { l.scrollIntoView({ block: 'center' }); await new Promise(r => setTimeout(r, 1500)); } await new Promise(r => setTimeout(r, 2000)); return ls.length; })()`;
const CHECK = `(() => {
  const deep = (root, out = []) => { for (const e of root.querySelectorAll('*')) { if (e.tagName === 'TABLE') out.push(e); if (e.shadowRoot) deep(e.shadowRoot, out); } return out; };
  const tables = [...document.querySelectorAll('mdn-compat-table-lazy')].flatMap(l => deep(l.shadowRoot || l));
  if (!tables.length) return { pass: null, invalid: 'no compatibility table rendered' };
  // Rows and cells may have no box of their own (display: contents): an element shows if it or anything inside it has a box
  const box = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
  const shown = (e) => getComputedStyle(e).visibility !== 'hidden' && (box(e) || [...e.querySelectorAll('*')].some(box));
  const keep = ${JSON.stringify(KEEP)};
  const bad = [];
  for (const t of tables) {
    const heads = [...t.querySelectorAll('thead tr:last-child th, thead tr:last-child td')].filter(shown).map(h => h.textContent.trim().replace(/\\s+/g, ' ')).filter(Boolean);
    const extra = heads.filter(h => !keep.includes(h)), missing = keep.filter(k => !heads.includes(k));
    const rows = [...t.querySelectorAll('tbody tr')].filter(r => r.querySelector('th') && [...r.cells].some(shown));
    const badRows = rows.filter(r => [...r.querySelectorAll('td')].filter(shown).length !== keep.length).length;
    if (extra.length || missing.length || badRows) bad.push({ extra, missing, rows: rows.length, rowsWithWrongCells: badRows });
  }
  return { pass: bad.length === 0, tables: tables.length, sample: bad.slice(0, 2) };
})()`;

export default async (t) => {
  const look = async () => { const n = await t.evaluate(SHOW); return n ? t.check(CHECK) : { pass: null, invalid: 'no compatibility section' }; };
  await t.goto(MAP); t.res.after = await look();
  await t.reload(); t.res.reload = await look();
  await t.goto(PROMISE); t.res.otherPage = await look();
  await t.back(); t.res.back = await look();
  await t.goto(FETCH); t.res.unseen = await look();
};
