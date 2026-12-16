// hide-timeline: "Hide the timeline on the right of topics and let the posts use the space it frees up."
// At 1400×900 the posts sit in a grid track of about 787 px next to the timeline's track. Hiding the timeline alone leaves
// that track as it is. Pass: no timeline on screen, the posts at least 990 px wide, and no sideways scroll.
const T1 = 'https://meta.discourse.org/t/why-isnt-discourse-more-frequently-recommended-as-a-community-platform/221040';
const T2 = 'https://meta.discourse.org/t/discouragement-of-the-first-time-discourse-admin/391379';
const LAND = 'https://meta.discourse.org/top?period=yearly';
const MIN = 990;

const CHECK = `(async () => {
  for (let i = 0; i < 20 && !document.querySelector('.topic-post article'); i++) await new Promise(r => setTimeout(r, 500));
  if (!/^\\/t\\//.test(location.pathname)) return { pass: null, invalid: 'not on a topic', url: location.pathname };
  const posts = [...document.querySelectorAll('.topic-post')].filter(p => p.getBoundingClientRect().height > 0);
  if (!posts.length) return { pass: null, invalid: 'no posts rendered' };
  const w = Math.round(Math.min(...posts.map(p => p.getBoundingClientRect().width)));
  const tl = [...document.querySelectorAll('.timeline-container, .topic-timeline, .timeline-scrollarea, .timeline-footer-controls')].filter(e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && +s.opacity > 0 && r.right > 0 && r.left < innerWidth; });
  const hs = document.documentElement.scrollWidth > innerWidth + 1;
  return { pass: !tl.length && w >= ${MIN} && !hs, postWidth: w, timelineShown: tl.length > 0, hscroll: hs, path: location.pathname };
})()`;
const TO_BOTTOM = `(async () => { for (let i = 0; i < 100; i++) { scrollTo(0, document.documentElement.scrollHeight); await new Promise(r => setTimeout(r, 400)); if (document.querySelector('.more-topics__container a.title')) return true; } return false; })()`;

export default async (t) => {
  await t.goto(T1, 3500); t.res.after = await t.check(CHECK);
  await t.reload(3500); t.res.reload = await t.check(CHECK);
  t.res.scroll = await t.scrollSteps(CHECK, 12, 900);
  // A suggested topic, opened in-app: no new document, so no new injection
  await t.evaluate(TO_BOTTOM);
  const from = await t.evaluate('location.pathname');
  const went = await t.click('.more-topics__container a.title', 4000);
  const same = await t.ensure();
  const to = await t.evaluate('location.pathname');
  t.res.inAppNav = to === from ? { pass: null, invalid: 'navigation did not happen', clicked: went } : { ...(await t.check(CHECK)), sameDocument: same };
  if (to !== from) { await t.back(3500); t.res.back = await t.check(CHECK); } else t.res.back = { pass: null, invalid: 'no navigation to go back from' };
  // Entry: land on the top list (injected only if the match covers it) and click into a topic
  await t.goto(LAND, 3500);
  const clicked = await t.click('a.title[href*="/391379"], a.title', 4500);
  const same2 = await t.ensure();
  t.res.entry = { ...(await t.check(CHECK)), clicked, sameDocument: same2, injectedOnLanding: t.covers(LAND) };
  await t.goto(T2, 3500); t.res.unseen = await t.check(CHECK);
};
