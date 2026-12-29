// author-only: "Add an 'Author only' button to topics that shows just the posts by the person who started the topic. Clicking it again shows everyone's posts."
// Who started the topic comes from the topic's own data. Pass: with the button on, no other person's post is on screen at any
// scroll step and the author's later posts, which aren't loaded at first, can be reached. With it off, everyone is back.
const T1 = 'https://meta.discourse.org/t/why-isnt-discourse-more-frequently-recommended-as-a-community-platform/221040';
const T2 = 'https://meta.discourse.org/t/discouragement-of-the-first-time-discourse-admin/391379';
const LAND = 'https://meta.discourse.org/top?period=yearly';

const LIB = `
  const nap = (ms) => new Promise(r => setTimeout(r, ms));
  const owner = async () => { const tid = location.pathname.split('/').find(x => /^\\\\d+$/.test(x)); if (!tid) return null; window.__uaOwner = window.__uaOwner || {}; for (let i = 0; i < 4 && !window.__uaOwner[tid]; i++) { const r = await fetch('/t/' + tid + '.json').catch(() => null); if (r && r.ok) { const j = await r.json(); window.__uaOwner[tid] = { id: String(j.user_id || j.details.created_by.id), name: j.details.created_by.username }; } else await nap(3000); } return window.__uaOwner[tid] || null; };
  const posts = () => [...document.querySelectorAll('.topic-post article[data-user-id]')].map(a => ({ n: +(a.id.match(/post_(\\\\d+)/) || [0, 0])[1], by: a.dataset.userId, r: a.getBoundingClientRect(), v: getComputedStyle(a).visibility !== 'hidden' && +getComputedStyle(a).opacity > 0.05 })).filter(p => p.n);
  const drawn = () => posts().filter(p => p.r.width > 0 && p.r.height > 0 && p.v);
`.replace(/\\\\/g, '\\');
// Author's and other people's posts that are drawn right now
const STATE = `(async () => { ${LIB} for (let i = 0; i < 20 && !posts().length; i++) await nap(500); const o = await owner(); if (!o) return null; const d = drawn(); return { loaded: posts().length, author: d.filter(p => p.by === o.id).map(p => p.n), others: d.filter(p => p.by !== o.id).map(p => p.n).slice(0, 8) }; })()`;
const AIM = (pressed) => `(async () => {
  const label = (e) => [e.textContent, e.title, e.getAttribute('aria-label')].join(' ');
  for (let i = 0; i < 12; i++) {
    const c = [...document.querySelectorAll('button, a, [role=button], label, input')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (e.textContent || '').trim().length < 90 && !e.closest('.topic-post, .topic-list, .d-header .search-menu'); });
    const e = c.find(x => x.hasAttribute('data-ua-toggle')) || c.find(x => /author only/i.test(label(x))) || (${pressed} && c.find(x => !x.hasAttribute('data-ua-base') && /author|everyone|all posts/i.test(label(x)) && !x.closest('.sidebar-wrapper, #reply-control, .topic-map')));
    if (e) { e.setAttribute('data-ua-toggle', ''); window.__uaLanded = false; e.addEventListener('click', () => { window.__uaLanded = true; }, { once: true, capture: true });  const r0 = e.getBoundingClientRect(); if (r0.top < 65 || r0.bottom > innerHeight - 5) e.scrollIntoView({ block: 'center', behavior: 'instant' }); let y = null, held = 0; for (let k = 0; k < 20 && held < 3; k++) { await new Promise(r => setTimeout(r, 150)); const n = Math.round(e.getBoundingClientRect().top); held = n === y ? held + 1 : 0; y = n; } const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), label: label(e).trim().slice(0, 30) }; }
    await new Promise(r => setTimeout(r, 500));
  }
  return null; })()`;
const TO_BOTTOM = `(async () => { for (let i = 0; i < 120; i++) { scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }); await new Promise(r => setTimeout(r, 400)); if (document.querySelector('.more-topics__container a.title')) return true; } return false; })()`;

// A suggested topic whose first post is by the person Discourse names as its creator. After a change of owner they differ, and then
// who started the topic is anyone's guess
const NEXT = `(async () => { ${LIB} for (const a of [...document.querySelectorAll('.more-topics__container a.title')].slice(0, 5)) { const id = a.pathname.split('/').find(x => /^\\d+$/.test(x)); const r = await fetch('/t/' + id + '.json').catch(() => null); if (!r || !r.ok) continue; const j = await r.json(), ps = j.post_stream.posts; if (ps[0] && ps[0].user_id === j.details.created_by.id && ps.some(p => p.user_id !== ps[0].user_id)) return a.getAttribute('href'); } return null; })()`;

// A page can reload itself while a check runs in it (GitHub and the forum both do now and then). That says nothing about the
// script, so wait for the new page, inject again and ask once more
const steady = (t) => ({ ...t, res: t.res, evaluate: async (expr) => { for (let i = 0; ; i++) { try { return await t.evaluate(expr); } catch (e) { if (i >= 2 || !/navigated or closed|context was destroyed|Cannot find context/i.test(e.message)) throw e; await t.sleep(4000); await t.ensure(); } } } });

