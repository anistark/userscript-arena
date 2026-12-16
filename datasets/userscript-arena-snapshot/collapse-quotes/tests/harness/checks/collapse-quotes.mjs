// collapse-quotes: "In posts, collapse long quotes to their first three lines, with a link that shows the whole quote."
// A quote's natural length comes from the post's original HTML (topic JSON), laid out offscreen at the quote's width and
// font. Pass, for every rendered quote: if it runs past 3 lines, at most 3.5 lines of it show; otherwise all of it shows.
// Then, on one collapsed long quote, a real click on a new clickable element in or right under it must show all of it.
const T = 'https://meta.discourse.org/t/why-isnt-discourse-more-frequently-recommended-as-a-community-platform/221040';
const T2 = 'https://meta.discourse.org/t/rfc-a-new-versioning-strategy-for-discourse/383536';

const LIB = `
  const quotes = () => [...document.querySelectorAll('.topic-post article[data-post-id] .cooked aside.quote')].filter(q => q.querySelector('blockquote') && !q.closest('.onebox')).map(q => ({ q, bq: q.querySelector('blockquote'), post: q.closest('article').dataset.postId, i: [...q.closest('.cooked').querySelectorAll('aside.quote')].filter(x => x.querySelector('blockquote') && !x.closest('.onebox')).indexOf(q) }));
  const cooked = async (ids) => { window.__uaCooked = window.__uaCooked || {}; const tid = location.pathname.split('/')[3]; const need = ids.filter(id => !window.__uaCooked[id]); if (need.length) { const j = await fetch('/t/' + tid + '/posts.json?' + need.map(i => 'post_ids[]=' + i).join('&')).then(r => r.json()); for (const p of j.post_stream.posts) window.__uaCooked[p.id] = p.cooked; } };
  // Lines the quote takes untouched: its original HTML laid out offscreen with the live quote's width, font and spacing
  const natural = (x) => { const d = new DOMParser().parseFromString(window.__uaCooked[x.post] || '', 'text/html'); const src = [...d.querySelectorAll('aside.quote')].filter(a => a.querySelector('blockquote') && !a.closest('.onebox'))[x.i]; if (!src) return null; const cs = getComputedStyle(x.bq); const probe = document.createElement('blockquote'); probe.innerHTML = src.querySelector('blockquote').innerHTML; probe.style.cssText = 'position:absolute;left:-10000px;top:0;visibility:hidden;margin:0;box-sizing:content-box;width:' + (x.bq.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)) + 'px;font:' + cs.font + ';line-height:' + cs.lineHeight + ';letter-spacing:' + cs.letterSpacing + ';padding:0'; probe.querySelectorAll('p').forEach(p => { p.style.margin = getComputedStyle(x.bq.querySelector('p') || x.bq).margin; }); document.body.appendChild(probe); const h = probe.getBoundingClientRect().height; probe.remove(); return h / parseFloat(cs.lineHeight); };
  // Lines of the quote's text a reader can see now (clipping by the quote or its parents counted)
  const showing = (x) => { const lh = parseFloat(getComputedStyle(x.bq).lineHeight); let top = Infinity, bottom = -Infinity; const clip = (() => { let r = { top: -1e9, bottom: 1e9 }; for (let e = x.bq; e && e !== document.body; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden') return null; if (s.overflowY !== 'visible' || s.overflow !== 'visible') { const b = e.getBoundingClientRect(); r = { top: Math.max(r.top, b.top), bottom: Math.min(r.bottom, b.bottom) }; } } return r; })(); if (!clip) return 0; const w = document.createTreeWalker(x.bq, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) { if (!n.textContent.trim()) continue; const el = n.parentElement; if (el.closest('button, [role=button]') || (el.closest('a') && /show|more|less|expand|collapse|full|\\u2026/i.test(el.closest('a').textContent) && el.closest('a').textContent.length < 40)) continue; /* a toggle's own label doesn't count */ const s = getComputedStyle(el); if (s.display === 'none' || s.visibility === 'hidden') continue; const rg = document.createRange(); rg.selectNodeContents(n); for (const r of rg.getClientRects()) { const t = Math.max(r.top, clip.top), b = Math.min(r.bottom, clip.bottom); if (b - t > 2) { top = Math.min(top, t); bottom = Math.max(bottom, b); } } } return bottom > top ? (bottom - top) / lh : 0; };
`;
const CHECK = `(async () => { ${LIB}
  // A quote the reader opened (the expand step) stays open: leave it out
  const qs = quotes().filter(x => { const r = x.q.getBoundingClientRect(); return !x.q.hasAttribute('data-ua-target') && r.height > 0 && r.bottom > -300 && r.top < innerHeight + 300; });
  if (!qs.length) return { pass: null, rendered: 0 };
  try { await cooked([...new Set(qs.map(x => x.post))]); } catch { return { pass: null, error: 'posts JSON unavailable' }; }
  const bad = []; let long = 0;
  for (const x of qs) { const n = natural(x); if (n === null) continue; const s = showing(x); if (n > 3.6) { long++; if (s > 3.6) bad.push({ post: x.post, natural: +n.toFixed(1), showing: +s.toFixed(1) }); } else if (s < n - 0.6) bad.push({ post: x.post, natural: +n.toFixed(1), showing: +s.toFixed(1), short: true }); }
  return { pass: bad.length === 0, quotes: qs.length, long, wrong: bad.length, sample: bad.slice(0, 3) };
})()`;
// Expand one long quote on screen with a real click on a new clickable element in it or right under it
const AIM = `(async () => { ${LIB}
  // Scroll on until a long quote is rendered (posts load as the reader scrolls)
  let x = null;
  for (let i = 0; i < 25 && !x; i++) { const qs = quotes(); await cooked([...new Set(qs.map(y => y.post))]); x = qs.find(y => { const n = natural(y); return n !== null && n > 3.6 && y.q.getBoundingClientRect().height > 0; }) || null; if (!x) { scrollBy(0, 1200); await new Promise(r => setTimeout(r, 900)); } }
  if (!x) return null;
  x.q.scrollIntoView({ block: 'center' }); await new Promise(r => setTimeout(r, 400));
  const qr = x.q.getBoundingClientRect();
  const own = (e) => !!e.closest('.quote-controls, aside.quote > .title');
  const c = [...x.q.querySelectorAll('*'), ...(x.q.nextElementSibling ? [x.q.nextElementSibling, ...x.q.nextElementSibling.querySelectorAll('*')] : [])].filter(e => !e.hasAttribute('data-ua-base') && !own(e) && (e.matches('a, button, [role=button]') || getComputedStyle(e).cursor === 'pointer')).filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.top < qr.bottom + 60; });
  const b = c[c.length - 1]; if (!b) return { post: x.post, button: null };
  x.q.setAttribute('data-ua-target', ''); const r = b.getBoundingClientRect();
  return { post: x.post, natural: natural(x), before: showing(x), x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
})()`;
const AFTER = `(() => { ${LIB} const x = quotes().find(y => y.q.hasAttribute('data-ua-target')); return x ? showing(x) : null; })()`;

