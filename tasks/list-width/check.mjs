// list-width: "Make topic lists stretch across the full width of the page."
// At 1400×900 the list sits in a grid track of 769 px, next to a 288 px track that is empty on these pages, inside the
// 1081 px main column. Widening the table alone leaves the track as it is. Pass: the topic list is at least 1000 px wide
// (the main column less its padding), every row's title is visible, and there's no sideways scroll.
const LATEST = 'https://meta.discourse.org/latest';
const CAT = 'https://meta.discourse.org/c/feature/2';
const TOPIC = 'https://meta.discourse.org/t/discouragement-of-the-first-time-discourse-admin/391379';
const MIN = 1000;

const CHECK = `(async () => {
  for (let i = 0; i < 20 && !document.querySelector('table.topic-list tr.topic-list-item'); i++) await new Promise(r => setTimeout(r, 500));
  const t = [...document.querySelectorAll('table.topic-list')].find(x => x.getBoundingClientRect().height > 0 && x.querySelector('tr.topic-list-item'));
  if (!t) return { pass: null, invalid: 'no topic list', path: location.pathname };
  const w = Math.round(t.getBoundingClientRect().width);
  const titles = [...t.querySelectorAll('tr.topic-list-item a.title')];
  const hidden = titles.filter(a => !(a.getBoundingClientRect().width > 0)).length;
  const hs = document.documentElement.scrollWidth > innerWidth + 1;
  return { pass: w >= ${MIN} && hidden === 0 && !hs, listWidth: w, rows: titles.length, hiddenTitles: hidden, hscroll: hs, path: location.pathname };
})()`;
const MORE = `(async () => { const n0 = document.querySelectorAll('tr.topic-list-item').length; for (let i = 0; i < 30; i++) { scrollTo(0, document.documentElement.scrollHeight); await new Promise(r => setTimeout(r, 500)); if (document.querySelectorAll('tr.topic-list-item').length > n0) break; } return document.querySelectorAll('tr.topic-list-item').length - n0; })()`;

export default async (t) => {
  await t.goto(LATEST, 3500); t.res.after = await t.check(CHECK);
  const more = await t.evaluate(MORE); t.res.scroll = more > 0 ? await t.check(CHECK) : { pass: null, invalid: 'no more rows loaded' };
  await t.reload(3500); t.res.reload = await t.check(CHECK);
  const went = await t.click('.navigation-container a[href="/top"], #navigation-bar a[href="/top"], a[href="/top"]', 3500);
  const same = await t.ensure();
  t.res.inAppNav = (await t.evaluate('location.pathname')).startsWith('/top') ? { ...(await t.check(CHECK)), sameDocument: same } : { pass: null, invalid: 'the Top tab did not open', clicked: went };
  // Entry: land on a topic, open Latest from the sidebar in-app (the logo leads to the categories page, a different layout)
  await t.goto(TOPIC, 3500);
  const link = await t.click('.sidebar-wrapper a[href="/latest"], a.sidebar-section-link[href="/latest"]', 3500);
  const same2 = await t.ensure();
  t.res.entry = (await t.evaluate('location.pathname')) === '/latest' ? { ...(await t.check(CHECK)), clicked: link, sameDocument: same2, injectedOnLanding: t.covers(TOPIC) } : { pass: null, invalid: 'Latest did not open', clicked: link };
  await t.goto(CAT, 3500); t.res.unseen = await t.check(CHECK);
};