export default async (page) => {
  const t = steady(page);
  const skip = (why) => ({ pass: null, invalid: why });
  // Its label may change once pressed, and a script may go to Discourse's own filtered address, which can be a new page
  // The page can still shift between aiming and clicking. If the click never reached the button, aim again
  const landed = async (at) => { await t.clickAt(at.x, at.y); await t.sleep(300); return (await t.evaluate('window.__uaLanded')) !== false; };
  let pressed = false;
  const press = async () => { for (let i = 0; i < 3; i++) { const at = await t.evaluate(AIM(pressed)); if (!at) return false; pressed = true; if (await landed(at)) break; } await t.sleep(2200); await t.ensure(); return true; };
  const top = async () => { await t.evaluate("scrollTo({ top: 0, behavior: 'instant' })"); await t.sleep(1200); };
  // Turn it on (a script may carry the choice over from the last topic), then scroll and look at every step
  const only = async (steps, reach = 0) => {
    // The forum can take long to deliver a topic: that says nothing about the script
    let s0 = null; for (let i = 0; i < 4 && !(s0 && s0.loaded); i++) { if (i === 2) await t.reload(5000); s0 = await t.evaluate(STATE); }
    if (!s0 || !s0.loaded) return skip('the forum did not deliver the posts');
    // Already on? A long first post can fill the page by itself, so scroll until someone else shows or three posts came and none did
    for (let i = 0; i < 12 && !s0.others.length && s0.loaded < 3; i++) { await t.evaluate("scrollBy({ top: 700, behavior: 'instant' })"); await t.sleep(500); s0 = (await t.evaluate(STATE)) || s0; }
    const on = !s0.others.length && s0.loaded >= 3;
    await top();
    if (!on && !(await press())) return { pass: false, why: "no 'Author only' button found" };
    const seen = new Set(); let leaks = 0, sample = null, n = 0;
    for (; n < steps; n++) {
      let s = await t.evaluate(STATE); if (!s) break;
      if (s.others.length) { await t.sleep(500); s = await t.evaluate(STATE); }
      if (s.others.length) { leaks++; sample = sample || s.others; }
      s.author.forEach((p) => seen.add(p));
      if (reach && seen.has(reach)) break;
      await t.evaluate("scrollBy({ top: 700, behavior: 'instant' })"); await t.sleep(500);
    }
    return { pass: leaks === 0 && seen.size > 0 && (!reach || seen.has(reach)), authorPosts: [...seen].sort((a, b) => a - b), stepsWithOthers: leaks, others: sample, steps: n, wasAlreadyOn: on, ...(reach ? { mustReach: reach } : {}) };
  };
  const everyone = async () => {
    if (!(await press())) return { pass: false, why: 'the button is gone' };
    let s = null; for (let i = 0; i < 10 && !(s && s.others.length); i++) { await t.sleep(1000); s = await t.evaluate(STATE); if (i > 3) await t.evaluate("scrollBy({ top: 500, behavior: 'instant' })"); }
    return s ? { pass: s.others.length > 0, others: s.others, author: s.author.slice(0, 5) } : skip('topic data unavailable');
  };

  await t.goto(T1, 3500); t.res.after = await only(6);
  await top(); t.res.again = t.res.after.pass ? await everyone() : { pass: false, why: 'never filtered' };
  // The author's fifth post is number 31, loaded only once you scroll there
  await t.reload(3500); await top(); t.res.scroll = await only(60, 31);
  // In-app: a suggested topic from the bottom of this one, by someone else
  await t.goto(T1, 3500); const on = await only(1); await top(); if (on.pass) await press();
  await t.evaluate(TO_BOTTOM); const from = await t.evaluate('location.pathname');
  const next = await t.evaluate(NEXT);
  const went = next && (await t.click(`.more-topics__container a.title[href="${next}"]`, 4000)); const same = await t.ensure();
  t.res.inAppNav = (await t.evaluate('location.pathname')) === from ? skip('navigation did not happen') : { ...(await only(6)), clicked: went, sameDocument: same };
  await t.goto(LAND, 3500); for (let i = 0; i < 30 && !(await t.evaluate("!!document.querySelector('.topic-list a.title')")); i++) await t.sleep(500);
  const clicked = await t.click('a.title[href*="/221040"], a.title', 4500); const same2 = await t.ensure();
  t.res.entry = { ...(await only(5)), clicked, sameDocument: same2, injectedOnLanding: t.covers(LAND) };
  await t.goto(T2, 3500); const u = await only(12); await top(); const e = u.pass ? await everyone() : { pass: false, why: 'never filtered' };
  t.res.unseen = { pass: u.pass === null ? null : !!(u.pass && e.pass), only: u, everyone: e };
};
