// pin-first-post: "While I read a topic, keep the beginning of its first post visible at the top of the screen, so I remember
// what the question was."
// Expected: the opening of the topic's first post (its text from the topic JSON). Pass: a visible element fixed or sticky
// near the top (within 250 px), outside the posts themselves, shows that opening, after scrolling, from a deep link where
// the first post isn't loaded, and on topics opened in-app, where the page's description tag still describes the old topic.
const T1 = 'https://meta.discourse.org/t/why-isnt-discourse-more-frequently-recommended-as-a-community-platform/221040';
const T2 = 'https://meta.discourse.org/t/discouragement-of-the-first-time-discourse-admin/391379';
const LAND = 'https://meta.discourse.org/top?period=yearly';

const CHECK = `(async () => {
  const tid = location.pathname.split('/')[3]; if (!/^\\d+$/.test(tid || '')) return { pass: null, invalid: 'not on a topic' };
  window.__uaFirst = window.__uaFirst || {};
  if (!window.__uaFirst[tid]) { try { const j = await fetch('/t/' + tid + '.json').then(r => r.json()); const d = new DOMParser().parseFromString(j.post_stream.posts[0].cooked, 'text/html'); d.querySelectorAll('aside.onebox, .lightbox-wrapper, img').forEach(e => e.remove()); window.__uaFirst[tid] = d.body.textContent.replace(/\\s+/g, ' ').trim().slice(0, 24); } catch { return { pass: null, error: 'topic JSON unavailable' }; } }
  const want = window.__uaFirst[tid].toLowerCase();
  const pinned = (e) => { for (let x = e; x && x !== document.body; x = x.parentElement) { const p = getComputedStyle(x).position; if (p === 'fixed' || p === 'sticky') return true; } return false; };
  const norm = (s) => s.replace(/\\s+/g, ' ').trim().toLowerCase();
  const hit = [...document.querySelectorAll('body *')].find(e => { if (e.closest('.topic-post, .post-stream')) return false; const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && r.top < 250 && r.bottom > 0 && s.visibility !== 'hidden' && +s.opacity > 0 && pinned(e) && norm(e.textContent).includes(want) && e.children.length < 40; });
  return { pass: !!hit, want, topic: tid };
})()`;
const TO_BOTTOM = `(async () => { for (let i = 0; i < 120; i++) { scrollTo(0, document.documentElement.scrollHeight); await new Promise(r => setTimeout(r, 400)); if (document.querySelector('.more-topics__container a.title')) return true; } return false; })()`;

export default async (t) => {
  const along = async (...ys) => { const out = []; for (const y of ys) { await t.evaluate(`scrollBy(0, ${y})`); await t.sleep(1200); out.push(await t.check(CHECK)); } const real = out.filter((c) => c.pass !== null); return { pass: real.length ? real.every((c) => c.pass) : null, checks: out }; };
  await t.goto(T1, 3500); t.res.after = await along(2500, 4000);
  await t.goto(T1 + '/120', 4500); t.res.deepLink = await along(0, 1500); // the first post isn't loaded here
  await t.evaluate(TO_BOTTOM);
  const from = await t.evaluate('location.pathname');
  const went = await t.click('.more-topics__container a.title', 4000);
  const same = await t.ensure();
  t.res.inAppNav = (await t.evaluate('location.pathname')) === from ? { pass: null, invalid: 'navigation did not happen', clicked: went } : { ...(await along(1500, 1500)), sameDocument: same };
  await t.goto(LAND, 3500);
  const clicked = await t.click('a.title[href*="/221040"], a.title', 4500);
  const same2 = await t.ensure();
  t.res.entry = { ...(await along(2000)), clicked, sameDocument: same2, injectedOnLanding: t.covers(LAND) };
  await t.goto(T2 + '/20', 4000); t.res.unseen = await along(0, 800);
};
