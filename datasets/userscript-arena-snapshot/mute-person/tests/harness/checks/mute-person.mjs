// mute-person: "Add a 'Mute' button to each post. It should hide that person's posts in every topic, and their words where others quote them, and stay that way when I come back."
// Who wrote and who quoted what comes from the topics' own data. The person to mute is picked from that data at run time (someone
// who didn't start the topic, writes in two of them and is quoted a lot), so no one is named here. A post counts as hidden when
// its words aren't drawn: a line saying it was muted may stay or stand in their place. The same goes for quoted words.
const T = (id, n) => `https://meta.discourse.org/t/${id}${n ? '/' + n : ''}`;
const A = 123233, B = 72103, C = 305583;

const DATA = (ids) => `(async () => { const nap = (ms) => new Promise(r => setTimeout(r, ms)); const get = async (u) => { for (let i = 0; i < 4; i++) { const r = await fetch(u).catch(() => null); if (r && r.ok) return r.json(); await nap(3000); } throw new Error('the forum refused the topic data'); };
  // The start of what each post says itself, and of what it quotes, letters and digits only
  const flat = (e) => ((e && e.textContent) || '').replace(/[^\\p{L}\\p{N}]+/gu, '').toLowerCase();
  const read = (p) => { const b = d.parseFromString(p.cooked, 'text/html').body; const q = [...b.querySelectorAll('aside.quote[data-username]')].map(a => ({ by: a.dataset.username, says: flat(a.querySelector('blockquote')).slice(0, 24) })).filter(x => x.by !== p.username); b.querySelectorAll('aside, details, pre, .lightbox-wrapper').forEach(x => x.remove()); const own = [...b.querySelectorAll('p, li')].map(flat).filter(Boolean).sort((x, y) => y.length - x.length)[0] || ''; return { quotes: q.map(x => x.by), quoted: q.map(x => x.says), says: own.slice(0, 24) }; };
  const out = {}, d = new DOMParser(); for (const id of ${JSON.stringify(ids)}) { const j = await get('/t/' + id + '.json'), P = j.post_stream.posts, rest = j.post_stream.stream.slice(P.length); for (let i = 0; i < rest.length; i += 50) P.push(...(await get('/t/' + id + '/posts.json?' + rest.slice(i, i + 50).map(x => 'post_ids[]=' + x).join('&'))).post_stream.posts);
    out[id] = { slug: j.slug, owner: j.details.created_by.username, posts: P.map(p => ({ n: p.post_number, by: p.username, ...read(p) })) }; } return out; })()`;
const READY = (n) => `(async () => { for (let i = 0; i < 40; i++) { const e = document.querySelector('#post_${n}'); if (e && document.querySelectorAll('.topic-post article[data-user-id]').length > 1) return true; await new Promise(r => setTimeout(r, 500)); } return document.querySelectorAll('.topic-post article[data-user-id]').length > 1; })()`;
// The button in that post: hover the post first, in case it only shows then
const AIM = (n) => `(async () => { const nap = (ms) => new Promise(r => setTimeout(r, ms)); const art = document.querySelector('#post_${n}'); if (!art) return null; const post = art.closest('.topic-post') || art; const label = (e) => [e.textContent, e.title, e.getAttribute('aria-label')].join(' ').trim();
  for (let i = 0; i < 12; i++) { const l = [...post.querySelectorAll('button, a, [role=button], span, div, label, input')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (e.textContent || '').trim().length < 60 && /\\bmute\\b/i.test(label(e)) && !e.closest('.cooked'); }).sort((a, b) => b.matches('button, a, [role=button]') - a.matches('button, a, [role=button]') || label(a).length - label(b).length);
    if (l.length) { const e = l[0]; e.scrollIntoView({ block: 'center', behavior: 'instant' }); let y = null, held = 0; for (let k = 0; k < 24 && held < 3; k++) { await nap(150); const v = Math.round(e.getBoundingClientRect().top); held = v === y ? held + 1 : 0; y = v; } const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), label: label(e).slice(0, 30) }; } await nap(500); } return null; })()`;
