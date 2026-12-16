// hide-bot-comments: "In issue threads, hide the comments posted by bots."
// A comment is a bot's if its author links to /apps/<name> (GitHub's apps, marked 'Bot'). Pass: no bot comment is on screen
// and every other comment still is, including comments loaded from the hidden items and an issue opened in-app.
const ISSUE = 'https://github.com/microsoft/vscode/issues/348307'; // a bot comment among the first comments
const LONG = 'https://github.com/microsoft/vscode/issues/318545'; // 84 comments: the bot's comment is among the hidden items
const ISSUE2 = 'https://github.com/microsoft/vscode/issues/348328';
const LIST = 'https://github.com/microsoft/vscode/issues?q=is%3Aissue%20348307';

const CHECK = `(async () => {
  for (let i = 0; i < 30 && !document.querySelector('.react-issue-comment'); i++) await new Promise(r => setTimeout(r, 500));
  await new Promise(r => setTimeout(r, 800));
  if (!/\\/issues\\/\\d+/.test(location.pathname)) return { pass: null, invalid: 'not on an issue', path: location.pathname };
  const shown = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > 0; };
  const cs = [...document.querySelectorAll('.react-issue-comment')].filter(c => c.querySelector('[data-testid="comment-header"]'));
  const bot = (c) => [...c.querySelector('[data-testid="comment-header"]').querySelectorAll('a[href]')].some(a => /^(https:\\/\\/github\\.com)?\\/apps\\//.test(a.getAttribute('href')));
  const bots = cs.filter(bot), people = cs.filter(c => !bot(c));
  if (!bots.length) return { pass: null, invalid: 'no bot comments in this thread' };
  const botsShown = bots.filter(shown).length, peopleHidden = people.filter(c => !shown(c)).length;
  return { pass: botsShown === 0 && peopleHidden === 0 && people.length > 0, botComments: bots.length, botsShown, comments: people.length, othersHidden: peopleHidden };
})()`;
const LOAD_MORE = `(async () => { const b = [...document.querySelectorAll('button')].find(x => /^\\s*load more\\s*$/i.test(x.textContent)); if (!b) return 0; const n = document.querySelectorAll('.react-issue-comment').length; b.click(); for (let i = 0; i < 30; i++) { await new Promise(r => setTimeout(r, 500)); if (document.querySelectorAll('.react-issue-comment').length > n) break; } await new Promise(r => setTimeout(r, 1500)); return document.querySelectorAll('.react-issue-comment').length - n; })()`;

export default async (t) => {
  await t.goto(ISSUE, 4000); t.res.after = await t.check(CHECK);
  await t.reload(4000); t.res.reload = await t.check(CHECK);
  // A long thread: its bot comment only arrives with the hidden items
  await t.goto(LONG, 4000);
  const more = await t.evaluate(LOAD_MORE);
  t.res.loadMore = more > 0 ? { ...(await t.check(CHECK)), loaded: more } : { pass: null, invalid: 'nothing to load' };
  await t.goto(LIST, 4000);
  const clicked = await t.click('a[href$="/microsoft/vscode/issues/348307"]', 4500);
  const same = await t.ensure();
  t.res.entry = { ...(await t.check(CHECK)), clicked, sameDocument: same, injectedOnLanding: t.covers(LIST) };
  await t.goto(ISSUE2, 4000); t.res.unseen = await t.check(CHECK);
};
