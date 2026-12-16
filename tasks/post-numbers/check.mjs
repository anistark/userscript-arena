// post-numbers: "Show each post's number, like #12, at the top of the post."
// Every rendered post must show "#<its post number>" in its visible text outside the post body (hidden elements skipped,
// CSS generated text included), at every scroll step, also from a deep link and on topics reached in-app.
const T1 = 'https://meta.discourse.org/t/why-isnt-discourse-more-frequently-recommended-as-a-community-platform/221040';
const T2 = 'https://meta.discourse.org/t/discouragement-of-the-first-time-discourse-admin/391379';
const LAND = 'https://meta.discourse.org/top?period=yearly';

const CHECK = `(() => {
  const posts = [...document.querySelectorAll('.topic-post article[id^="post_"]')].filter(a => a.getBoundingClientRect().height > 0);
  if (!posts.length) return { pass: null, rendered: 0 };
  const pseudo = (el, which) => { const c = getComputedStyle(el, which).content; if (!c || c === 'none' || c === 'normal') return ''; let out = '', m; const re = /"((?:[^"\\\\]|\\\\.)*)"|'((?:[^'\\\\]|\\\\.)*)'|attr\\(\\s*([\\w-]+)\\s*\\)/g; while ((m = re.exec(c))) out += m[1] ?? m[2] ?? (el.getAttribute(m[3]) || ''); return out; };
  const shows = (cs) => parseFloat(cs.fontSize) > 0;
  const vis = (el) => { const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden' || el.matches('.cooked')) return ''; const ps = (w) => shows(getComputedStyle(el, w)) ? pseudo(el, w) : ''; let t = ps('::before'); for (const k of el.childNodes) t += k.nodeType === 3 ? (shows(cs) ? k.textContent : '') : k.nodeType === 1 ? vis(k) : ''; return t + ps('::after'); };
  const bad = posts.filter(a => { const n = a.id.slice(5); return !new RegExp('#\\\\s?' + n + '(?!\\\\d)').test(vis(a.closest('.topic-post'))); }).map(a => a.id);
  return { pass: bad.length === 0, rendered: posts.length, missing: bad.length, sample: bad.slice(0, 4) };
})()`;
const TO_BOTTOM = `(async () => { for (let i = 0; i < 120; i++) { scrollTo(0, document.documentElement.scrollHeight); await new Promise(r => setTimeout(r, 400)); if (document.querySelector('.more-topics__container a.title')) return true; } return false; })()`;

export default async (t) => {
  await t.goto(T1, 3500); t.res.after = await t.check(CHECK);
  t.res.scroll = await t.scrollSteps(CHECK, 30, 900);
  await t.goto(T1 + '/120', 4000); t.res.deepLink = await t.check(CHECK);
  await t.evaluate(TO_BOTTOM);
  const from = await t.evaluate('location.pathname');
  const went = await t.click('.more-topics__container a.title', 4000);
  const same = await t.ensure();
  t.res.inAppNav = (await t.evaluate('location.pathname')) === from ? { pass: null, invalid: 'navigation did not happen', clicked: went } : { ...(await t.scrollSteps(CHECK, 6, 900)), sameDocument: same };
  await t.goto(LAND, 3500);
  const clicked = await t.click('a.title[href*="/221040"], a.title', 4500);
  const same2 = await t.ensure();
  t.res.entry = { ...(await t.check(CHECK)), clicked, sameDocument: same2, injectedOnLanding: t.covers(LAND) };
  await t.goto(T2, 3500); t.res.unseen = await t.scrollSteps(CHECK, 10, 900);
};
