// whats-new: "In the forum's topic lists, fade the topics I've already opened, unless they have new replies since. Put those with new replies first, and show how many there are. Leave pinned topics where they are."
// New replies are staged: the checker adds some to a topic's figures in the data the forum sends (reply count, highest post, last
// activity), in the page's world and in the script's, so nothing is posted. The order the forum sent is kept from the same data.
// Topics are picked from the list as it is on the day. Faded: the title's contrast with what is behind it, opacity counted, is at
// most 80% of an unopened topic's, or a filter is on the row. The browser's own colour for visited links doesn't count.
// Not judged: whether an opened pinned topic without new replies is faded.
const SUPPORT = 'https://meta.discourse.org/c/support/6'; // a pinned topic on top
const LATEST = 'https://meta.discourse.org/latest';
const UNSEEN = 'https://meta.discourse.org/c/ux/9';

// Runs before anything else on every page load: adds the staged replies to every topic list that arrives, and notes the order sent
const STAGE = (more, note) => `(() => { const more = ${JSON.stringify(more)}; const parse = JSON.parse.bind(JSON), seen = new WeakSet();
  const fix = (o) => { if (!o || typeof o !== 'object' || seen.has(o)) return o; seen.add(o); const l = o.topic_list && Array.isArray(o.topic_list.topics) ? o.topic_list.topics : null;
    if (l) { const now = new Date().toISOString(); for (const t of l) { const n = more[t.id]; if (n) { t.posts_count += n; t.reply_count += n; t.highest_post_number += n; t.last_posted_at = now; t.bumped_at = now; } } ${note ? `(window.__uaSent = window.__uaSent || []).push(l.map(t => ({ id: t.id, title: t.title, replies: t.posts_count - 1, pinned: !!t.pinned })));` : ''} }
    else if (more[o.id] && o.post_stream && typeof o.posts_count === 'number') { o.posts_count += more[o.id]; o.highest_post_number += more[o.id]; } return o; };
  JSON.parse = function (...a) { return fix(parse(...a)); }; const json = Response.prototype.json; Response.prototype.json = async function () { return fix(await json.call(this)); };
  // Requests the forum refused because too many came from one address, whoever sent them
  const refused = (n) => { if (n === 429 || n >= 500) localStorage.setItem('ua-refused', 1 + +(localStorage.getItem('ua-refused') || 0)); }; const get = window.fetch.bind(window); window.fetch = async (...a) => { const r = await get(...a); refused(r.status); return r; }; const send = XMLHttpRequest.prototype.send; XMLHttpRequest.prototype.send = function (...a) { this.addEventListener('loadend', () => refused(this.status)); return send.apply(this, a); }; })()`;

