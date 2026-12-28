// issue-age: "In issue lists, show how many days old each issue is next to its title, like '12 days'."
// Ground truth: each issue's opening time (createdAt) from the list's own data, which GitHub embeds in the page as JSON. After
// in-app paging that JSON is still the first page's, so the checker fetches the current list. The row's <relative-time> can't
// be used: on a closed issue it is the closing time. GitHub's own relative time ('1d ago') doesn't count as an answer either:
// text inside <relative-time> is left out. The rest is read as Chrome laid it out, so an age drawn with CSS (::after) counts. Pass: every row shows a number of days within one of the issue's age, on page 1,
// on page 2 and back on page 1 (both in-app), and on another repository.
const VM = 'https://github.com/violentmonkey/violentmonkey/issues?q=is%3Aissue';
const GM = 'https://github.com/greasemonkey/greasemonkey/issues?q=is%3Aissue';

const ROWS = `(async () => {
  for (let i = 0; i < 30 && !document.querySelector('a[data-testid="issue-listitem-title-link"]'); i++) await new Promise(r => setTimeout(r, 500));
  await new Promise(r => setTimeout(r, 1200));
  const rows = [...document.querySelectorAll('a[data-testid="issue-listitem-title-link"]')].map(a => { let li = a; while (li && li.tagName !== 'LI') li = li.parentElement; return li && { li, a, n: +a.getAttribute('href').split(/[?#]/)[0].split('/').pop() }; }).filter(r => r && r.li.getBoundingClientRect().height > 0);
  if (!rows.length) return { pass: null, invalid: 'no issue rows', path: location.pathname + location.search };
  // Issue number -> opening time, from every issue in a document's embedded JSON
  const opened = {};
  const collect = (doc) => { const walk = (o) => { if (!o || typeof o !== 'object') return; if (typeof o.number === 'number' && typeof o.createdAt === 'string') opened[o.number] = o.createdAt; Object.values(o).forEach(walk); }; for (const s of doc.querySelectorAll('script[type="application/json"][data-target="react-app.embeddedData"]')) { try { walk(JSON.parse(s.textContent)); } catch {} } };
  collect(document);
  for (let i = 0; i < 3 && rows.some(r => !opened[r.n]); i++) { if (i) await new Promise(r => setTimeout(r, 4000)); try { collect(new DOMParser().parseFromString(await (await fetch(location.href, { headers: { accept: 'text/html' } })).text(), 'text/html')); } catch {} }
  const unknown = rows.filter(r => !opened[r.n]).length;
  if (unknown) return { pass: null, invalid: 'opening time not found for ' + unknown + ' of ' + rows.length + ' issues', path: location.pathname + location.search };
  // Mark each row, and what doesn't count inside it: GitHub's own relative times and hidden text
  document.querySelectorAll('[data-ua-row]').forEach(e => e.removeAttribute('data-ua-row'));
  rows.forEach(({ li }, i) => { li.setAttribute('data-ua-row', i); li.querySelectorAll('*').forEach(e => { if (e.tagName === 'RELATIVE-TIME' || getComputedStyle(e).visibility === 'hidden') e.setAttribute('data-ua-row', 'skip'); }); });
  return { pass: true, want: rows.map(({ a, n }) => ({ title: a.textContent.trim().slice(0, 30), age: Math.floor((Date.now() - Date.parse(opened[n])) / 86400000) })), path: location.pathname + location.search };
})()`;

// GitHub now and then sends the page without its issue list, whatever the script does. Load it again, up to three times,
// so a bad load isn't taken for an event that can't be graded. The list also has to be live (React attached to its links):
// before that, a click on page 2 is a full load, which injects the script again and makes the event easier.
const LISTED = `(async () => { for (let i = 0; i < 20; i++) { const a = document.querySelector('a[data-testid="issue-listitem-title-link"]'); if (a && Object.keys(a).some(k => k.startsWith('__reactFiber'))) return true; await new Promise(r => setTimeout(r, 500)); } return false; })()`;

export default async (t) => {
  const grade = async () => {
    const m = await t.check(ROWS);
    if (!m || m.pass !== true) return m;
    const got = await t.rendered('data-ua-row', { runs: true });
    await t.evaluate(`document.querySelectorAll('[data-ua-row]').forEach(e => e.removeAttribute('data-ua-row'))`);
    const bad = [];
    m.want.forEach(({ title, age }, i) => {
      // A space between fragments, so labels don't run together
      const text = (got[i] || []).map((r) => r.t).join(' ').replace(/\s+/g, ' ');
      const shown = [...text.matchAll(/(\d+)\s*(?:d|days?)\b/gi)].map((x) => +x[1]);
      if (!shown.some((d) => Math.abs(d - age) <= 1)) bad.push({ title, age, shown });
    });
    return { pass: bad.length === 0, rows: m.want.length, wrong: bad.length, sample: bad.slice(0, 3), path: m.path };
  };
  // Some scripts reload the list themselves to get its opening dates. An extension runs the script on every full load, so do the
  // same: a failing check is read once more after up to 5 s, or as soon as the script has run in a newly loaded page.
  const injected = async () => { try { return !(await t.ensure()); } catch { return false; } };
  const check = async () => {
    await injected();
    const c = await grade();
    if (!c || c.pass !== false) return c;
    for (let i = 0; i < 10; i++) { await t.sleep(500); if (await injected()) break; }
    return grade();
  };
  const load = async (go) => { await go(); for (let i = 0; i < 3 && !(await t.evaluate(LISTED)); i++) { await t.sleep(3000); await go(); } };
  await load(() => t.goto(VM, 4000)); t.res.after = await check();
  // GitHub opens page 2 in-app. If the page did a full load instead, try again, up to three times, in case GitHub wasn't
  // ready. Some scripts ask for the full load themselves, since it brings the opening dates. That is fair, and then it stays
  let went, same;
  for (let i = 0; i < 3; i++) {
    if (i) await load(() => t.goto(VM, 4000));
    went = await t.click('a[href*="/issues?q=is%3Aissue&page=2"], a[href*="page=2"]', 3500);
    same = await t.ensure();
    if (same) break;
  }
  t.res.nextPage = (await t.evaluate('location.search')).includes('page=2') ? { ...(await check()), sameDocument: same } : { pass: null, invalid: 'page 2 did not open', clicked: went };
  // Back to page 1, in-app
  await t.back(3500);
  t.res.back = !(await t.evaluate('location.search')).includes('page=2') ? await check() : { pass: null, invalid: 'back did not leave page 2' };
  await load(() => t.reload(4000)); t.res.reload = await check();
  await load(() => t.goto(GM, 4000)); t.res.unseen = await check();
};
