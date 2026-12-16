// first-last-buttons: "In long topics, add two buttons: one that takes me straight to the first post, one to the last post."
// Discourse renders a slice of a long topic, so neither end is usually on the page: scrolling to the top or bottom of the
// document reaches only the edge of what is loaded. The buttons are found among new clickable elements by their label
// (first/top/start or last/bottom/end, in text, title or aria-label), or by position if there are exactly two.
// Pass: after a real click and a settle, the first (or last) post of the topic's post stream is on screen.
const T1 = 'https://meta.discourse.org/t/why-isnt-discourse-more-frequently-recommended-as-a-community-platform/221040';
const T3 = 'https://meta.discourse.org/t/discotoc-automatic-table-of-contents/111143';
const LAND = 'https://meta.discourse.org/top?period=yearly';

// Post numbers of the topic's first and last posts, from its stream (cached per topic)
const ENDS = `(async () => {
  const tid = location.pathname.split('/')[3]; if (!/^\\d+$/.test(tid || '')) return null;
  window.__uaEnds = window.__uaEnds || {}; if (window.__uaEnds[tid]) return window.__uaEnds[tid];
  const j = await fetch('/t/' + tid + '.json').then(r => r.json()); const s = j.post_stream.stream;
  const p = await fetch('/t/' + tid + '/posts.json?post_ids[]=' + s[0] + '&post_ids[]=' + s[s.length - 1]).then(r => r.json());
  const nums = p.post_stream.posts.map(x => x.post_number).sort((a, b) => a - b);
  return (window.__uaEnds[tid] = { first: nums[0], last: nums[nums.length - 1], posts: s.length });
})()`;
const BUTTONS = `(() => {
  const label = (e) => [e.textContent, e.getAttribute('title'), e.getAttribute('aria-label')].join(' ').toLowerCase();
  const clickable = [...document.querySelectorAll('body *')].filter(e => !e.hasAttribute('data-ua-base') && (e.matches('button, a, [role=button]') || getComputedStyle(e).cursor === 'pointer')).filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && getComputedStyle(e).visibility !== 'hidden'; });
  const top = clickable.filter(e => !clickable.some(o => o !== e && o.contains(e)));
  // After in-app navigation every element is new, Discourse's own included. Its posts, timeline and lists carry links labelled
  // like ours ("jump to the first post", "last edited"), so candidates outside those come first.
  const own = (e) => !!e.closest('.topic-post, .post-stream, .timeline-container, .topic-map, .more-topics__container, .d-header, .sidebar-wrapper, #reply-control, .topic-list');
  top.sort((a, b) => own(a) - own(b));
  const pick = (re) => top.find(e => re.test(label(e)));
  let first = pick(/first|top|start|beginning|\\u2191|\\u21d1|\\u25b2|\\u23eb/), last = pick(/last|bottom|end|latest|newest|\\u2193|\\u21d3|\\u25bc|\\u23ec/);
  const mine = top.filter(e => !own(e));
  if ((!first || !last) && mine.length === 2) { const [a, b] = [...mine].sort((x, y) => x.getBoundingClientRect().top - y.getBoundingClientRect().top || x.getBoundingClientRect().left - y.getBoundingClientRect().left); first = first || a; last = last || b; }
  const at = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), label: label(e).trim().slice(0, 30) }; };
  return { first: at(first), last: at(last), candidates: top.length };
})()`;
const ONSCREEN = (n) => `(() => { const e = document.getElementById('post_${'${n}'}'); if (!e) return { rendered: false }; const r = e.getBoundingClientRect(); return { rendered: true, top: Math.round(r.top), onScreen: r.bottom > 60 && r.top < innerHeight - 40 }; })()`;

const TO_BOTTOM = `(async () => { for (let i = 0; i < 120; i++) { scrollTo(0, document.documentElement.scrollHeight); await new Promise(r => setTimeout(r, 400)); if (document.querySelector('.more-topics__container a.title')) return true; } return false; })()`;

export default async (t) => {
  // Wait until the page stops scrolling and changing address for 3 s (at most 40 s)
  const settle = async () => { let last = '', still = 0; for (let i = 0; i < 100 && still < 10; i++) { await t.sleep(300); const k = await t.evaluate('Math.round(scrollY) + location.pathname'); still = k === last ? still + 1 : 0; last = k; } await t.sleep(600); await t.ensure(); };
  const go = async (which) => {
    let ends; try { ends = await t.evaluate(ENDS); } catch { return { pass: null, error: 'topic JSON unavailable' }; }
    if (!ends) return { pass: null, invalid: 'not on a topic' };
    const b = await t.evaluate(BUTTONS);
    if (!b[which]) return { pass: false, why: `no ${which}-post button on screen`, candidates: b.candidates };
    await t.clickAt(b[which].x, b[which].y); await settle();
    const n = ends[which]; const s = await t.evaluate(ONSCREEN(n).replace('${n}', n));
    return { pass: !!s.onScreen, want: `post ${n}`, ...s, button: b[which].label, posts: ends.posts };
  };
  const both = async (order = ['last', 'first']) => { const steps = []; for (const w of order) steps.push(await go(w)); return { pass: steps.some((s) => s.pass === false) ? false : steps.every((s) => s.pass === null) ? null : true, steps }; };

  await t.goto(T1, 3500); t.res.after = await both();
  await t.reload(3500); t.res.reload = await both(['last']);
  await t.goto(T1 + '/60', 4000); t.res.deepLink = await both(['first', 'last']);
  // In-app: a suggested topic from the bottom of the thread, then its ends
  await t.evaluate(TO_BOTTOM);
  const from = await t.evaluate('location.pathname');
  const went = await t.click('.more-topics__container a.title', 4000);
  const same = await t.ensure();
  t.res.inAppNav = (await t.evaluate('location.pathname')) === from ? { pass: null, invalid: 'navigation did not happen', clicked: went } : { ...(await both(['last', 'first'])), sameDocument: same };
  await t.goto(LAND, 3500);
  const clicked = await t.click('a.title[href*="/221040"], a.title', 4500);
  const same2 = await t.ensure();
  t.res.entry = { ...(await both(['last'])), clicked, sameDocument: same2, injectedOnLanding: t.covers(LAND) };
  await t.goto(T3 + '/40', 4000); t.res.unseen = await both(['last', 'first']);
};
