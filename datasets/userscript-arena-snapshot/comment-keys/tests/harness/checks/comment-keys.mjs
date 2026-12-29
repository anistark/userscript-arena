// comment-keys: "In issue threads, let me press J and K to move to the next and previous comment, and put an outline around the one I'm on."
// The outlined comment is found by comparing how each comment's box is drawn (outline, border, shadow) with how it was drawn before
// any key, or by a new box drawn around it. Pass: each press moves the outline by exactly one comment, and the comment's top is on
// screen and not covered (GitHub keeps a header stuck to the top). The first press may start at the opening post or the first comment.
const HOME = 'https://github.com/violentmonkey/violentmonkey';
const ISSUE = HOME + '/issues/1934';
const OTHER = HOME + '/issues/1023';
const ISSUE2 = HOME + '/issues/2341';
const LIST = HOME + '/issues?q=is%3Aissue%201023%20OR%201934';

const LIB = `
  const nap = (ms) => new Promise(r => setTimeout(r, ms));
  const idOf = (c) => { const a = c.querySelector('[data-testid="comment-header"] a[href*="#issuecomment-"]'); return a ? a.getAttribute('href').split('#issuecomment-')[1] : null; };
  const comments = () => [...document.querySelectorAll('.react-issue-comment')].filter(idOf);
  const find = (id) => comments().find(c => idOf(c) === id);
  const ready = async () => { for (let i = 0; i < 40 && !comments().length; i++) await nap(500); };
  // The boxes around and just inside a comment that a script might draw an outline on
  const boxes = (c) => { const out = [c, ...c.children, ...[...c.children].flatMap(x => [...x.children])]; for (let p = c.parentElement; p && p.tagName !== 'OL' && out.length < 60; p = p.parentElement) { out.push(p); if (p.tagName === 'LI') break; } return out; };
  const look = (e) => { const s = getComputedStyle(e); const o = s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 ? s.outlineStyle + s.outlineWidth + s.outlineColor : ''; return [o, s.boxShadow, s.borderTopWidth + s.borderTopStyle + s.borderTopColor, s.borderLeftWidth + s.borderLeftStyle + s.borderLeftColor].join('|'); };
  const sig = (c) => boxes(c).map(look).join('~');
`;
const REMEMBER = `(async () => { ${LIB} await ready(); await nap(1000); window.__uaSig = Object.fromEntries(comments().map(c => [idOf(c), sig(c)])); return comments().length; })()`;
const STATE = `(() => { ${LIB}
  const cs = comments(); const was = window.__uaSig || {};
  let on = cs.map((c, i) => [c, i]).filter(([c]) => was[idOf(c)] && sig(c) !== was[idOf(c)]).map(([, i]) => i);
  if (!on.length) { // a frame drawn over the comment
    const near = (a, b) => ['left', 'top', 'right', 'bottom'].every(k => Math.abs(a[k] - b[k]) < 16);
    const frames = [...document.querySelectorAll('html > :not(head), html > :not(head) *')].filter(e => !e.hasAttribute('data-ua-base') && /absolute|fixed/.test(getComputedStyle(e).position) && !e.closest('.react-issue-comment'));
    on = cs.map((c, i) => [c.getBoundingClientRect(), i]).filter(([r]) => frames.some(f => near(f.getBoundingClientRect(), r))).map(([, i]) => i);
  }
  const at = on.length === 1 ? on[0] : null; if (at === null) return { at, outlined: on.length, scrollY: Math.round(scrollY) };
  const r = cs[at].getBoundingClientRect(); const hit = document.elementFromPoint(r.left + 40, r.top + 14);
  const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 5;
  return { at, outlined: 1, top: Math.round(r.top), seen: r.top >= 0 && r.top < innerHeight * (atEnd ? 1 : 0.75) && !!hit && (cs[at].contains(hit) || !hit.hasAttribute('data-ua-base')), scrollY: Math.round(scrollY) };
})()`;
// Put the n-th comment's top 150 px down the window
const READ_AT = (n) => `(async () => { ${LIB} await ready(); const id = idOf(comments()[${n}]); let held = 0;
   for (let i = 0; i < 100 && held < 8; i++) { const d = find(id).getBoundingClientRect().top - 150; if (Math.abs(d) < 3) held++; else { held = 0; scrollBy({ top: Math.max(-900, Math.min(900, d)), behavior: 'instant' }); } await nap(Math.abs(d) < 3 ? 250 : 120); }
  return comments().findIndex(c => idOf(c) === id); })()`;
