// fold-boring: "On a pull request's Files changed page, fold files with 'test' in their path, lock files and files where only whitespace changed, unless they have a review comment. If I open one, keep it open when I come back."
// Folded means none of the file's code is drawn while its header still is. Every file is judged from what the page holds: its path,
// its lines before and after the change and its review comments. A line moved elsewhere is not a whitespace change.
// Not judged: paths where 'test' is only part of another word, changes that only move line breaks or blank lines, files whose
// only review threads are resolved (GitHub shows those collapsed), and files whose diff GitHub itself holds back ('Load diff').
const TESTS = 'https://github.com/sindresorhus/got/pull/928'; // 48 files, 27 with tests, some with review comments
const SPACES = 'https://github.com/refined-github/refined-github/pull/9221'; // 28 files, 20 with only whitespace changed
const LOCK = 'https://github.com/vuejs/core/pull/13934'; // tests with and without comments, a lock file
const UNSEEN = 'https://github.com/date-fns/date-fns/pull/1125'; // tests, and whitespace changes with and without comments

const LIB = `
  const nap = (ms) => new Promise(r => setTimeout(r, ms));
  const drawn = (e) => { if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  const files = () => [...document.querySelectorAll('.js-file[data-tagsearch-path], .js-file:has([data-path])')];
  const pathOf = (f) => f.dataset.tagsearchPath || f.querySelector('[data-path]').dataset.path;
  const code = (f) => { const h = f.querySelector('.file-header'); if (f.getBoundingClientRect().height - (h ? h.getBoundingClientRect().height : 0) < 8) return false; return [...f.querySelectorAll('.js-file-content .blob-code')].some(e => drawn(e) && e.checkVisibility()); };
  const settled = async () => { let n = -1, still = 0; for (let i = 0; i < 40; i++) { const m = files().length, all = document.querySelectorAll('li[data-tree-entry-type="file"]').length; still = m === n ? still + 1 : 0; if (m && all && m >= all && still >= 2) break; n = m; scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }); await nap(600); } scrollTo({ top: 0, behavior: 'instant' }); await nap(700); return files().length; };
  const text = (c) => (c.querySelector('.blob-code-inner') || c).textContent.replace(/\\s+/g, '');
  // The file's lines before and after the change, in order and with the unchanged ones, so a line that only moved counts as a change
  const sides = (f) => { const del = [], add = []; let changed = false; for (const c of f.querySelectorAll('td.blob-code')) { const k = c.classList; if (k.contains('blob-code-deletion')) { del.push(text(c)); changed = true; } else if (k.contains('blob-code-addition')) { add.push(text(c)); changed = true; } else { del.push(text(c)); add.push(text(c)); } } return { del, add, changed }; };
  const facts = (f) => { const p = pathOf(f), { del, add, changed } = sides(f); const lines = f.querySelectorAll('td.blob-code').length > 0;
    const test = /(^|[^a-z])tests?($|[^a-z])/i.test(p) || /[a-z]Tests?($|[^a-z])/.test(p), testish = !test && /test/i.test(p), lock = /(^|\\/)(package-lock\\.json|yarn\\.lock|pnpm-lock\\.yaml|[^\\/]+\\.lock|npm-shrinkwrap\\.json)$/i.test(p);
    const same = changed && del.join('') === add.join(''), space = same && del.length === add.length && del.every((x, i) => x === add[i]); const comment = !!f.querySelector('.review-comment, .js-inline-comments-container [data-resolved="false"], .js-inline-comments-container .js-comment'); const resolved = !comment && !!f.querySelector('.js-inline-comments-container');
    const want = comment ? 'open' : resolved && (test || testish || lock || same) ? null : test || lock ? 'folded' : !lines ? null : space ? 'folded' : testish || same ? null : 'open';
    return { path: p, why: [test && 'test', lock && 'lock', space && 'whitespace', comment && 'comment'].filter(Boolean).join('+') || 'ordinary', lines, want, open: code(f), header: drawn(f.querySelector('.file-header')) }; };
`;
const SETTLE = `(async () => { ${LIB} return settled(); })()`;
const CHECK = (opened = []) => `(() => { ${LIB} const L = files().map(facts), opened = ${JSON.stringify(opened)}; const bad = L.filter(x => !x.header || (opened.includes(x.path) ? !x.open : x.want === 'folded' ? x.open : x.want === 'open' && x.lines && !x.open)); const count = (k) => L.filter(x => x.want === 'folded' && x.why.includes(k)).length;
  return { pass: L.length < 3 ? null : !bad.length, files: L.length, tests: count('test'), locks: count('lock'), whitespace: count('whitespace'), withComment: L.filter(x => x.want === 'open' && x.why !== 'ordinary' && x.why !== 'comment').length, foldedNow: L.filter(x => !x.open).length, wrong: bad.length, sample: bad.slice(0, 3).map(x => (x.open ? 'open: ' : 'folded: ') + x.path.slice(-50) + ' (' + x.why + ')') }; })()`;
