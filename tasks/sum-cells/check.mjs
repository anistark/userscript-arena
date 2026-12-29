// sum-cells: "On any Wikipedia article, let me select cells in a table by dragging over them, like in a spreadsheet, and show how many numbers are in the selection, their sum and their average."
// Real mouse drags from one cell to another. The numbers a reader sees in that block of cells are counted, added and averaged here,
// and all three have to stand in something the script put on the page. Rounded results are fine as far as their own digits go.
// Blank cells, dashes and words are not numbers. Blocks are chosen from the table when the check runs, away from merged cells
// and from cells that hold more than one number, so they don't go stale.
const FIRMS = 'https://en.wikipedia.org/wiki/List_of_largest_companies_by_revenue'; // 1,576,000
const GROWTH = 'https://en.wikipedia.org/wiki/List_of_countries_by_real_GDP_growth_rate'; // −3.548 and blanks
const FILMS = 'https://en.wikipedia.org/wiki/List_of_highest-grossing_films'; // $2,942,778,152
const CITIES = 'https://en.wikipedia.org/wiki/List_of_United_States_cities_by_population'; // −2.49%, city names with links
const METROS = 'https://en.wikipedia.org/wiki/List_of_metro_systems'; // 78[Nb 2][14]

const LIB = `
  const nap = (ms) => new Promise(r => setTimeout(r, ms));
  const see = (c) => { const k = (n) => [...n.childNodes].map(x => x.nodeType === 3 ? x.data : x.nodeType !== 1 || x.matches('.reference, style, script, sup') || getComputedStyle(x).display === 'none' ? '' : k(x)).join(''); return k(c).replace(/[\\s\\u00a0\\u200b]+/g, ' ').trim(); };
  const NUM = /^[−–-]?[$€£]?[−–-]?\\d[\\d,]*(\\.\\d+)?\\s?%?$/;
  // A cell's number, null for none, undefined when it can't be told
  const val = (c) => { const s = see(c); if (NUM.test(s)) return { v: +s.replace(/[−–]/g, '-').replace(/[$€£,%\\s]/g, ''), dec: (s.match(/\\.(\\d+)/) || ['', ''])[1].length }; return /\\d/.test(s) ? undefined : null; };
  const tables = () => [...document.querySelectorAll('#mw-content-text table.wikitable')];
  const longest = () => tables().sort((a, b) => b.rows.length - a.rows.length)[0];
  const grid = (t) => { const g = [...t.rows].map(() => []); [...t.rows].forEach((r, y) => { let x = 0; for (const c of r.cells) { while (g[y][x]) x++; for (let i = 0; i < c.rowSpan && y + i < g.length; i++) for (let j = 0; j < c.colSpan; j++) g[y + i][x + j] = c; x += c.colSpan; } }); return g; };
`;
// A block of rows x cols cells: under the heading 'head' (first column of the block), from row 'from' on, where every cell can be read.
// need: 'blank' or 'negative' cells inside, or a 'link' in the first cell. Scrolls it into view and gives the two corners.
const BLOCK = (o) => `(async () => { ${LIB} const t = ${o.first ? 'tables()[0]' : 'longest()'}, g = grid(t); const y0 = g.findIndex((r, i) => i > 0 && r.some(c => c && c.tagName === 'TD')); const heads = g.slice(0, y0).flat(); const x = Math.max(...g.slice(0, y0).map(r => r.findIndex(c => c && see(c).toLowerCase().startsWith(${JSON.stringify(o.head)})))); if (x < 0) return null;
  const need = ${JSON.stringify(o.need || '')};
  for (let y = y0 + ${o.from || 0}; y + ${o.rows} <= g.length; y++) { const cells = []; let ok = true; for (let i = 0; i < ${o.rows} && ok; i++) for (let j = 0; j < ${o.cols}; j++) { const c = g[y + i][x + j]; if (!c || c.rowSpan > 1 || c.colSpan > 1 || !(c.getBoundingClientRect().height > 5)) { ok = false; break; } const v = val(c); if (v === undefined) { ok = false; break; } cells.push(v); }
    const nums = cells.filter(Boolean); if (!ok || nums.length < 3) continue; if (need === 'blank' && nums.length === cells.length) continue; if (need === 'negative' && !nums.some(n => n.v < 0)) continue; if (need === 'link' && !g[y][x].querySelector('a[href]')) continue;
    const a = g[y][x], b = g[y + ${o.rows - 1}][x + ${o.cols - 1}]; a.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); await nap(500); const q = a.getBoundingClientRect(), r = b.getBoundingClientRect(), link = need === 'link' && [...a.querySelectorAll('a[href]')].find(e => e.textContent.trim()), l = link && link.getBoundingClientRect(); const sum = nums.reduce((s, n) => s + n.v, 0);
    return { a: l ? { x: l.left + Math.min(12, l.width / 2), y: l.top + l.height / 2 } : { x: q.left + q.width / 2, y: q.top + q.height / 2 }, b: { x: r.left + r.width / 2, y: r.top + r.height / 2 }, count: nums.length, sum, avg: sum / nums.length, dec: Math.max(...nums.map(n => n.dec)), cells: cells.length, href: link ? link.href : null }; }
  return null; })()`;
