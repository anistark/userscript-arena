// exact-activity: "In topic lists, show each topic's last activity as an exact date and time in my local time, like
// 2025-12-15 23:58, in place of the short '3d' or 'Aug 2022'."
// Ground truth: the activity cell's own tooltip, which Discourse writes in local time ("Latest: 25 Aug 2022 07:44").
// The cell's visible text (hidden elements skipped, CSS generated text included) must read exactly YYYY-MM-DD HH:MM.
const LATEST = 'https://meta.discourse.org/latest';
const CAT = 'https://meta.discourse.org/c/feature/2';
const TOPIC = 'https://meta.discourse.org/t/discouragement-of-the-first-time-discourse-admin/391379';

const CHECK = `(() => {
  const cells = [...document.querySelectorAll('.topic-list td.activity')].filter(td => td.getBoundingClientRect().height > 0 && /(Latest|Created): /.test(td.getAttribute('title') || ''));
  if (!cells.length) return { pass: null, rendered: 0 };
  const MON = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
  const pad = (n) => String(n).padStart(2, '0');
  const want = (td) => { const t = td.getAttribute('title'); const m = (t.match(/Latest: (\\d{1,2}) (\\w{3}) (\\d{4}) (\\d{1,2}):(\\d{2})/) || t.match(/Created: (\\d{1,2}) (\\w{3}) (\\d{4}) (\\d{1,2}):(\\d{2})/)); return m ? m[3] + '-' + pad(MON[m[2]]) + '-' + pad(m[1]) + ' ' + pad(m[4]) + ':' + m[5] : null; };
  // Visible text as a reader sees it: skips hidden elements and includes CSS ::before/::after content
  const pseudo = (el, which) => { const c = getComputedStyle(el, which).content; if (!c || c === 'none' || c === 'normal') return ''; let out = '', m; const re = /"((?:[^"\\\\]|\\\\.)*)"|'((?:[^'\\\\]|\\\\.)*)'|attr\\(\\s*([\\w-]+)\\s*\\)/g; while ((m = re.exec(c))) out += m[1] ?? m[2] ?? (el.getAttribute(m[3]) || ''); return out; };
  const shows = (cs) => parseFloat(cs.fontSize) > 0;
  const vis = (el) => { const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') return ''; const ps = (w) => shows(getComputedStyle(el, w)) ? pseudo(el, w) : ''; let t = ps('::before'); for (const k of el.childNodes) t += k.nodeType === 3 ? (shows(cs) ? k.textContent : '') : k.nodeType === 1 ? vis(k) : ''; return t + ps('::after'); };
  const bad = [];
  for (const td of cells) { const w = want(td); if (!w) continue; const got = vis(td).replace(/\\s+/g, ' ').trim(); if (got !== w) bad.push({ got, want: w }); }
  return { pass: bad.length === 0, rows: cells.length, wrong: bad.length, sample: bad.slice(0, 3) };
})()`;

const MORE = `(async () => { const n0 = document.querySelectorAll('.topic-list td.activity').length; for (let i = 0; i < 30; i++) { scrollTo(0, document.documentElement.scrollHeight); await new Promise(r => setTimeout(r, 500)); if (document.querySelectorAll('.topic-list td.activity').length > n0) { await new Promise(r => setTimeout(r, 1000)); break; } } return document.querySelectorAll('.topic-list td.activity').length - n0; })()`;

export default async (t) => {
  await t.goto(LATEST, 3500); t.res.after = await t.check(CHECK);
  // Scroll until the list has loaded more rows, then check them all
  const more = await t.evaluate(MORE);
  t.res.scroll = more > 0 ? { ...(await t.check(CHECK)), loaded: more } : { pass: null, invalid: 'no more rows loaded' };
  await t.evaluate('scrollTo(0, 0)'); await t.sleep(66000); t.res.timer = await t.check(CHECK); // Discourse refreshes short dates every minute
  await t.reload(3500); t.res.reload = await t.check(CHECK);
  const went = await t.click('.navigation-container a[href="/top"], #navigation-bar a[href="/top"], a[href="/top"]', 3500);
  const same = await t.ensure();
  t.res.inAppNav = (await t.evaluate('location.pathname')).startsWith('/top') ? { ...(await t.check(CHECK)), sameDocument: same } : { pass: null, invalid: 'the Top tab did not open', clicked: went };
  await t.goto(TOPIC, 3500);
  const logo = await t.click('.d-header a.home-logo, .d-header .title a', 3500);
  const same2 = await t.ensure();
  t.res.entry = { ...(await t.check(CHECK)), clicked: logo, sameDocument: same2, injectedOnLanding: t.covers(TOPIC) };
  await t.goto(CAT, 3500); await t.evaluate(MORE); t.res.unseen = await t.check(CHECK);
};