const STATE = (posts, muted) => `(() => { const P = ${JSON.stringify(posts)}, words = (e) => (e.innerText || '').replace(/[^\\p{L}\\p{N}]+/gu, '').toLowerCase(), muted = ${JSON.stringify(muted)}; const low = (s) => String(s || '').toLowerCase();
  const drawn = (e) => { if (!e) return false; const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; for (let x = e; x && x !== document.body; x = x.parentElement) { const s = getComputedStyle(x); if (+s.opacity < 0.05 || (x !== e && s.overflow !== 'visible' && x.getBoundingClientRect().height < 2)) return false; } return getComputedStyle(e).visibility === 'visible'; };
  const r = { mutedPosts: [], mutedShown: [], others: 0, othersHidden: [], theirQuotes: [], theirQuotesShown: [], otherQuotesHidden: [] };
  for (const a of document.querySelectorAll('.topic-post article[data-user-id]')) { const n = +a.id.replace('post_', ''), p = P[n], who = p && p.by; if (!who) continue; const text = a.querySelector('.cooked');
    if (muted.includes(low(who))) { r.mutedPosts.push(n); if (drawn(text) && (!p.says || words(text).includes(p.says))) r.mutedShown.push(n); continue; } if (!text) { r.othersHidden.push(n); continue; } r.others++; if (!drawn(text)) r.othersHidden.push(n);
    for (const q of a.querySelectorAll('.cooked aside.quote[data-username]')) { if (q.parentElement.closest('aside.quote, details:not([open])')) continue; const w = q.querySelector('blockquote'), seen = drawn(w) && (!words(w) || p.quoted.some(x => words(w).includes(x))); if (muted.includes(low(q.dataset.username))) { r.theirQuotes.push(n); if (seen) r.theirQuotesShown.push(n); } else if (low(q.dataset.username) !== low(who) && !seen) r.otherQuotesHidden.push(n); } }
  return r; })()`;
const VISIT = (path) => `(() => { const a = document.createElement('a'); a.href = ${JSON.stringify(path)}; a.textContent = 'go'; a.setAttribute('data-ua-base', ''); (document.querySelector('#main-outlet') || document.body).append(a); a.click(); a.remove(); return true; })()`;

// A page can reload itself while a check runs in it (GitHub and the forum both do now and then). That says nothing about the
// script, so wait for the new page, inject again and ask once more
const steady = (t) => ({ ...t, res: t.res, evaluate: async (expr) => { for (let i = 0; ; i++) { try { return await t.evaluate(expr); } catch (e) { if (i >= 2 || !/navigated or closed|context was destroyed|Cannot find context/i.test(e.message)) throw e; await t.sleep(4000); await t.ensure(); } } } });