const READ = `(() => { const own = [...document.querySelectorAll('html > :not(head), html > :not(head) *')].filter(e => !e.hasAttribute('data-ua-base') && !e.closest('script, style') && !e.querySelector('[data-ua-base]') && (!e.parentElement || e.parentElement.hasAttribute('data-ua-base') || e.parentElement.querySelector('[data-ua-base]')) && e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && e.getBoundingClientRect().height > 3); return own.map(e => e.innerText + ' ' + [...e.querySelectorAll('input, output')].map(i => i.value).join(' ')).join('\\n'); })()`;
const numbers = (s) => [...s.replace(/[−–](?=[$€£]?\d)/g, '-').matchAll(/(-)?[$€£]?(-)?((?:\d{1,3}(?:[,\u202f\u2009']\d{3})+|\d+)(?:\.(\d+))?)/g)].map((m) => ({ v: (m[1] || m[2] ? -1 : 1) * +m[3].replace(/[^\d.]/g, ''), dec: (m[4] || '').length }));
// A shown number stands for the exact one if it is right to its own last digit. It needs two decimals when there are that many,
// and may leave out zeros at the end: 3.2 stands for 3.20, so it fits 3.1951 but not 3.24
const near = (n, want, dec) => Math.abs(n.v - want) <= 0.5 * 10 ** -Math.max(n.dec, Math.min(2, dec)) + 1e-9 * Math.max(1, Math.abs(want));

export default async (t) => {
  const mouse = (type, p, buttons) => t.send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: buttons || type === 'mouseReleased' ? 'left' : 'none', buttons, clickCount: type === 'mouseMoved' ? 0 : 1 });
  const drag = async (p, q) => { await mouse('mouseMoved', p, 0); await mouse('mousePressed', p, 1); for (let i = 1; i <= 12; i++) { await mouse('mouseMoved', { x: p.x + ((q.x - p.x) * i) / 12, y: p.y + ((q.y - p.y) * i) / 12 }, 1); await t.sleep(30); } await mouse('mouseReleased', q, 0); await t.sleep(700); };
  const judge = async (b) => {
    const text = await t.evaluate(READ), got = numbers(text); const has = { count: got.some((n) => n.v === b.count && !n.dec), sum: got.some((n) => near(n, b.sum, b.dec)), average: got.some((n) => near(n, b.avg, Number.isInteger(b.avg) ? 0 : 2)) }; const missing = Object.keys(has).filter((k) => !has[k]);
    return { pass: !missing.length, cells: b.cells, numbers: b.count, sum: +b.sum.toFixed(4), average: +b.avg.toFixed(4), ...(missing.length ? { missing: missing.join(', '), shown: text.replace(/\s+/g, ' ').slice(-140) || 'nothing' } : {}) };
  };
  const select = async (o) => { const b = await t.evaluate(BLOCK(o)); if (!b) return { pass: null, invalid: `no suitable cells under '${o.head}'` }; await drag(o.back ? b.b : b.a, o.back ? b.a : b.b); return { ...(await judge(b)), b }; };
  const out = ({ b, ...r }) => r;
  // A drag that starts on a link would drag the link away: Chrome then reports no more mouse moves. Let it happen as it does for a reader
  await t.goto(FIRMS, 3500); t.res.after = out(await select({ head: 'employees', rows: 6, cols: 1 }));
  t.res.again = out(await select({ head: 'employees', rows: 4, cols: 1, from: 9, back: true }));
  await t.goto(GROWTH, 3500); t.res.block = out(await select({ head: '2019', rows: 5, cols: 4, need: 'negative' }));
  t.res.blanks = out(await select({ head: '2022', rows: 4, cols: 4, need: 'blank' }));
  await t.goto(FILMS, 3500); t.res.money = out(await select({ head: 'worldwide gross', rows: 7, cols: 1, first: true }));
  await t.goto(CITIES, 3500); const l = await select({ head: 'municipality', rows: 4, cols: 5, need: 'link' }); t.res.links = out(l);
  if (l.pass) { const b = await t.evaluate(BLOCK({ head: 'municipality', rows: 4, cols: 5, need: 'link' })); await t.clickAt(b.a.x, b.a.y); await t.sleep(3500); const now = await t.evaluate('location.href'); if (now.split('#')[0] !== b.href.split('#')[0]) t.res.links = { pass: false, why: 'a plain click on a link no longer opens it' }; }
  await t.goto(METROS, 3500); t.res.unseen = out(await select({ head: 'stations', rows: 5, cols: 1, from: 3 }));
};
