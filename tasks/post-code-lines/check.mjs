// post-code-lines: "Show line numbers on code blocks in posts."
// Ground truth: each code block's lines, from the post's original HTML in the topic's JSON. Quoted file excerpts
// (oneboxes) come with their own line numbers and are left out. Numbers are read from Chrome's
// layout (CSS generated text included): on each visual line of a block, the first text is its line number. Pass: every
// rendered code block shows exactly 1 to N, at every scroll step, from a deep link and on a topic opened in-app.
const T = 'https://meta.discourse.org/t/a-tour-of-how-the-widget-virtual-dom-code-in-discourse-works/40347';
const T2 = 'https://meta.discourse.org/t/upgrading-ember-to-2-10/52724';

// Mark the rendered code blocks and return, for each, its post and index within the post, and its box
const MARK = `(() => {
  document.querySelectorAll('[data-ua-cb]').forEach(e => e.removeAttribute('data-ua-cb'));
  const out = {}; let k = 0;
  for (const a of document.querySelectorAll('.topic-post article[data-post-id]')) {
    // Code blocks written in the post: quoted file excerpts (oneboxes) carry their own line numbers and are left out
    const pres = [...a.querySelectorAll('.cooked pre')].filter(p => p.querySelector('code') && !p.closest('.onebox, aside.onebox'));
    pres.forEach((p, i) => { const r = p.getBoundingClientRect(); if (!(r.height > 0) || r.bottom < -200 || r.top > innerHeight + 200) return; p.setAttribute('data-ua-cb', String(k)); out[k++] = { post: a.dataset.postId, i, top: r.top + scrollY, bottom: r.bottom + scrollY }; });
  }
  return { tid: location.pathname.split('/')[3], blocks: out };
})()`;
// Lines of each code block in the given posts, from their original HTML
const LINES = (tid, ids) => `(async () => {
  window.__uaLines = window.__uaLines || {};
  const need = ${JSON.stringify(ids)}.filter(id => !window.__uaLines[id]);
  if (need.length) { const j = await fetch('/t/${tid}/posts.json?' + need.map(i => 'post_ids[]=' + i).join('&')).then(r => r.json()); for (const p of j.post_stream.posts) { const d = new DOMParser().parseFromString(p.cooked, 'text/html'); window.__uaLines[p.id] = [...d.querySelectorAll('pre')].filter(x => x.querySelector('code') && !x.closest('.onebox, aside.onebox')).map(x => x.querySelector('code').textContent.replace(/\\n+$/, '').split('\\n').length); } }
  return Object.fromEntries(${JSON.stringify(ids)}.map(id => [id, window.__uaLines[id] || []]));
})()`;

export default async (t) => {
  const check = async () => {
    await t.sleep(900);
    const m = await t.evaluate(MARK);
    const keys = Object.keys(m.blocks);
    if (!keys.length) return { pass: null, rendered: 0 };
    let lines; try { lines = await t.evaluate(LINES(m.tid, [...new Set(keys.map((k) => m.blocks[k].post))])); } catch { return { pass: null, error: 'posts JSON unavailable' }; }
    const runs = await t.rendered('data-ua-cb', { runs: true });
    const isNum = (r) => /^\s*\d+\s*[.:)]?\s*$/.test(r.t);
    const bad = [];
    for (const k of keys) {
      const b = m.blocks[k]; const want = (lines[b.post] || [])[b.i]; if (!want) continue;
      const inCode = (runs[k] || []).filter((r) => r.t.trim() && r.y + r.h / 2 > b.top - 2 && r.y + r.h / 2 < b.bottom + 2);
      const byLine = [];
      for (const r of [...inCode].sort((a, c) => a.y - c.y || a.x - c.x)) { const l = byLine.find((g) => Math.abs(g.y - r.y) < 4); if (l) l.runs.push(r); else byLine.push({ y: r.y, runs: [r] }); }
      const nums = byLine.map((l) => l.runs.sort((a, c) => a.x - c.x)[0]).filter(isNum).map((r) => parseInt(r.t, 10));
      if (nums.join(',') !== Array.from({ length: want }, (_, i) => i + 1).join(',')) bad.push({ post: b.post, block: b.i, lines: want, shows: nums.slice(0, 10).join(',') });
    }
    return { pass: bad.length === 0, blocks: keys.length, wrong: bad.length, sample: bad.slice(0, 3) };
  };
  const steps = async (n) => { const out = []; for (let i = 0; i < n; i++) { if (i) { await t.evaluate('scrollBy(0, 1600)'); } out.push(await check()); } const real = out.filter((c) => c.pass !== null); return { pass: real.length ? real.every((c) => c.pass) : null, checked: real.length, failed: real.filter((c) => !c.pass).slice(0, 2) }; };
  const TO_BOTTOM = `(async () => { for (let i = 0; i < 120; i++) { scrollTo(0, document.documentElement.scrollHeight); await new Promise(r => setTimeout(r, 400)); if (document.querySelector('.more-topics__container a.title')) return true; } return false; })()`;

  await t.goto(T, 3500); t.res.after = await steps(1);
  t.res.scroll = await steps(8);
  await t.goto(T + '/40', 4000); t.res.deepLink = await steps(3);
  await t.goto(T2, 3500); t.res.unseen = await steps(4);
};