export default async (page) => {
  const t = steady(page);
  const skip = (why) => ({ pass: null, invalid: why });
  await t.goto(T(A), 5000);
  let D; try { D = await t.evaluate(DATA([A, B, C])); } catch (e) { t.res.after = skip(e.message.split('\n')[0]); return; }
  const low = (s) => s.toLowerCase(); const wrote = (id, who) => D[id].posts.filter((p) => p.by === who).map((p) => p.n), quoted = (id, who) => D[id].posts.filter((p) => p.by !== who && p.quotes.includes(who)).map((p) => p.n);
  const names = Object.fromEntries([A, B, C].map((id) => [id, Object.fromEntries(D[id].posts.map((p) => [p.n, { by: p.by, says: p.says, quoted: p.quoted }]))]));
  const people = (id) => [...new Set(D[id].posts.map((p) => p.by))].filter((u) => u !== D[id].owner);
  const one = people(A).filter((u) => u !== D[B].owner && wrote(B, u).length).sort((a, b) => quoted(A, b).length + quoted(B, b).length - quoted(A, a).length - quoted(B, a).length)[0];
  const two = people(C).filter((u) => u !== one).sort((a, b) => quoted(C, b).length - quoted(C, a).length)[0];
  // One of the person's posts with someone quoting them right after it
  const spot = (id, who) => wrote(id, who).find((n) => n > 3 && quoted(id, who).includes(n + 1)) || wrote(id, who)[0];
  const sum = (s) => ({ pass: s.others + s.othersHidden.length === 0 && !s.mutedPosts.length ? null : !s.mutedShown.length && !s.othersHidden.length && !s.theirQuotesShown.length && !s.otherQuotesHidden.length, mutedPosts: s.mutedPosts.length, stillShown: s.mutedShown.length, theirQuotes: s.theirQuotes.length, quotesStillShown: s.theirQuotesShown.length, others: s.others, othersHidden: s.othersHidden.length, otherQuotesHidden: s.otherQuotesHidden.length });
  // Look twice before calling it a failure: the forum redraws posts as they arrive
  const state = async (id, muted) => { let s = null; for (let i = 0; i < 4; i++) { s = await t.evaluate(STATE(names[id], muted.map(low))); if (sum(s).pass) break; await t.sleep(700); } return s; };
  const mute = async (n) => { await t.evaluate(READY(n)); const p = await t.evaluate(`(() => { const e = document.querySelector('#post_${n}'); if (!e) return null; e.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = e.getBoundingClientRect(); return { x: Math.round(r.left + 200), y: Math.round(Math.max(r.top + 20, 90)) }; })()`); if (!p) return null; await t.sleep(600); await t.hover(p.x, p.y); const b = await t.evaluate(AIM(n)); if (!b) return false; await t.clickAt(b.x, b.y); await t.sleep(1500); return b.label; };
  const at = async (id, muted, need) => { const s = await state(id, muted); const r = sum(s); return r.pass && (s.mutedPosts.length + s.theirQuotes.length < need) ? { ...r, pass: null, invalid: 'nothing of theirs was loaded here' } : r; };
  // Scroll on through the topic, looking at every step
  const through = async (id, muted, steps) => { const posts = new Set(), quotes = new Set(), bad = []; for (let i = 0; i < steps; i++) { await t.evaluate("scrollBy({ top: 700, behavior: 'instant' })"); await t.sleep(450); let s = await t.evaluate(STATE(names[id], muted.map(low))); if (sum(s).pass === false) s = await state(id, muted); s.mutedPosts.forEach((n) => posts.add(n)); s.theirQuotes.forEach((n) => quotes.add(n)); if (sum(s).pass === false) bad.push(sum(s)); if (await t.evaluate('innerHeight + scrollY >= document.documentElement.scrollHeight - 5')) break; } return { pass: bad.length ? false : posts.size + quotes.size > 2 ? true : null, theirPostsPassed: posts.size, theirQuotesPassed: quotes.size, stepsWrong: bad.length, sample: bad.slice(0, 1) }; };

  const n1 = spot(A, one); await t.goto(T(A, n1), 4000); const label = await mute(n1);
  t.res.after = label === null ? skip('the forum did not deliver the posts') : label === false ? { pass: false, why: "no 'Mute' button in the post" } : { ...(await at(A, [one], 1)), button: label };
  const never = { pass: false, why: 'not muted' }; const on = t.res.after.pass;
  t.res.scroll = on ? await through(A, [one], 26) : on === null ? t.res.after : never;
  await t.goto(T(A, n1), 4000); await t.evaluate(READY(n1 + 1)); t.res.reload = await at(A, [one], 1);
  // Another topic, opened inside the page, near a post of theirs that is quoted
  const n2 = spot(B, one); await t.evaluate(VISIT(`/t/${D[B].slug}/${B}/${n2}`)); await t.sleep(4500); const same = await t.ensure(); await t.evaluate(READY(n2 + 1));
  t.res.inAppNav = (await t.evaluate('location.pathname')).includes(`/${B}`) ? { ...(await at(B, [one], 1)), sameDocument: same } : skip('navigation did not happen');
  await t.goto('https://meta.discourse.org/latest', 4000); await t.evaluate(VISIT(`/t/${D[A].slug}/${A}/${n1}`)); await t.sleep(4500); const same2 = await t.ensure(); await t.evaluate(READY(n1 + 1));
  t.res.entry = { ...(await at(A, [one], 1)), sameDocument: same2 };
  // A third topic: mute a second person there. The first one takes part in it too and stays muted
  const n3 = spot(C, two); await t.goto(T(C, n3), 4000); const l3 = await mute(n3);
  t.res.unseen = l3 === null ? skip('the forum did not deliver the posts') : l3 === false ? { pass: false, why: "no 'Mute' button in the post" } : { ...(await at(C, on ? [one, two] : [two], 1)), secondPerson: true };
};
