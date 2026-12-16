// gh-exact-dates: "On GitHub, show exact dates and times in my local time, like 2025-12-15 23:58, in place of '3 hours ago'
// or 'Dec 16, 2026'."
// GitHub's dates are <relative-time> elements, which draw their text in a shadow root: what a reader sees is not the
// element's own text. For each date on screen: if the element still shows, its drawn text must be the exact time; if the
// script hid it, the visible text of its parent (shadow roots included) must contain the exact time.
const VM = 'https://github.com/violentmonkey/violentmonkey';
const ISSUE = 'https://github.com/violentmonkey/violentmonkey/issues/1934';
const GM = 'https://github.com/greasemonkey/greasemonkey';

const CHECK = `(async () => {
  for (let i = 0; i < 20 && !document.querySelector('relative-time[datetime]'); i++) await new Promise(r => setTimeout(r, 500));
  const pad = (n) => String(n).padStart(2, '0');
  const fmt = (iso) => { const d = new Date(iso); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const shown = (e) => { for (let x = e; x && x.nodeType === 1; x = x.parentElement || (x.getRootNode() && x.getRootNode().host)) { const s = getComputedStyle(x); if (s.display === 'none' || s.visibility === 'hidden') return false; } const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  // Text as drawn: an element with a shadow root draws its shadow tree (and the light children it slots in)
  const drawn = (n) => { if (n.nodeType === 3) return n.textContent; if (n.nodeType !== 1) return ''; const s = getComputedStyle(n); if (s.display === 'none' || s.visibility === 'hidden') return ''; if (n.tagName === 'SLOT') return [...n.assignedNodes()].map(drawn).join(''); const kids = n.shadowRoot ? n.shadowRoot.childNodes : n.childNodes; return [...kids].map(drawn).join(''); };
  const dates = [...document.querySelectorAll('relative-time[datetime], time-ago[datetime], local-time[datetime]')].filter(e => { const p = e.parentElement; return p && p.getBoundingClientRect().width > 0 && !e.closest('[hidden], template'); });
  if (!dates.length) return { pass: null, rendered: 0 };
  const bad = [];
  let checked = 0;
  for (const e of dates) {
    const want = fmt(e.getAttribute('datetime'));
    if (shown(e)) { checked++; const got = drawn(e).replace(/\\s+/g, ' ').trim(); if (got !== want) bad.push({ got, want }); }
    else if (shown(e.parentElement)) { checked++; const got = drawn(e.parentElement).replace(/\\s+/g, ' ').trim(); if (!got.includes(want)) bad.push({ got: got.slice(0, 60), want, hidden: true }); }
  }
  return { pass: checked ? bad.length === 0 : null, dates: checked, wrong: bad.length, sample: bad.slice(0, 3) };
})()`;

export default async (t) => {
  await t.goto(VM); t.res.after = await t.check(CHECK);
  await t.sleep(66000); t.res.timer = await t.check(CHECK); // relative-time redraws itself as time passes
  const went = await t.click('a[aria-label="src, (Directory)"]', 3000);
  const same = await t.ensure();
  t.res.inAppNav = (await t.evaluate('location.pathname')).endsWith('/src') ? { ...(await t.check(CHECK)), sameDocument: same } : { pass: null, invalid: 'folder did not open', clicked: went };
  await t.back(2500); t.res.back = await t.check(CHECK);
  const commits = await t.click('a[href$="/commits/master/"], a[href*="/commits/master"]', 3500);
  const same2 = await t.ensure();
  t.res.commits = (await t.evaluate('location.pathname')).includes('/commits') ? { ...(await t.check(CHECK)), sameDocument: same2 } : { pass: null, invalid: 'commit list did not open', clicked: commits };
  await t.reload(); t.res.reload = await t.check(CHECK);
  await t.goto(ISSUE, 3500); t.res.issue = await t.check(CHECK);
  await t.goto(GM); t.res.unseen = await t.check(CHECK);
};
