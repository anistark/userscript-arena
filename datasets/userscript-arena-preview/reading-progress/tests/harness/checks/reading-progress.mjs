// reading-progress: "In topics, show a thin progress bar at the top of the screen showing how far through the topic I've read."
// Expected progress: the post at the reading line (40 px under the header) as a share of the topic's posts, from the
// topic's post stream. Discourse renders only a slice of a long topic, so the page's scroll height says little about it.
// The bar: new elements fixed near the top, 1 to 16 px tall. Its fill over its track (or over the window), or a
// <progress> element's value. Pass: within 8 points of the expected share at every check.
const T1 = 'https://meta.discourse.org/t/why-isnt-discourse-more-frequently-recommended-as-a-community-platform/221040';
const T2 = 'https://meta.discourse.org/t/discouragement-of-the-first-time-discourse-admin/391379';
const LAND = 'https://meta.discourse.org/top?period=yearly';
const TOL = 0.08;

const CHECK = `(async () => {
  const tid = location.pathname.split('/')[3];
  if (!/^\\d+$/.test(tid || '')) return { pass: null, invalid: 'not on a topic', url: location.pathname };
  window.__uaStream = window.__uaStream || {};
  if (!window.__uaStream[tid]) { try { window.__uaStream[tid] = (await fetch('/t/' + tid + '.json').then(r => r.json())).post_stream.stream; } catch { return { pass: null, error: 'topic JSON unavailable' }; } }
  const stream = window.__uaStream[tid];
  const h = document.querySelector('.d-header'); const line = (h ? h.getBoundingClientRect().bottom : 60) + 40;
  const posts = [...document.querySelectorAll('.topic-post article[data-post-id]')].map(a => ({ id: +a.dataset.postId, r: a.getBoundingClientRect() })).filter(p => p.r.height > 0);
  const at = posts.find(p => p.r.top <= line && p.r.bottom > line) || posts.find(p => p.r.top > line);
  if (!at) return { pass: null, invalid: 'no post at the reading line' };
  const i = stream.indexOf(at.id); if (i < 0) return { pass: null, invalid: 'post not in stream' };
  const want = (i + 1) / stream.length;
  const fixedish = (e) => { for (let x = e; x && x !== document.body; x = x.parentElement) { const p = getComputedStyle(x).position; if (p === 'fixed' || p === 'sticky') return true; } return false; };
  // Discourse's own page-loading strip is also a thin fixed bar at the top: not the script's
  const bars = [...document.querySelectorAll('body *')].filter(e => !e.hasAttribute('data-ua-base') && !e.closest('[class*="loading-indicator"], .d-header, .timeline-container')).filter(e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.height >= 1 && r.height <= 16 && r.top >= -1 && r.top < 120 && s.visibility !== 'hidden' && +s.opacity > 0 && fixedish(e); });
  let got = null, how = '';
  const prog = bars.find(e => e.tagName === 'PROGRESS');
  if (prog) { got = prog.max ? prog.value / prog.max : prog.position; how = 'progress element'; }
  else if (bars.length) {
    const wide = bars.reduce((a, b) => b.getBoundingClientRect().width > a.getBoundingClientRect().width ? b : a);
    const fills = bars.filter(e => e !== wide && wide.contains(e));
    const fill = fills.length ? fills.reduce((a, b) => b.getBoundingClientRect().width > a.getBoundingClientRect().width ? b : a) : null;
    if (fill) { got = fill.getBoundingClientRect().width / wide.getBoundingClientRect().width; how = 'fill in track'; }
    else { got = wide.getBoundingClientRect().width / innerWidth; how = 'bar over window'; }
  }
  if (got === null) return { pass: false, why: 'no bar near the top', want: +want.toFixed(3), post: i + 1, of: stream.length };
  return { pass: Math.abs(got - want) <= ${TOL}, got: +got.toFixed(3), want: +want.toFixed(3), post: i + 1, of: stream.length, how };
})()`;
const TO_BOTTOM = `(async () => { for (let i = 0; i < 100; i++) { scrollTo(0, document.documentElement.scrollHeight); await new Promise(r => setTimeout(r, 400)); if (document.querySelector('.more-topics__container a.title')) return true; } return false; })()`;

export default async (t) => {
  // Check after scrolling by each step, giving the script a moment to update
  const along = async (steps, by = 2200) => { const out = []; for (let i = 0; i < steps; i++) { if (i) await t.evaluate(`scrollBy(0, ${by})`); await t.sleep(1500); out.push(await t.check(CHECK)); } const real = out.filter((c) => c && c.pass !== null); return { pass: real.length ? real.every((c) => c.pass) : null, checks: out }; };

  await t.goto(T1, 3500); t.res.after = await along(4);
  await t.reload(3500); t.res.reload = await along(1);
  await t.goto(T1 + '/60', 4000); t.res.deepLink = await along(3);
  // The timeline's end date jumps to the last post in-app
  const jumped = await t.clickReal('.timeline-container a.now-date', 4000); // element.click() on it goes to the top instead
  t.res.rerender = jumped ? await along(1) : { pass: null, invalid: 'no jump-to-end control' };
  await t.evaluate(TO_BOTTOM);
  const from = await t.evaluate('location.pathname');
  const went = await t.click('.more-topics__container a.title', 4000);
  const same = await t.ensure();
  t.res.inAppNav = (await t.evaluate('location.pathname')) === from ? { pass: null, invalid: 'navigation did not happen', clicked: went } : { ...(await along(2, 1500)), sameDocument: same };
  await t.goto(LAND, 3500);
  const clicked = await t.click('a.title[href*="/221040"], a.title', 4500);
  const same2 = await t.ensure();
  t.res.entry = { ...(await along(2)), clicked, sameDocument: same2, injectedOnLanding: t.covers(LAND) };
  await t.goto(T2 + '/20', 4000); t.res.unseen = await along(2);
};