const LOAD_MORE = `(async () => { ${LIB} await ready(); const n = comments().length;
  const button = () => [...document.querySelectorAll('button')].find(x => /^\\s*(load more|load previous activity)\\s*$/i.test(x.textContent) && !x.disabled);
  for (let i = 0; i < 20 && !button(); i++) await nap(500);
  // GitHub sometimes drops the first click while the page is still starting up, so click again if nothing came
  for (let k = 0; k < 3 && comments().length <= n; k++) { const b = button(); if (!b) break; b.click(); for (let i = 0; i < 24 && comments().length <= n; i++) await nap(500); }
  await nap(2500); return comments().length - n; })()`;

// A page can reload itself while a check runs in it (GitHub and the forum both do now and then). That says nothing about the
// script, so wait for the new page, inject again and ask once more
const steady = (t) => ({ ...t, res: t.res, evaluate: async (expr) => { for (let i = 0; ; i++) { try { return await t.evaluate(expr); } catch (e) { if (i >= 2 || !/navigated or closed|context was destroyed|Cannot find context/i.test(e.message)) throw e; await t.sleep(4000); await t.ensure(); } } } });

export default async (page) => {
  const t = steady(page);
  const skip = (why) => ({ pass: null, invalid: why });
  const press = async (k) => { await t.key(k); await t.sleep(1300); return t.evaluate(STATE); };
  // keys: a string of j and k. first: which comments the first press may land on (-1: the opening post, so nothing outlined among the comments)
  const walk = async (keys, first) => {
    if (!(await t.evaluate(REMEMBER))) return skip('no comments');
    const steps = []; let at = null, ok = true;
    for (const k of keys) {
      const s = await press(k); const want = at === null ? first : [at + (k === 'j' ? 1 : -1)];
      // No comment outlined: the script is on the opening post, if that is where this press leads
      const here = s.at === null && s.outlined === 0 && want.includes(-1) ? -1 : s.at;
      const good = here !== null && want.includes(here) && (here === -1 || s.seen);
      steps.push({ key: k, want: want.join(' or '), ...s, ok: good }); ok = ok && good; if (!good) break; at = here;
    }
    return { pass: ok, steps };
  };

  await t.goto(ISSUE, 3500); t.res.after = await walk('jjjjkkj', [-1, 0]);
  await t.reload(3500); await t.evaluate("scrollTo({ top: 0, behavior: 'instant' })");
  // Start from the middle: the next comment is the next one from where I'm reading
  await t.evaluate(READ_AT(8)); t.res.scroll = await walk('jjk', [7, 8, 9]);
  // Typing the letter in GitHub's search must type it
  await t.reload(3500); await t.evaluate(REMEMBER); await t.evaluate("scrollTo({ top: 0, behavior: 'instant' })");
  const FIELD = `(() => { let a = document.activeElement; while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement; return a && a.matches('input, textarea') ? { value: a.value } : null; })()`;
  let f0 = null;
  await t.sleep(3000); // the button ignores clicks until the page has started up
  for (let i = 0; i < 3 && !f0; i++) { await t.clickReal('button[data-target="qbsearch-input.inputButton"], button[aria-label^="Search or jump"], button[data-target*="search"]', 500); for (let j = 0; j < 16 && !f0; j++) { await t.sleep(500); f0 = await t.evaluate(FIELD); } }
  const y0 = await t.evaluate('Math.round(scrollY)');
  await t.key('j'); await t.key('k'); await t.sleep(800);
  const f1 = await t.evaluate(FIELD); const s1 = await t.evaluate(STATE);
  t.res.typing = !f0 || !f1 ? skip('the search box did not open') : { pass: f1.value === f0.value + 'jk' && s1.outlined === 0 && Math.abs(s1.scrollY - y0) < 50, typed: f1.value, outlined: s1.outlined };
  // Comments that arrive with the hidden items
  await t.reload(3500); const more = await t.evaluate(LOAD_MORE);
  if (more > 0) { await t.evaluate(READ_AT(6)); t.res.loadMore = { ...(await walk('jjk', [5, 6, 7])), loaded: more }; } else t.res.loadMore = skip('nothing to load');
  // In-app: an issue from the list, a few presses, back, then another issue: it starts from its own top
  await t.goto(LIST, 3500);
  const c1 = await t.click('a[href$="/violentmonkey/violentmonkey/issues/1934"]', 4500); await t.ensure();
  await t.key('j'); await t.sleep(500); await t.key('j'); await t.sleep(500); await t.key('j'); await t.sleep(800);
  await t.back(); await t.sleep(1000);
  const c2 = await t.click(`a[href$="${new URL(OTHER).pathname}"]`, 4500); const same = await t.ensure(); await t.evaluate("scrollTo({ top: 0, behavior: 'instant' })"); await t.sleep(500);
  t.res.inAppNav = c1 && c2 ? { ...(await walk('jjk', [-1, 0])), sameDocument: same, injectedOnLanding: t.covers(LIST) } : skip('the issues did not open from the list');
  await t.goto(ISSUE2, 3500); t.res.unseen = await walk('jjjk', [-1, 0]);
};
