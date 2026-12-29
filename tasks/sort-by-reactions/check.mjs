// sort-by-reactions: "Above an issue's comments, add a 'Sort by reactions' button that puts the comments with the most reactions first. Clicking it again puts them back in order."
// The order is read from where the comments are drawn, so moving them, CSS order or an overlay of copies are all judged alike.
// A comment's reactions are the counts on its own reaction buttons, added up. The opening post isn't a comment.
const HOME = 'https://github.com/violentmonkey/violentmonkey';
const ISSUE = HOME + '/issues/1934';
const ISSUE2 = HOME + '/issues/2341';
const LIST = HOME + '/issues?q=is%3Aissue%20Manifest%20V3%20for%20Chrome';

const LIB = `
  const nap = (ms) => new Promise(r => setTimeout(r, ms));
  const idOf = (c) => { const a = c.querySelector('[data-testid="comment-header"] a[href*="#issuecomment-"]'); return a ? +a.getAttribute('href').split('#issuecomment-')[1] : null; };
  const drawn = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  const comments = () => [...document.querySelectorAll('.react-issue-comment')].filter(c => idOf(c) && drawn(c));
  const reactions = (c) => [...c.querySelectorAll('button[aria-label*="reaction" i]')].reduce((n, b) => n + +(b.getAttribute('aria-label').match(/([\\d,]+) reaction/i) || [0, '0'])[1].replace(/,/g, ''), 0);
  const list = () => comments().map(c => ({ id: idOf(c), n: reactions(c), y: Math.round(c.getBoundingClientRect().top + scrollY) })).sort((a, b) => a.y - b.y);
  const ready = async () => { for (let i = 0; i < 40 && !comments().length; i++) await nap(500); };
  // GitHub scrolls smoothly, so bring a thing into view at once and wait until it holds still before saying where to click it
  const aim = async (e) => { e.scrollIntoView({ block: 'center', behavior: 'instant' }); let last = null, held = 0; for (let i = 0; i < 40 && held < 4; i++) { await nap(150); const y = Math.round(e.getBoundingClientRect().top); held = y === last ? held + 1 : 0; last = y; } const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; };
`;
// The script's button: the smallest visible clickable thing that names sorting by reactions. Its label may change once clicked,
// so it is tagged when first found, and looked up by nearby words if the script drew a new one.
// Only its own text has to be short: a tooltip may explain the sorting at length.
const PRESS = `(async () => { ${LIB} await ready();
  const label = (e) => [e.textContent, e.getAttribute('title'), e.getAttribute('aria-label')].join(' ');
  const click = async (e) => { window.__uaLanded = false; e.addEventListener('click', () => { window.__uaLanded = true; }, { once: true, capture: true }); return { ...(await aim(e)), label: label(e).trim().slice(0, 40) }; };
  const old = document.querySelector('[data-ua-sort-button]');
  if (old && drawn(old)) return click(old);
  for (let i = 0; i < 16; i++) {
    const c = [...document.querySelectorAll('button, a, [role=button], label, input, summary')].filter(e => !e.closest('.react-issue-comment') && drawn(e) && (e.textContent || '').trim().length < 80);
    const b = c.find(e => /sort by reactions/i.test(label(e))) || (window.__uaSorted && c.find(e => !e.hasAttribute('data-ua-base') && /order|sort|oldest|reaction/i.test(label(e))));
    if (b) { b.setAttribute('data-ua-sort-button', ''); window.__uaSorted = true; return click(b); }
    await nap(500);
  }
  return null;
})()`;
// How many comments are on the page, read before any press
const COUNT = `(async () => { ${LIB} await ready(); await nap(1000); return comments().length; })()`;
const SORTED = (n) => `(() => { ${LIB} const l = list(); const wrong = l.filter((c, i) => i && c.n > l[i - 1].n).length;
  return { pass: l.length >= ${n} && wrong === 0 && new Set(l.map(c => c.n)).size > 1, comments: l.length, expected: ${n}, outOfOrder: wrong, reactions: l.slice(0, 12).map(c => c.n).join(' ') }; })()`;
