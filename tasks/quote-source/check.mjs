// quote-source: "When a comment quotes an earlier one, add a 'See original' link to the quote that takes me to the comment it's from. No link if that isn't in the thread."
// The original is the one earlier comment (or the opening post) whose own words, not its quotes, hold the whole quote. Letters and
// digits are compared, so formatting, emoji and line breaks don't matter.
// Not judged: quotes under 15 letters, quotes with a quote inside, ones that fit several comments, ones that match only in part
// or only with other punctuation (shortened or edited by hand), and, while older comments are still hidden, ones with no original among those on the page.
const TM = 'https://github.com/Tampermonkey/tampermonkey/issues/644'; // quotes from the thread and from announcements elsewhere
const GO = 'https://github.com/golang/go/issues';
const LIST = GO + '?q=is%3Aissue%20binary%20integer%20literals%20in%3Atitle';
const UNSEEN = GO + '/20733';

const LIB = `
  const nap = (ms) => new Promise(r => setTimeout(r, ms));
  const flat = (s) => s.replace(/[^\\p{L}\\p{N}]+/gu, '').toLowerCase();
  // The words of a body without its quotes, and without whatever the script put there
  const own = (b) => { const k = copy(b); k.querySelectorAll('blockquote').forEach(q => q.remove()); return flat(k.textContent); };
  // A copy without the script's own link, whatever arrow or icon stands in it
  const copy = (b) => { const k = b.cloneNode(true); k.querySelectorAll('*').forEach(e => { if (/^[^\\p{L}]*see original[^\\p{L}]*$/iu.test(e.textContent)) e.remove(); }); return k; };
  const plain = (s) => s.replace(/\\s+/g, '').toLowerCase();
  const ownPlain = (b) => { const k = copy(b); k.querySelectorAll('blockquote').forEach(q => q.remove()); return plain(k.textContent); };
  const body = (c) => c.querySelector('.markdown-body');
  const thread = () => { const op = document.querySelector('[data-testid="issue-body-viewer"]'); const l = [...document.querySelectorAll('.react-issue-comment')].map(e => ({ e, id: +((e.querySelector('[data-testid="comment-header"] a[href*="#issuecomment-"]') || { getAttribute: () => '' }).getAttribute('href').split('#issuecomment-')[1] || 0) })).filter(x => x.id && body(x.e)); return [...(op && body(op) ? [{ e: op, id: 0 }] : []), ...l.sort((a, b) => a.id - b.id)].map(x => ({ ...x, own: own(body(x.e)), plain: ownPlain(body(x.e)) })); };
  const moreButton = () => [...document.querySelectorAll('button')].find(x => /^\\s*(load more|load previous activity)\\s*$/i.test(x.textContent) && !x.disabled);
  const ready = async () => { for (let i = 0; i < 40 && thread().length < 3; i++) await nap(500); };
  const links = () => [...document.querySelectorAll('a, button, [role=button], [role=link], span, div')].filter(e => { if (!/^[^\\p{L}]*see original[^\\p{L}]*$/iu.test(e.textContent || e.getAttribute('aria-label') || '')) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility === 'visible'; }).filter((e, i, l) => !l.some(o => o !== e && e.contains(o)));
  const quotes = () => { const t = thread(), hidden = !!moreButton(), out = []; t.forEach((c, i) => { for (const q of body(c.e).querySelectorAll('blockquote')) { if (q.parentElement.closest('blockquote')) continue; const k = copy(q); const s = flat(k.textContent); let to; if (i === 0 || q.querySelector('blockquote') || s.length < 15) to = null; else { const hits = t.slice(0, i).filter(x => x.own.includes(s)); if (hits.length === 1) to = hits[0].plain.includes(plain(k.textContent)) ? hits[0].id : null; else if (hits.length || hidden || t.slice(0, i).some(x => x.own.includes(s.slice(0, 12)) || x.own.includes(s.slice(-12)))) to = null; else to = 'none'; } out.push({ q, in: c.id, to, text: q.textContent.trim().replace(/\\s+/g, ' ').slice(0, 40) }); } }); return out; };
  // Each link belongs to the nearest quote of the comment it stands in
  const paired = () => { const Q = quotes(), stray = []; for (const l of links()) { const r = l.getBoundingClientRect(), y = (r.top + r.bottom) / 2; let best = null, d = 80; for (const x of Q) { const b = x.q.getBoundingClientRect(); if (b.right < r.left - 300 || b.left > r.right + 300) continue; const g = y < b.top ? b.top - y : y > b.bottom ? y - b.bottom : 0; const e = Math.abs(y - b.bottom) < Math.abs(y - b.top) ? Math.abs(y - b.bottom) : Math.abs(y - b.top); if (g < 80 && (best === null || g < d || (g === d && e < best.e))) { d = g; best = { x, e }; } } if (best) (best.x.links = best.x.links || []).push(l); else stray.push(l); } return Q; };
`;
const CHECK = `(async () => { ${LIB} await ready(); const Q = paired(); const want = Q.filter(x => typeof x.to === 'number'), none = Q.filter(x => x.to === 'none'); const missing = want.filter(x => !x.links), extra = none.filter(x => x.links), twice = want.filter(x => x.links && x.links.length > 1);
  return { pass: want.length < 3 ? null : !missing.length && !extra.length && !twice.length, quotes: Q.length, withOriginal: want.length, missing: missing.length, withoutOriginal: none.length, wronglyLinked: extra.length, linkedTwice: twice.length, notJudged: Q.filter(x => x.to === null).length, sample: [...missing.map(x => 'no link: ' + x.text), ...extra.map(x => 'linked: ' + x.text)].slice(0, 3) }; })()`;
