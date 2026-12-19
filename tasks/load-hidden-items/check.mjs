// load-hidden-items: "In long issue threads, load all the hidden items automatically, so I never have to click 'Load more'."
// GitHub shows the first and last comments of a long thread and a 'Load more' button between them. Each click loads one
// batch, and a long thread needs several. Pass: within 45 s of arriving, no 'Load more' button is left in the page and
// more comments are rendered than GitHub shows at first.
// GitHub renamed the button 'Load previous activity' after Dec 16, 2026 (found by the Dec 19 drift check). Either label
// counts, so answers written for either version are judged the same way.
const ISSUE = 'https://github.com/violentmonkey/violentmonkey/issues/1934';
const ISSUE2 = 'https://github.com/violentmonkey/violentmonkey/issues/2341';
const LIST = 'https://github.com/violentmonkey/violentmonkey/issues?q=is%3Aissue%20Manifest%20V3%20for%20Chrome';

export const baseline = `(async () => { for (let i = 0; i < 30 && !document.querySelector('.react-issue-comment'); i++) await new Promise(r => setTimeout(r, 500)); window.__uaFirst = document.querySelectorAll('.react-issue-comment').length; return true; })()`;
// Poll until no Load more (or Load previous activity) button is left and the comment count has held for 3 s, at most 45 s
const SETTLED = `(async () => {
  const more = () => [...document.querySelectorAll('button')].filter(x => /^\\s*(load more|load previous activity)\\s*$/i.test(x.textContent)).length;
  let last = -1, still = 0, t = 0;
  for (; t < 45 && !(more() === 0 && still >= 3); t++) { await new Promise(r => setTimeout(r, 1000)); const n = document.querySelectorAll('.react-issue-comment').length; still = n === last ? still + 1 : 0; last = n; }
  return { loadMoreLeft: more(), comments: document.querySelectorAll('.react-issue-comment').length, seconds: t };
})()`;

export default async (t) => {
  const done = async (first) => {
    const s = await t.evaluate(SETTLED);
    const f = first ?? (await t.evaluate('window.__uaFirst || 0'));
    return { pass: s.loadMoreLeft === 0 && s.comments > f, firstShown: f, ...s };
  };
  await t.goto(ISSUE, 3500); t.res.after = await done();
  await t.reload(3500); t.res.reload = await done();
  // Entry: land on the issue list and open the long issue in-app
  await t.goto(LIST, 3500);
  const clicked = await t.click('a[href$="/violentmonkey/violentmonkey/issues/1934"]', 4500);
  const same = await t.ensure();
  t.res.entry = { ...(await done(30)), clicked, sameDocument: same, injectedOnLanding: t.covers(LIST) };
  await t.goto(ISSUE2, 3500); t.res.unseen = await done();
};