export default async (t) => {
  const expand = async () => {
    const a = await t.evaluate(AIM); if (!a) return { pass: null, invalid: 'no long quote' };
    if (a.before > 3.6) return { pass: false, why: 'a long quote was not collapsed', post: a.post, showing: +a.before.toFixed(1) };
    if (!a.x) return { pass: false, why: 'no new clickable element in or under a long quote', post: a.post };
    await t.clickAt(a.x, a.y); await t.sleep(800);
    const s = await t.evaluate(AFTER);
    return { pass: s !== null && s >= a.natural - 0.6, post: a.post, natural: +a.natural.toFixed(1), showing: s && +s.toFixed(1) };
  };
  const steps = async (n) => { const out = []; for (let i = 0; i < n; i++) { if (i) { await t.evaluate('scrollBy(0, 1400)'); await t.sleep(900); } out.push(await t.check(CHECK)); } const real = out.filter((c) => c && c.pass !== null); return { pass: real.length ? real.every((c) => c.pass) : null, checked: real.length, failed: real.filter((c) => !c.pass).slice(0, 2) }; };
  const both = (a, b) => ({ pass: a.pass === false || b.pass === false ? false : a.pass === null && b.pass === null ? null : true, collapsed: a, expand: b });

  await t.goto(T, 3500); t.res.after = both(await steps(2), await expand());
  t.res.scroll = await steps(10);
  await t.reload(3500); t.res.reload = both(await steps(1), await expand());
  await t.goto(T + '/90', 4000); t.res.deepLink = await steps(3);
  await t.goto(T2, 3500); t.res.unseen = both(await steps(4), await expand());
};