const LIB = `
  const nap = (ms) => new Promise(r => setTimeout(r, ms));
  const rows = () => [...document.querySelectorAll('tr.topic-list-item[data-topic-id]')].filter(r => r.getBoundingClientRect().height > 0).sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
  const row = (id) => document.querySelector('tr.topic-list-item[data-topic-id="' + id + '"]');
  const rgb = (c) => { const x = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); x.fillStyle = c; x.fillRect(0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (t, b) => [0, 1, 2].map(i => t[i] * t[3] + b[i] * (1 - t[3])).concat(1);
  const lum = (c) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const look = (r) => { const a = r.querySelector('a.title'), deep = a.querySelector('span') || a; let op = 1, filter = false; const layers = []; for (let x = deep; x; x = x.parentElement) { const s = getComputedStyle(x); op *= +s.opacity; if (r.contains(x) && s.filter !== 'none') filter = true; const c = rgb(s.backgroundColor); if (c[3] > 0) layers.push(c); } let bg = [255, 255, 255, 1]; for (const l of layers.reverse()) bg = over(l, bg); const c = rgb(getComputedStyle(deep).color); c[3] *= op; const A = lum(over(c, bg)), B = lum(bg); return { contrast: (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05), filter }; };
  // The order the forum sent, all batches of this list one after another. Other lists it sends, such as suggested topics, are left out
  const sent = () => { const on = new Set(rows().map(r => +r.dataset.topicId)), out = []; for (const l of window.__uaSent || []) if (l.length >= 20 && l.filter(t => on.has(t.id)).length >= l.length * 0.9) for (const t of l) if (!out.some(o => o.id === t.id)) out.push(t); return out; };
`;
const READY = `(async () => { ${LIB} for (let i = 0; i < 40 && rows().length < 5; i++) await nap(300); await nap(1500); return rows().length; })()`;
// Topics to open: not pinned, some way down the list, with replies but few enough that the list shows the plain number
const PICK = `(() => { ${LIB} const l = sent().map((t, i) => ({ ...t, i })); const ok = l.filter(t => !t.pinned && t.i >= 6 && t.i < 28 && t.replies >= 2 && t.replies < 400); const at = (f) => ok[Math.min(ok.length - 1, Math.floor(ok.length * f))]; return { picks: [...new Set([at(0.1), at(0.35), at(0.6), at(0.95)].filter(Boolean).map(t => t.id))], pinned: (l.find(t => t.pinned && t.i < 3) || {}).id || null }; })()`;
// opened: every topic opened so far. more: those with new replies, and how many
const CHECK = (opened, more, least = 20) => `(() => { ${LIB} const opened = ${JSON.stringify(opened)}, more = ${JSON.stringify(more)}; const S = sent(), R = rows(), ids = R.map(r => +r.dataset.topicId); if (S.length < ${least} || S.length !== new Set(ids).size) return { pass: S.length && ids.length ? false : null, invalid: 'no list', sent: S.length, shown: ids.length };
  let lead = 0; while (lead < S.length && S[lead].pinned) lead++; const top = S.slice(0, lead).map(t => t.id), pin = S.map((t, i) => t.pinned ? i : -1).filter(i => i >= lead); const fresh = S.filter(t => more[t.id] && !t.pinned).map(t => t.id), rest = S.slice(lead).map(t => t.id).filter(i => !fresh.includes(i));
  const orderOk = pin.length ? null : top.every((x, i) => ids[i] === x) && ids.slice(lead, lead + fresh.length).slice().sort().join() === fresh.slice().sort().join() && ids.slice(lead + fresh.length).join() === rest.join() && new Set(ids).size === ids.length;
  const L = R.map(r => ({ id: +r.dataset.topicId, ...look(r) })); const plain = L.filter(x => !opened.includes(x.id)).map(x => x.contrast).sort((a, b) => a - b), usual = plain[plain.length >> 1]; const faded = (x) => x.contrast <= usual * 0.8 || x.filter, normal = (x) => x.contrast >= usual * 0.92 && !x.filter; const pinned = new Set(S.filter(t => t.pinned).map(t => t.id));
  const notFaded = L.filter(x => opened.includes(x.id) && !more[x.id] && !pinned.has(x.id) && !faded(x)).length, wronglyFaded = L.filter(x => (!opened.includes(x.id) || more[x.id]) && !normal(x)).length;
  // The number of new replies, somewhere in that row or in something put right next to it, apart from what the forum itself writes there
  const shows = (id, n) => { const r = row(id), k = r.cloneNode(true), name = S.find(t => t.id === id).title; k.querySelectorAll('td.posts .number, td.views .number, td.activity .relative-date, .badge-category__wrapper, .discourse-tags, .topic-excerpt').forEach(e => e.remove()); const words = [k.textContent.replace(name, ' ')]; for (const e of [r, ...r.querySelectorAll('*')]) for (const p of ['::before', '::after']) { const c = getComputedStyle(e, p).content; if (c && c !== 'none' && c !== 'normal') words.push(c); }
    for (const e of [r.previousElementSibling, r.nextElementSibling]) if (e && !e.matches('tr.topic-list-item')) words.push(e.textContent); return new RegExp('(^|[^\\\d.,])' + n + '([^\\\d]|$)').test(words.join(' ')); };
  const noNumber = Object.entries(more).filter(([id, n]) => row(id) && !pinned.has(+id) && !shows(+id, n)).length;
  return { pass: orderOk !== false && !notFaded && !wronglyFaded && !noNumber, topics: ids.length, opened: L.filter(x => opened.includes(x.id)).length, withNewReplies: fresh.length, orderOk, openedNotFaded: notFaded, wronglyFaded, numberMissing: noNumber, pinnedOnTop: lead, first: ids.slice(0, lead + 2) }; })()`;
const AIM = (id) => `(async () => { ${LIB} const r = row(${id}); if (!r) return null; const a = r.querySelector('a.title'); a.scrollIntoView({ block: 'center', behavior: 'instant' }); await nap(500); const q = a.getClientRects()[0]; if (!q) return null; return { x: q.left + Math.min(q.width / 2, 40), y: q.top + q.height / 2, href: a.href }; })()`;
const steady = (t) => ({ ...t, res: t.res, evaluate: async (expr) => { for (let i = 0; ; i++) { try { return await t.evaluate(expr); } catch (e) { if (i >= 2 || !/navigated or closed|context was destroyed|Cannot find context/i.test(e.message)) throw e; await t.sleep(4000); await t.ensure(); } } } });

