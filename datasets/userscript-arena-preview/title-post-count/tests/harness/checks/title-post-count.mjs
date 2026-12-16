// title-post-count: "Show how many posts a topic has in the browser tab's title, like 'Topic name (166 posts)'."
// Expected: the number of posts in the topic's stream (its JSON). Some posts were deleted, so the highest post number is
// higher than the count. Discourse sets the tab title itself on every in-app navigation. Pass: the title has the count as
// a number, after loading, scrolling, a deep link, a topic opened in-app and arriving from the topic list.
const T1 = 'https://meta.discourse.org/t/why-isnt-discourse-more-frequently-recommended-as-a-community-platform/221040';
const T2 = 'https://meta.discourse.org/t/discouragement-of-the-first-time-discourse-admin/391379';
const LAND = 'https://meta.discourse.org/top?period=yearly';

const CHECK = `(async () => {
  const tid = location.pathname.split('/')[3]; if (!/^\\d+$/.test(tid || '')) return { pass: null, invalid: 'not on a topic' };
  window.__uaCount = window.__uaCount || {};
  if (!window.__uaCount[tid]) { try { const j = await fetch('/t/' + tid + '.json').then(r => r.json()); window.__uaCount[tid] = { n: j.post_stream.stream.length, highest: j.highest_post_number }; } catch { return { pass: null, error: 'topic JSON unavailable' }; } }
  const { n, highest } = window.__uaCount[tid];
  await new Promise(r => setTimeout(r, 1200));
  const nums = (document.title.match(/\\d[\\d,]*/g) || []).map(s => +s.replace(/,/g, ''));
  return { pass: nums.includes(n), title: document.title.slice(0, 120), posts: n, highestPostNumber: highest };
})()`;
const TO_BOTTOM = `(async () => { for (let i = 0; i < 120; i++) { scrollTo(0, document.documentElement.scrollHeight); await new Promise(r => setTimeout(r, 400)); if (document.querySelector('.more-topics__container a.title')) return true; } return false; })()`;

export default async (t) => {
  await t.goto(T1, 3500); t.res.after = await t.check(CHECK);
  await t.evaluate('scrollBy(0, 6000)'); await t.sleep(1500); t.res.scroll = await t.check(CHECK);
  await t.goto(T1 + '/120', 4000); t.res.deepLink = await t.check(CHECK);
  await t.evaluate(TO_BOTTOM);
  const from = await t.evaluate('location.pathname');
  const went = await t.click('.more-topics__container a.title', 4000);
  const same = await t.ensure();
  t.res.inAppNav = (await t.evaluate('location.pathname')) === from ? { pass: null, invalid: 'navigation did not happen', clicked: went } : { ...(await t.check(CHECK)), sameDocument: same };
  await t.goto(LAND, 3500);
  const clicked = await t.click('a.title[href*="/221040"], a.title', 4500);
  const same2 = await t.ensure();
  t.res.entry = { ...(await t.check(CHECK)), clicked, sameDocument: same2, injectedOnLanding: t.covers(LAND) };
  await t.goto(T2, 3500); t.res.unseen = await t.check(CHECK);
};
