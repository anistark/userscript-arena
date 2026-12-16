// new-tab-topics: "When I click a topic in a topic list, open it in a new tab, so the list stays where I was."
// Clicks are real mouse clicks on a topic's title. Pass: a new tab opens on that topic, and this tab stays on the list at
// the same scroll position. Discourse's router handles link clicks itself, so a target attribute alone is ignored.
const LATEST = 'https://meta.discourse.org/latest';
const CAT = 'https://meta.discourse.org/c/feature/2';
const TOPIC = 'https://meta.discourse.org/t/discouragement-of-the-first-time-discourse-admin/391379';

// Aim at the n-th visible topic title in the list (n counts rows from the top of the list)
const AIM = (n) => `(async () => {
  for (let i = 0; i < 20 && !document.querySelector('.topic-list a.title'); i++) await new Promise(r => setTimeout(r, 500));
  const a = [...document.querySelectorAll('.topic-list a.title')][${n}]; if (!a) return null;
  a.scrollIntoView({ block: 'center' }); await new Promise(r => setTimeout(r, 400));
  const r = a.getBoundingClientRect();
  return { x: Math.round(r.left + Math.min(30, r.width / 2)), y: Math.round(r.top + r.height / 2), href: new URL(a.href).pathname, path: location.pathname + location.search, y0: Math.round(scrollY) };
})()`;
const MORE = `(async () => { const n0 = document.querySelectorAll('.topic-list a.title').length; for (let i = 0; i < 30; i++) { scrollTo(0, document.documentElement.scrollHeight); await new Promise(r => setTimeout(r, 500)); if (document.querySelectorAll('.topic-list a.title').length > n0) break; } return document.querySelectorAll('.topic-list a.title').length - n0; })()`;

export default async (t) => {
  const open = async (n) => {
    const at = await t.evaluate(AIM(n)); if (!at) return { pass: null, invalid: `no topic ${n} in the list` };
    const before = new Set((await t.pages()).map((p) => p.id));
    await t.clickAt(at.x, at.y); await t.sleep(3500);
    const added = (await t.pages()).filter((p) => !before.has(p.id));
    const here = await t.evaluate('({ path: location.pathname + location.search, y: Math.round(scrollY) })');
    for (const p of added) await t.closePage(p.id);
    const tab = added.find((p) => { try { return new URL(p.url).pathname.startsWith(at.href.replace(/\/\d+$/, '')); } catch { return false; } });
    const stayed = here.path === at.path && Math.abs(here.y - at.y0) < 80;
    if (!stayed && here.path !== at.path) { await t.back(3000); } // back to the list for the next step
    return { pass: !!tab && stayed, topic: at.href, newTabs: added.map((p) => p.url), listPath: here.path, scrollMoved: here.y - at.y0 };
  };
  const all = (...rs) => ({ pass: rs.some((r) => r.pass === false) ? false : rs.every((r) => r.pass === null) ? null : true, steps: rs });

  await t.goto(LATEST, 3500); t.res.after = all(await open(0), await open(4));
  const more = await t.evaluate(MORE); // rows the list loaded as it scrolled
  t.res.scroll = more > 0 ? await open(32) : { pass: null, invalid: 'no more rows loaded' };
  await t.reload(3500); t.res.reload = await open(2);
  // In-app: the Top tab swaps the list without loading a new document
  const went = await t.click('.navigation-container a[href="/top"], #navigation-bar a[href="/top"], a[href="/top"]', 3500);
  const same = await t.ensure();
  t.res.inAppNav = (await t.evaluate('location.pathname')).startsWith('/top') ? { ...(await open(1)), sameDocument: same } : { pass: null, invalid: 'the Top tab did not open', clicked: went };
  // Entry: land on a topic, go to the list in-app from the site logo
  await t.goto(TOPIC, 3500);
  const logo = await t.click('.d-header a.home-logo, .d-header .title a', 3500);
  const same2 = await t.ensure();
  t.res.entry = (await t.evaluate('location.pathname')) === '/' || (await t.evaluate('!!document.querySelector(".topic-list")')) ? { ...(await open(1)), clicked: logo, sameDocument: same2, injectedOnLanding: t.covers(TOPIC) } : { pass: null, invalid: 'the logo did not lead to a list' };
  await t.goto(CAT, 3500); t.res.unseen = await open(3);
};
