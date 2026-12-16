// expand-replies: "Under each post that has replies, show them automatically, without my clicking 'N Replies'."
// Discourse shows a toggle under a post with replies further down: a click loads them below the post, a second click hides
// them. Posts arrive as you scroll. Pass, at every check: every rendered post with that toggle (on screen or near it) has
// its replies open (the toggle expanded and the replies shown below it).
const T = 'https://meta.discourse.org/t/why-isnt-discourse-more-frequently-recommended-as-a-community-platform/221040';
const T2 = 'https://meta.discourse.org/t/discouragement-of-the-first-time-discourse-admin/391379';

const CHECK = `(() => {
  const btns = [...document.querySelectorAll('.topic-post button.show-replies')].filter(b => { const r = b.getBoundingClientRect(); return r.width > 0 && r.bottom > -400 && r.top < innerHeight + 200; });
  if (!btns.length) return { pass: null, toggles: 0 };
  const closed = btns.filter(b => { const post = b.closest('.topic-post'); const shown = post.querySelectorAll('.embedded-posts article, .embedded-posts .reply').length; return b.getAttribute('aria-expanded') !== 'true' || shown === 0; }).map(b => b.closest('.topic-post').querySelector('article')?.id);
  return { pass: closed.length === 0, toggles: btns.length, closed: closed.length, sample: closed.slice(0, 4) };
})()`;
const TO_BOTTOM = `(async () => { for (let i = 0; i < 120; i++) { scrollTo(0, document.documentElement.scrollHeight); await new Promise(r => setTimeout(r, 400)); if (document.querySelector('.more-topics__container a.title')) return true; } return false; })()`;

export default async (t) => {
  // Scroll in steps, giving the replies time to load, and check the posts around the screen at each step
  const steps = async (n, by = 1800) => { const out = []; for (let i = 0; i < n; i++) { if (i) await t.evaluate(`scrollBy(0, ${by})`); await t.sleep(2500); out.push(await t.check(CHECK)); } const real = out.filter((c) => c && c.pass !== null); return { pass: real.length ? real.every((c) => c.pass) : null, checked: real.length, failed: real.filter((c) => !c.pass).slice(0, 2) }; };
  await t.goto(T, 3500); t.res.after = await steps(6);
  await t.goto(T + '/90', 4000); t.res.deepLink = await steps(3);
  await t.evaluate(TO_BOTTOM);
  const from = await t.evaluate('location.pathname');
  const went = await t.click('.more-topics__container a.title', 4000);
  const same = await t.ensure();
  t.res.inAppNav = (await t.evaluate('location.pathname')) === from ? { pass: null, invalid: 'navigation did not happen', clicked: went } : { ...(await steps(3)), sameDocument: same };
  await t.goto(T2, 3500); t.res.unseen = await steps(4);
};
