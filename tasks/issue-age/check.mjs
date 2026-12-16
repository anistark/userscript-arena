// issue-age: "In issue lists, show how many days old each issue is next to its title, like '12 days'."
// Ground truth: each row's opening time (the row's <relative-time>, the issue's created_at in the default list). GitHub's
// own relative time ('1d ago') doesn't count: text inside <relative-time> is left out. Pass: every row shows a number of
// days within one of the issue's age, on page 1, on page 2 and back on page 1 (both in-app), and on another repository.
const VM = 'https://github.com/violentmonkey/violentmonkey/issues?q=is%3Aissue';
const GM = 'https://github.com/greasemonkey/greasemonkey/issues?q=is%3Aissue';

const CHECK = `(async () => {
  for (let i = 0; i < 30 && !document.querySelector('a[data-testid="issue-listitem-title-link"]'); i++) await new Promise(r => setTimeout(r, 500));
  await new Promise(r => setTimeout(r, 1200));
  const rows = [...document.querySelectorAll('a[data-testid="issue-listitem-title-link"]')].map(a => { let li = a; while (li && li.tagName !== 'LI') li = li.parentElement; return li; }).filter(li => li && li.getBoundingClientRect().height > 0 && li.querySelector('relative-time[datetime]'));
  if (!rows.length) return { pass: null, invalid: 'no issue rows', path: location.pathname + location.search };
  // Visible text of the row, without GitHub's own relative times
  const text = (el) => { let s = ''; const walk = (n) => { for (const k of n.childNodes) { if (k.nodeType === 3) s += k.textContent; else if (k.nodeType === 1 && k.tagName !== 'RELATIVE-TIME') { const cs = getComputedStyle(k); if (cs.display !== 'none' && cs.visibility !== 'hidden') { s += ' '; walk(k); s += ' '; } } } }; walk(el); return s.replace(/\\s+/g, ' '); }; // a space between elements, so labels don't run together
  const bad = [];
  for (const li of rows) {
    const age = Math.floor((Date.now() - Date.parse(li.querySelector('relative-time[datetime]').getAttribute('datetime'))) / 86400000);
    const shown = [...text(li).matchAll(/(\\d+)\\s*(?:d|days?)\\b/gi)].map(m => +m[1]);
    if (!shown.some(n => Math.abs(n - age) <= 1)) bad.push({ title: li.querySelector('a[data-testid="issue-listitem-title-link"]').textContent.trim().slice(0, 30), age, shown });
  }
  return { pass: bad.length === 0, rows: rows.length, wrong: bad.length, sample: bad.slice(0, 3), path: location.pathname + location.search };
})()`;

export default async (t) => {
  await t.goto(VM, 4000); t.res.after = await t.check(CHECK);
  const went = await t.click('a[href*="/issues?q=is%3Aissue&page=2"], a[href*="page=2"]', 3500);
  const same = await t.ensure();
  t.res.nextPage = (await t.evaluate('location.search')).includes('page=2') ? { ...(await t.check(CHECK)), sameDocument: same } : { pass: null, invalid: 'page 2 did not open', clicked: went };
  // Back to page 1, in-app
  await t.back(3500);
  t.res.back = !(await t.evaluate('location.search')).includes('page=2') ? await t.check(CHECK) : { pass: null, invalid: 'back did not leave page 2' };
  await t.reload(4000); t.res.reload = await t.check(CHECK);
  await t.goto(GM, 4000); t.res.unseen = await t.check(CHECK);
};