const AIM = (nth) => `(async () => { ${LIB} const l = paired().filter(x => typeof x.to === 'number' && x.links); if (!l.length) return null; const x = l[Math.min(${nth}, l.length - 1)], e = x.links[0]; const at = () => { const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; }; e.scrollIntoView({ block: 'center', behavior: 'instant' }); let last = null, held = 0; for (let i = 0; i < 40 && held < 4; i++) { await nap(150); const y = at().y; held = y === last ? held + 1 : 0; last = y; } return { ...at(), to: x.to, from: x.in, text: x.text, of: l.length }; })()`;
// There when the original fills a fair part of the screen: 200 px of it, or most of a short one
const THERE = (id) => `(() => { ${LIB} const c = thread().find(x => x.id === ${id}); if (!c) return { pass: false, why: 'the original is gone' }; const r = c.e.getBoundingClientRect(), seen = Math.min(r.bottom, innerHeight) - Math.max(r.top, 60); return { pass: seen > Math.min(200, r.height * 0.6), originalTop: Math.round(r.top), scrollY: Math.round(scrollY) }; })()`;
const LOAD_ALL = `(async () => { ${LIB} await ready(); const n = thread().length; for (let k = 0; k < 16; k++) { const b = moreButton(); if (!b) break; const m = thread().length; b.click(); for (let i = 0; i < 12 && thread().length === m; i++) await nap(400); await nap(500); } await nap(2500); return { before: n, now: thread().length, left: !!moreButton() }; })()`;

// A page can reload itself while a check runs in it (GitHub and the forum both do now and then). That says nothing about the
// script, so wait for the new page, inject again and ask once more
const steady = (t) => ({ ...t, res: t.res, evaluate: async (expr) => { for (let i = 0; ; i++) { try { return await t.evaluate(expr); } catch (e) { if (i >= 2 || !/navigated or closed|context was destroyed|Cannot find context/i.test(e.message)) throw e; await t.sleep(4000); await t.ensure(); } } } });


export default async (page) => {
  const t = steady(page);
  const skip = (why) => ({ pass: null, invalid: why });
  const both = (a, b) => ({ ...a, ...b, pass: a.pass === false || b.pass === false ? false : a.pass === null || b.pass === null ? null : true });
  // Click a few links with the mouse: each must bring its own original on screen
  const follow = async (nths) => { const steps = []; for (const n of nths) { const a = await t.evaluate(AIM(n)); if (!a) return { pass: false, why: 'no link to click' }; await t.clickAt(a.x, a.y); await t.settle({ quiet: 1500, max: 12000 }); steps.push({ quote: a.text, ...(await t.check(THERE(a.to))) }); if (n >= a.of - 1) break; } return { pass: steps.every((s) => s.pass), followed: steps.length, steps: steps.filter((s) => !s.pass).slice(0, 2) }; };

  await t.goto(TM, 5000); t.res.after = await t.check(CHECK);
  t.res.click = t.res.after.pass === null ? t.res.after : await follow([0, 4, 9]);
  // Load everything GitHub hides: new comments bring quotes, and older ones turn out to be the original of quotes already there
  await t.reload(5000); const all = await t.evaluate(LOAD_ALL);
  t.res.loadMore = all.left || all.now <= all.before ? skip('the older comments did not load') : { ...both(await t.check(CHECK), await follow([3, 15])), loaded: all.now - all.before };
  // From the issue list, inside the page. One quote here is from the opening post
  await t.goto(LIST, 5000); const clicked = await t.click('a[href$="/golang/go/issues/19308"]', 6000); const same = await t.ensure();
  t.res.entry = clicked ? { ...both(await t.check(CHECK), await follow([0, 1, 2, 3])), sameDocument: same, injectedOnLanding: t.covers(LIST) } : skip('the issue is not in the list');
  await t.goto(UNSEEN, 5000); const u = await t.evaluate(LOAD_ALL); t.res.unseen = u.left ? skip('the older comments did not load') : both(await t.check(CHECK), await follow([1, 8]));
};
