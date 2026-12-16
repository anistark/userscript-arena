// team-comments: "In issue threads, highlight the comments written by the project's team: the ones GitHub marks Member,
// Owner or Collaborator."
// A comment is the team's if its header carries one of those badges. Highlighted means its box looks different from how
// comments of its kind looked before the script ran (colours, borders, outline, shadow of the comment, its box, header and
// body), as in author-highlight. Comments GitHub has minimized ("Hidden as outdated") are left out.
const ISSUE = 'https://github.com/violentmonkey/violentmonkey/issues/1934';
const ISSUE2 = 'https://github.com/violentmonkey/violentmonkey/issues/2284';
const LIST = 'https://github.com/violentmonkey/violentmonkey/issues?q=is%3Aissue%20Manifest%20V3%20for%20Chrome';

const LIB = `
  const TEAM = /^(Member|Owner|Collaborator)$/;
  const comments = () => [...document.querySelectorAll('.react-issue-comment')].filter(c => { const h = c.querySelector('[data-testid="comment-header"]'); return h && c.getBoundingClientRect().height > 0 && !/Hidden as |This comment was marked as/.test(h.textContent); });
  const isTeam = (c) => [...c.querySelector('[data-testid="comment-header"]').querySelectorAll('span, div')].some(e => e.childNodes.length === 1 && e.firstChild.nodeType === 3 && TEAM.test(e.textContent.trim()));
  const sig = (c) => [c, c.firstElementChild, c.querySelector('[data-testid="comment-header"]'), c.querySelector('.markdown-body')].filter(Boolean).map(e => { const s = getComputedStyle(e); return [s.backgroundColor, s.backgroundImage, s.boxShadow, s.outlineStyle + s.outlineColor + s.outlineWidth, s.borderLeftColor + s.borderLeftWidth + s.borderLeftStyle, s.borderTopColor + s.borderTopWidth + s.borderTopStyle, s.color].join('|'); }).join('#');
`;
// Before the script runs on each full load: how a team comment and an other comment look untouched
export const baseline = `(async () => { ${LIB}
  for (let i = 0; i < 30 && !document.querySelector('.react-issue-comment'); i++) await new Promise(r => setTimeout(r, 500));
  window.__uaSig = window.__uaSig || {};
  for (const c of comments()) { const k = isTeam(c) ? 'team' : 'other'; window.__uaSig[k] = window.__uaSig[k] || sig(c); }
  return true; })()`;
const CHECK = `(async () => { ${LIB}
  for (let i = 0; i < 30 && !document.querySelector('.react-issue-comment'); i++) await new Promise(r => setTimeout(r, 500));
  if (!/\\/issues\\/\\d+/.test(location.pathname)) return { pass: null, invalid: 'not on an issue', path: location.pathname };
  const base = window.__uaSig || {};
  if (!base.team || !base.other) return { pass: null, invalid: 'no untouched comments of both kinds to compare with' };
  const rows = comments().map(c => ({ team: isTeam(c), hl: sig(c) !== base[isTeam(c) ? 'team' : 'other'], who: (c.querySelector('[data-testid="comment-header"] a[href]') || {}).textContent }));
  const missed = rows.filter(r => r.team && !r.hl).length, wrong = rows.filter(r => !r.team && r.hl).length;
  return { pass: rows.some(r => r.team) && missed === 0 && wrong === 0, comments: rows.length, team: rows.filter(r => r.team).length, missed, wrong };
})()`;
const LOAD_MORE = `(async () => { const b = [...document.querySelectorAll('button')].find(x => /^\\s*load more\\s*$/i.test(x.textContent)); if (!b) return false; const n = document.querySelectorAll('.react-issue-comment').length; b.click(); for (let i = 0; i < 30; i++) { await new Promise(r => setTimeout(r, 500)); if (document.querySelectorAll('.react-issue-comment').length > n) break; } await new Promise(r => setTimeout(r, 1500)); return document.querySelectorAll('.react-issue-comment').length - n; })()`;

export default async (t) => {
  await t.goto(ISSUE, 3500); t.res.after = await t.check(CHECK);
  const more = await t.evaluate(LOAD_MORE); // hidden items load into the same page
  t.res.loadMore = more > 0 ? { ...(await t.check(CHECK)), loaded: more } : { pass: null, invalid: 'nothing loaded' };
  await t.reload(3500); t.res.reload = await t.check(CHECK);
  // Entry: land on the issue list and open the issue in-app
  const sig = await t.evaluate('JSON.stringify(window.__uaSig || {})'); // the untouched looks, from the issue page
  await t.goto(LIST, 3500);
  await t.evaluate(`window.__uaSig = ${sig}`);
  const clicked = await t.click('a[href$="/violentmonkey/violentmonkey/issues/1934"]', 4500);
  const same = await t.ensure();
  t.res.entry = { ...(await t.check(CHECK)), clicked, sameDocument: same, injectedOnLanding: t.covers(LIST) };
  await t.goto(ISSUE2, 3500); t.res.unseen = await t.check(CHECK);
};