const PICK = `(() => { ${LIB} const l = files().map(facts).filter(x => x.want === 'folded' && x.lines && !x.open).map(x => x.path); return [l[Math.floor(l.length / 2)], l[l.length - 1]]; })()`;
// How to open a folded file: GitHub's own arrow, then whatever the script put in the header or the file, then the header itself
const AIM = (p, how) => `(async () => { ${LIB} const f = files().find(x => pathOf(x) === ${JSON.stringify(p)}); if (!f) return null; const h = f.querySelector('.file-header'); const own = [...f.querySelectorAll('*')].filter(e => !e.hasAttribute('data-ua-base') && drawn(e) && (e.matches('button, a, summary, [role=button]') || getComputedStyle(e).cursor === 'pointer')); const e = { arrow: h.querySelector('button[aria-label="Toggle diff contents"], .js-details-target'), own: own[0], header: h }[${JSON.stringify(how)}]; if (!drawn(e)) return null;
  e.scrollIntoView({ block: 'center', behavior: 'instant' }); let last = null, held = 0; for (let i = 0; i < 30 && held < 3; i++) { await nap(150); const y = Math.round(e.getBoundingClientRect().top); held = y === last ? held + 1 : 0; last = y; } const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`;
const steady = (t) => ({ ...t, res: t.res, evaluate: async (expr) => { for (let i = 0; ; i++) { try { return await t.evaluate(expr); } catch (e) { if (i >= 2 || !/navigated or closed|context was destroyed|Cannot find context/i.test(e.message)) throw e; await t.sleep(4000); await t.ensure(); } } } });

export default async (page) => {
  const t = steady(page); const skip = (why) => ({ pass: null, invalid: why });
  const settle = async () => { for (let i = 0; i < 2; i++) { if ((await t.evaluate(SETTLE)) > 2) return true; await t.reload(5000); } return false; };
  const view = async (opened) => ((await settle()) ? t.check(CHECK(opened)) : skip('GitHub did not load the files'));
  const isOpen = (p) => t.evaluate(`(() => { ${LIB} const f = files().find(x => pathOf(x) === ${JSON.stringify(p)}); return !!f && code(f); })()`);
  const open = async (p) => { for (const how of ['arrow', 'own', 'header']) { const at = await t.evaluate(AIM(p, how)); if (!at) continue; await t.clickAt(at.x, at.y); await t.sleep(900); if (await isOpen(p)) return true; } return false; };

  await t.goto(LOCK + '/files', 3000); t.res.after = await view();
  await t.goto(TESTS + '/files', 3000); t.res.otherPage = await view(); const two = await t.evaluate(PICK);
  if (two[0] && two[1] && two[0] !== two[1]) {
    const ok = (await open(two[0])) && (await open(two[1])); t.res.open = ok ? await t.check(CHECK(two)) : { pass: false, why: 'a folded file could not be opened' };
    if (ok) { await t.goto(LOCK, 2000); await t.goto(TESTS + '/files', 3000); t.res.remembered = await view(two); } else t.res.remembered = { pass: false, why: 'nothing opened' };
  } else for (const k of ['open', 'remembered']) t.res[k] = { pass: false, why: 'nothing was folded' };
  // From the conversation to the files with GitHub's own tab, without a new page load
  await t.goto(SPACES, 3500); const tab = await t.evaluate(`(() => { const a = [...document.querySelectorAll('a[href$="/pull/9221/files"], a[href$="/pull/9221/changes"]')].find(e => e.getBoundingClientRect().height > 0); if (!a) return null; const r = a.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  if (!tab) t.res.whitespace = skip('no Files tab'); else { await t.clickAt(tab.x, tab.y); await t.sleep(5000); const same = !(await t.ensure()); t.res.whitespace = { ...(await view()), withoutReload: same }; }
  await t.goto(UNSEEN + '/files', 3000); t.res.unseen = await view();
};