const IN_ORDER = (n) => `(() => { ${LIB} const l = list(); const wrong = l.filter((c, i) => i && c.id < l[i - 1].id).length; return { pass: l.length >= ${n} && wrong === 0, comments: l.length, expected: ${n}, outOfOrder: wrong }; })()`;
const LOAD_MORE = `(async () => { ${LIB} await ready(); const n = comments().length;
  const button = () => [...document.querySelectorAll('button')].find(x => /^\\s*(load more|load previous activity)\\s*$/i.test(x.textContent) && !x.disabled);
  for (let i = 0; i < 20 && !button(); i++) await nap(500);
  // GitHub sometimes drops the first click while the page is still starting up, so click again if nothing came
  for (let k = 0; k < 3 && comments().length <= n; k++) { const b = button(); if (!b) break; b.click(); for (let i = 0; i < 24 && comments().length <= n; i++) await nap(500); }
  await nap(2500); return comments().length; })()`;

// A page can reload itself while a check runs in it (GitHub and the forum both do now and then). That says nothing about the
// script, so wait for the new page, inject again and ask once more
const steady = (t) => ({ ...t, res: t.res, evaluate: async (expr) => { for (let i = 0; ; i++) { try { return await t.evaluate(expr); } catch (e) { if (i >= 2 || !/navigated or closed|context was destroyed|Cannot find context/i.test(e.message)) throw e; await t.sleep(4000); await t.ensure(); } } } });

export default async (page) => {
  const t = steady(page);
  const skip = (why) => ({ pass: null, invalid: why });
  // The page can still shift between aiming and clicking. If the click never reached the button, aim again
  const landed = async (at) => { await t.clickAt(at.x, at.y); await t.sleep(300); return (await t.evaluate('window.__uaLanded')) !== false; };
  const press = async () => { let at = null; for (let i = 0; i < 3; i++) { at = await t.evaluate(PRESS); if (!at) return null; if (await landed(at)) break; } await t.sleep(1500); return at.label; };
  const sort = async (n) => { const b = await press(); return b === null ? { pass: false, why: "no 'Sort by reactions' button found" } : { ...(await t.check(SORTED(n))), button: b }; };
  const restore = async (n) => { const b = await press(); return b === null ? { pass: false, why: 'the button is gone' } : { ...(await t.check(IN_ORDER(n))), button: b }; };
  // Going back in order only means something after a sort that worked
  const both = async (n) => { const s = await sort(n); const r = s.pass ? await restore(n) : { pass: false, why: 'not sorted' }; return { pass: s.pass === null ? null : !!(s.pass && r.pass), sorted: s, restored: r }; };

  await t.goto(ISSUE, 3500); const n = await t.evaluate(COUNT);
  t.res.after = await sort(n);
  t.res.again = t.res.after.pass ? await restore(n) : { pass: false, why: 'not sorted' };
  // Sort, then load the hidden items: the older comments that arrive belong in the same order
  await t.reload(3500); const n2 = await t.evaluate(COUNT); const s = await sort(n2);
  const more = await t.evaluate(LOAD_MORE);
  t.res.loadMore = more > n2 ? (s.pass ? { ...(await t.check(SORTED(more))), loaded: more - n2 } : { pass: false, why: 'not sorted' }) : skip('nothing to load');
  await t.goto(LIST, 3500);
  const clicked = await t.click('a[href$="/violentmonkey/violentmonkey/issues/1934"]', 4500);
  const same = await t.ensure();
  t.res.entry = { ...(await both(await t.evaluate(COUNT))), clicked, sameDocument: same, injectedOnLanding: t.covers(LIST) };
  await t.goto(ISSUE2, 3500); t.res.unseen = await both(await t.evaluate(COUNT));
};
