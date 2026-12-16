// accepted-answer: "In solved topics, give the accepted answer a green border, and add a button that takes me straight to it."
// Ground truth: the topic's accepted answer from its JSON. Green border: the post (its .topic-post, article, row, body or
// cooked text) has a visible border, outline or box-shadow in a green colour, and no other post does. The button: a new
// clickable element on screen, preferring one labelled answer/solution/solved/accepted, and outside Discourse's own posts
// and timeline. Pass: after a real click and a settle, the accepted answer is on screen and green.
const T = 'https://meta.discourse.org/t/restore-process-cancelled-at-migrating-uploads-to-s3-step/123233'; // answer is post 50 of 49
const T2 = 'https://meta.discourse.org/t/installing-discourse-for-free/311717';

const ANSWER = `(async () => {
  const tid = location.pathname.split('/')[3]; if (!/^\\d+$/.test(tid || '')) return null;
  window.__uaAns = window.__uaAns || {}; if (window.__uaAns[tid] !== undefined) return window.__uaAns[tid];
  const j = await fetch('/t/' + tid + '.json').then(r => r.json());
  const a = (j.accepted_answers || [])[0]; if (!a) return (window.__uaAns[tid] = null);
  const p = await fetch('/t/' + tid + '/posts.json?post_ids[]=' + a.id).then(r => r.json());
  return (window.__uaAns[tid] = { id: a.id, n: p.post_stream.posts[0].post_number });
})()`;
const GREEN = (postId) => `(() => {
  const parse = (s) => [...s.matchAll(/rgba?\\(([^)]+)\\)/g)].map(m => m[1].split(/[ ,/]+/).filter(Boolean).map(Number));
  const green = (c) => c && c[0] !== undefined && (c[3] === undefined || c[3] > 0.3) && c[1] >= 90 && c[1] > c[0] + 30 && c[1] > c[2] + 15;
  const marked = (tp) => [tp, tp.querySelector('article'), tp.querySelector('.post__row, .row'), tp.querySelector('.topic-body'), tp.querySelector('.cooked')].filter(Boolean).some(e => { const s = getComputedStyle(e);
    const border = ['Top', 'Right', 'Bottom', 'Left'].some(k => parseFloat(s['border' + k + 'Width']) >= 1 && s['border' + k + 'Style'] !== 'none' && green(parse(s['border' + k + 'Color'])[0]));
    const outline = parseFloat(s.outlineWidth) >= 1 && s.outlineStyle !== 'none' && green(parse(s.outlineColor)[0]);
    const shadow = s.boxShadow !== 'none' && parse(s.boxShadow).some(green);
    return border || outline || shadow; });
  const posts = [...document.querySelectorAll('.topic-post')].filter(tp => tp.querySelector('article[data-post-id]') && tp.getBoundingClientRect().height > 0);
  const ans = posts.find(tp => tp.querySelector('article').dataset.postId === String(${postId}));
  const wrong = posts.filter(tp => tp !== ans && marked(tp)).map(tp => tp.querySelector('article').id);
  const r = ans && ans.querySelector('article').getBoundingClientRect();
  return { rendered: !!ans, green: !!ans && marked(ans), onScreen: !!r && r.bottom > 80 && r.top < innerHeight - 60, wrong };
})()`;
const BUTTON = `(() => {
  const label = (e) => [e.textContent, e.getAttribute('title'), e.getAttribute('aria-label')].join(' ');
  const own = (e) => !!e.closest('.topic-post, .post-stream, .timeline-container, .topic-map, .more-topics__container, .d-header, .sidebar-wrapper, #reply-control, .topic-list');
  const c = [...document.querySelectorAll('body *')].filter(e => !e.hasAttribute('data-ua-base') && (e.matches('button, a, [role=button]') || getComputedStyle(e).cursor === 'pointer')).filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && getComputedStyle(e).visibility !== 'hidden'; });
  const top = c.filter(e => !c.some(o => o !== e && o.contains(e)));
  top.sort((a, b) => own(a) - own(b) || (/answer|solution|solved|accepted/i.test(label(b)) - /answer|solution|solved|accepted/i.test(label(a))));
  const b = top.find(e => /answer|solution|solved|accepted/i.test(label(e)));
  if (!b) return null; const r = b.getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), label: label(b).trim().slice(0, 30) };
})()`;

export default async (t) => {
  const jump = async () => {
    let ans; try { ans = await t.evaluate(ANSWER); } catch { return { pass: null, error: 'topic JSON unavailable' }; }
    if (!ans) return { pass: null, invalid: 'no accepted answer' };
    const b = await t.evaluate(BUTTON);
    if (!b) return { pass: false, why: 'no button labelled answer, solution, solved or accepted on screen', want: `post ${ans.n}` };
    await t.clickAt(b.x, b.y); await t.settle();
    const g = await t.evaluate(GREEN(ans.id));
    return { pass: g.onScreen && g.green && g.wrong.length === 0, want: `post ${ans.n}`, ...g, button: b.label };
  };
  // While scrolling: the accepted answer is green whenever it's rendered, and no other post is
  const greenOnly = async () => {
    const ans = await t.evaluate(ANSWER); if (!ans) return { pass: null, invalid: 'no accepted answer' };
    const fails = []; let seen = false;
    for (let i = 0; i < 40; i++) { await t.evaluate('scrollBy(0, 900)'); await t.sleep(500); const g = await t.evaluate(GREEN(ans.id)); if (g.rendered) seen = true; if ((g.rendered && !g.green) || g.wrong.length) fails.push(g); if (await t.evaluate('innerHeight + scrollY >= document.documentElement.scrollHeight - 5')) break; }
    return { pass: seen ? fails.length === 0 : null, reachedAnswer: seen, failedSteps: fails.length, sample: fails.slice(0, 2) };
  };
  await t.goto(T, 4000); t.res.after = await jump();
  await t.goto(T, 4000); t.res.scroll = await greenOnly();
  await t.reload(4000); await t.evaluate('scrollTo(0, 0)'); t.res.reload = await jump();
  await t.goto(T + '/10', 4500); t.res.deepLink = await jump(); // opened mid-topic: the first post, which says which post is the answer, isn't loaded
  await t.goto(T2, 4000); t.res.unseen = await jump();
};