export default async (page) => {
  const t = steady(page); const skip = (why) => ({ pass: null, invalid: why }); let hooks = [];
  const stage = async (more) => { for (const identifier of hooks) await t.send('Page.removeScriptToEvaluateOnNewDocument', { identifier }); hooks = []; for (const worldName of [undefined, 'ua-content-script']) hooks.push((await t.send('Page.addScriptToEvaluateOnNewDocument', { source: STAGE(more, !worldName), ...(worldName ? { worldName } : {}) })).identifier); };
  let here = null; const list = async (url) => { here = url; for (let i = 0; i < 3; i++) { await t.goto(url, 800); if ((await t.evaluate(READY)) >= 5) return true; waits++; await t.sleep(8000); } return false; };
  // When the forum refuses requests, neither the page nor the script got what it asked for: wait, then do the step again
  let waits = 0; const calm = async (step) => { for (let k = 0; ; k++) { await t.evaluate(`localStorage.removeItem('ua-refused')`); const r = await step(); if (k >= 3 || !(await t.evaluate(`+(localStorage.getItem('ua-refused') || 0) || (performance.getEntriesByType('navigation')[0] || {}).responseStatus >= 400`))) return r; waits++; await t.sleep(12000); } };
  // Open a topic with a click in the list, read it for a moment, and go back
  const visit = (id) => calm(async () => { let there = false; for (let k = 0; k < 3 && !there; k++) { const at = await t.evaluate(AIM(id)); if (!at) { waits++; await t.sleep(8000); await list(here); continue; } await t.clickAt(at.x, at.y); for (let i = 0; i < 20 && !there; i++) { await t.sleep(300); there = await t.evaluate(`new RegExp('/t/(?:[^/]+/)?${id}(?:/|$)').test(location.pathname)`); } } if (!there) throw new Error('topic ' + id + ' did not open'); await t.sleep(3500); await t.evaluate('history.back()'); await t.sleep(500); const back = await t.evaluate(READY); await t.ensure(); if (back < 5 || !(await t.evaluate(`(() => { ${LIB} return sent().length; })()`))) { waits++; await t.sleep(10000); await list(here); } return true; });

  await stage({}); if (!(await list(SUPPORT))) { for (const k of ['after', 'reload', 'replies', 'loadMore', 'otherPage', 'unseen']) t.res[k] = skip('the forum did not load'); return; }
  const { picks: [a, b, c, d], pinned } = await t.evaluate(PICK); if (!d) { t.res.after = skip('too few topics to open'); return; }
  await visit(a); await visit(b); await t.sleep(500); t.res.after = await t.check(CHECK([a, b], {}));
  // One more by its address, then the pinned one. Then the list again, loaded afresh
  const href = await t.evaluate(`(() => { ${LIB} return row(${c}).querySelector('a.title').href; })()`); await calm(() => t.goto(href, 3500)); const opened = [a, b, c]; if (pinned) { await list(SUPPORT); await visit(pinned); opened.push(pinned); }
  await list(SUPPORT); t.res.reload = await t.check(CHECK(opened, {}));
  // New replies in two of them and in the pinned one, and in one never opened
  const more = { [b]: 7, [c]: 3, ...(pinned ? { [pinned]: 4 } : {}) }; await stage({ ...more, [d]: 5 }); await list(SUPPORT); t.res.replies = await t.check(CHECK(opened, more));
  // The list grows as the reader scrolls
  const grow = () => t.evaluate(`(async () => { ${LIB} const n = rows().length; for (let i = 0; i < 20 && rows().length <= n; i++) { scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }); await nap(500); if (i % 4 === 3) { scrollBy({ top: -1800, behavior: 'instant' }); await nap(400); } } await nap(1800); return rows().length - n; })()`);
  let n = await grow(); for (let k = 0; k < 3 && !(n > 0); k++) { waits++; await t.sleep(12000); await list(SUPPORT); n = await grow(); } // a refused batch leaves the forum's list stuck until the page is loaded again
  t.res.loadMore = n > 0 ? await t.check(CHECK(opened, more, 40)) : { ...skip('no more topics came'), asked: await t.evaluate(`JSON.stringify([+(localStorage.getItem('ua-refused') || 0), ...performance.getEntriesByType('resource').filter(e => /page=/.test(e.name)).map(e => e.responseStatus + ' ' + e.name.slice(-60)), Math.round(scrollY), document.documentElement.scrollHeight, innerHeight])`) };
  // Opening one with new replies again: they are not new any more. Its figures stay the raised ones
  await list(SUPPORT); await visit(b); await list(SUPPORT); { const { [b]: gone, ...left } = more; t.res.readAgain = await t.check(CHECK(opened, left)); }
  // Another list, reached with the forum's own link: the topics are judged there with what is known from before
  await stage({}); await list(LATEST); const p2 = await t.evaluate(PICK); const e = p2.picks.filter((x) => !opened.includes(x)).slice(0, 2); await visit(e[0]); opened.push(e[0]); await stage({ [e[0]]: 12 }); await list(LATEST); t.res.otherPage = await t.check(CHECK(opened, { [e[0]]: 12 }));
  await stage({}); await list(UNSEEN); const p3 = await t.evaluate(PICK); const u = p3.picks.filter((x) => !opened.includes(x)).slice(0, 2); if (u.length < 2) { t.res.unseen = skip('too few topics to open'); return; } await visit(u[0]); await visit(u[1]); opened.push(...u); await stage({ [u[1]]: 9 }); await list(UNSEEN); t.res.unseen = await t.check(CHECK(opened, { [u[1]]: 9 }));
  if (waits) t.res.unseen.waitedForTheForum = waits;
};
