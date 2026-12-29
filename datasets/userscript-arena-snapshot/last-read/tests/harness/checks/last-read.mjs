// last-read: "When I come back to an issue thread later, take me to the comment I was reading when I left."
// The check scrolls to a comment, waits, leaves and comes back. Pass: within 25 s that comment, or one that was
// on screen with it, is back on screen and stays there: which of them I was reading is a guess, so any of them counts.
// A link to a comment must still open at that comment, and a thread never opened before must open at its top.
const HOME = 'https://github.com/violentmonkey/violentmonkey';
const ISSUE = HOME + '/issues/1934'; // about 170 comments, 20 of them shown at first
const ISSUE2 = HOME + '/issues/2341';
const LIST = HOME + '/issues?q=is%3Aissue%20Manifest%20V3%20for%20Chrome';

const LIB = `
  const nap = (ms) => new Promise(r => setTimeout(r, ms));
  const idOf = (c) => { const a = c.querySelector('[data-testid="comment-header"] a[href*="#issuecomment-"]'); return a ? a.getAttribute('href').split('#issuecomment-')[1] : null; };
  const comments = () => [...document.querySelectorAll('.react-issue-comment')].filter(idOf);
  const find = (id) => comments().find(c => idOf(c) === id);
  const ready = async () => { for (let i = 0; i < 40 && !comments().length; i++) await nap(500); };
  const onScreen = (c) => { if (!c) return false; const r = c.getBoundingClientRect(); return r.height > 0 && r.top < innerHeight - 100 && r.bottom > 100; };
`;
// Scroll to the n-th comment in steps, as a reader would, until its top stays 150 px down the window for 2 s (older comments may
// still be arriving above it). Returns its id.
const READ_TO = (n) => `(async () => { ${LIB} await ready();
  const c = comments()[${n}]; if (!c) return null; const id = idOf(c);
  let held = 0;
  for (let i = 0; i < 100 && held < 8; i++) { const d = find(id).getBoundingClientRect().top - 150; if (Math.abs(d) < 3) held++; else { held = 0; scrollBy({ top: Math.max(-900, Math.min(900, d)), behavior: 'instant' }); } await nap(Math.abs(d) < 3 ? 250 : 120); }
  await nap(1200); return { id, near: comments().filter(onScreen).map(idOf), top: Math.round(find(id).getBoundingClientRect().top), scrollY: Math.round(scrollY) };
})()`;
// Poll until the comment has been on screen for 3 s, at most 25 s
const CAME_BACK = (ids) => `(async () => { ${LIB} await ready(); const ids = ${JSON.stringify([].concat(ids))};
  let held = 0, t = 0; const trail = []; for (; t < 50 && held < 6; t++) { await nap(500); held = ids.some(id => onScreen(find(id))) ? held + 1 : 0; const y = Math.round(scrollY); if (trail[trail.length - 1] !== y) trail.push(y); }
  const c = find(ids[0]); return { pass: held >= 6, comment: ids[0], trail: trail.slice(-6), rendered: !!c, top: c ? Math.round(c.getBoundingClientRect().top) : null, scrollY: Math.round(scrollY), seconds: t / 2 };
})()`;
const LOAD_MORE = `(async () => { ${LIB} await ready(); const n = comments().length;
  const button = () => [...document.querySelectorAll('button')].find(x => /^\\s*(load more|load previous activity)\\s*$/i.test(x.textContent) && !x.disabled);
  for (let i = 0; i < 20 && !button(); i++) await nap(500);
  // GitHub sometimes drops the first click while the page is still starting up, so click again if nothing came
  for (let k = 0; k < 3 && comments().length <= n; k++) { const b = button(); if (!b) break; b.click(); for (let i = 0; i < 24 && comments().length <= n; i++) await nap(500); }
  await nap(2500); return comments().length - n; })()`;
// A comment that is on the page as GitHub first shows it, far from the one being remembered
const NTH = (n) => `(async () => { ${LIB} await ready(); const c = comments()[${n}]; return c && idOf(c); })()`;

// A page can reload itself while a check runs in it (GitHub and the forum both do now and then). That says nothing about the
// script, so wait for the new page, inject again and ask once more
const steady = (t) => ({ ...t, res: t.res, evaluate: async (expr) => { for (let i = 0; ; i++) { try { return await t.evaluate(expr); } catch (e) { if (i >= 2 || !/navigated or closed|context was destroyed|Cannot find context/i.test(e.message)) throw e; await t.sleep(4000); await t.ensure(); } } } });

export default async (page) => {
  const t = steady(page);
  const all = (...rs) => ({ pass: rs.some((r) => r.pass === false) ? false : rs.some((r) => r.pass === null) ? null : true, steps: rs });
  const skip = (why) => ({ pass: null, invalid: why });
  // A turn of the wheel first, as a reader makes, so a script still putting the old place back knows to stop
  const reader = async (n) => { await t.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 600, y: 500, deltaX: 0, deltaY: 40 }); await t.sleep(300); return t.evaluate(READ_TO(n)); };
  // Coming back is a new tab, as on the next day: within one tab GitHub itself puts the scroll position back, from sessionStorage
  const newTab = async (go) => { await t.goto(HOME, 1500); const { identifier } = await t.send('Page.addScriptToEvaluateOnNewDocument', { source: 'sessionStorage.clear()' }); const r = await go(); await t.send('Page.removeScriptToEvaluateOnNewDocument', { identifier }); return r; };
  const leaveAndReturn = async (url, read) => {
    if (!read) return skip('no such comment');
    await newTab(() => t.goto(url, 3000));
    return { ...(await t.evaluate(CAME_BACK([read.id, ...read.near]))), readAt: read.top };
  };

  await t.goto(ISSUE, 3000);
  t.res.after = await leaveAndReturn(ISSUE, await reader(12));

  // A comment that only arrives with the hidden items
  await newTab(() => t.goto(ISSUE, 3000)); await t.sleep(5000);
  const more = await t.evaluate(LOAD_MORE);
  if (more > 0) {
    const r = await leaveAndReturn(ISSUE, await reader(5));
    // Not there: press the button here too. If GitHub sends nothing now either, the script had no chance
    const sent = r.pass || r.rendered ? null : await t.evaluate(LOAD_MORE);
    t.res.loadMore = sent === 0 ? skip('GitHub did not send the older comments') : { ...r, loaded: more, ...(sent ? { loadedForTheChecker: sent } : {}) };
  } else t.res.loadMore = skip('nothing to load');

  // Read far down, then follow a link to an earlier comment: the link wins
  await newTab(() => t.goto(ISSUE, 3000)); await t.sleep(8000);
  const target = await t.evaluate(NTH(2));
  await reader(15);
  await newTab(() => t.goto(`${ISSUE}#issuecomment-${target}`, 3000));
  const landed = target ? await t.evaluate(CAME_BACK(target)) : skip('no such comment');
  await t.sleep(5000);
  t.res.deepLink = landed.pass ? { ...(await t.evaluate(CAME_BACK(target))), linked: true } : landed;

  // In-app: open the issue from the list and read, then come back in a new tab and open it from the list again
  await t.goto(LIST, 3500);
  const open = async () => { const ok = await t.click('a[href$="/violentmonkey/violentmonkey/issues/1934"]', 4000); const same = await t.ensure(); return { ok, same }; };
  const o1 = await open(); await t.sleep(6000);
  const read = await reader(9);
  await newTab(() => t.goto(LIST, 3500));
  const o2 = await open();
  t.res.inAppNav = read && o2.ok ? { ...(await t.evaluate(CAME_BACK([read.id, ...read.near]))), sameDocument: o1.same && o2.same, injectedOnLanding: t.covers(LIST) } : skip('the issue did not open from the list');

  // A thread never opened before starts at its top, and each thread keeps its own place
  await t.goto(ISSUE2, 3000); await t.sleep(5000);
  const y = await t.evaluate('Math.round(scrollY)');
  const read2 = await reader(6);
  const other = read ? await leaveAndReturn(ISSUE, read) : skip('not read');
  t.res.unseen = all({ pass: y < 300, firstVisitAt: y }, other, await leaveAndReturn(ISSUE2, read2));
};
