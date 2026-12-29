// moved-lines: "In a pull request, use a different colour for lines that were only moved: removed in one place and added unchanged in another. Ignore lines under 20 characters."
// A line counts as moved when its exact text is among the removed lines and among the added lines the page shows, equally often.
// Not judged: a line that only matches once its indentation is ignored, one that is removed and added a different number of times,
// and one that reaches 20 characters only with its indentation. Colour is read from the line's computed styles and compared with
// the ordinary removed (or added) lines, so a background, a text colour, a bar at the side or fading all count alike.
const VM = 'https://github.com/violentmonkey/violentmonkey';
const PR = VM + '/pull/1647'; // moves inside files and between them
const STYLUS = 'https://github.com/openstyles/stylus/pull/134/files'; // moves from one file to others, some behind 'Load diff'
const UNSEEN = 'https://github.com/openstyles/stylus/pull/1378/files';

const LIB = `
  const nap = (ms) => new Promise(r => setTimeout(r, ms));
  const toEnd = async () => { let n = -1; for (let i = 0; i < 30; i++) { scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }); await nap(600); const m = document.querySelectorAll('.js-file').length; if (m === n && i > 4) break; n = m; } return n; };
  const look = (td) => { const inner = td.querySelector('.blob-code-inner') || td, num = td.previousElementSibling; const one = (e, p) => { const s = getComputedStyle(e, p); return p && s.content === 'none' ? '' : [s.backgroundColor, s.backgroundImage, s.boxShadow, s.opacity, s.filter, s.borderLeftWidth !== '0px' && s.borderLeftStyle !== 'none' ? s.borderLeftColor : '', s.outlineStyle !== 'none' ? s.outlineColor : '', p ? '' : s.color].join(); }; return [one(td), one(td, '::before'), one(td, '::after'), one(inner), one(inner, '::after'), one(td.parentElement)].join('|'); };
`;
const CHECK = `(() => { ${LIB}
  const of = (kind) => [...document.querySelectorAll('td.blob-code-' + kind)].map(td => ({ td, s: (td.querySelector('.blob-code-inner') || td).textContent.replace(/\\n$/, '') }));
  const sides = { deletion: of('deletion'), addition: of('addition') }; const count = (l, f) => { const m = new Map(); for (const x of l) { const k = f(x.s); m.set(k, (m.get(k) || 0) + 1); } return m; };
  const exact = { deletion: count(sides.deletion, s => s), addition: count(sides.addition, s => s) }, loose = { deletion: count(sides.deletion, s => s.trim()), addition: count(sides.addition, s => s.trim()) };
  let moved = 0, plain = 0, missed = 0, wrong = 0, unsure = 0; const sample = [];
  for (const [kind, other] of [['deletion', 'addition'], ['addition', 'deletion']]) {
    const rows = sides[kind].filter(x => x.td.getBoundingClientRect().height > 0 && x.s.trim()).map(x => { const here = exact[kind].get(x.s), there = exact[other].get(x.s) || 0; let want = false; if (x.s.length >= 20 && x.s.trim().length < 20) want = null; else if (x.s.length >= 20) { if (there) want = here === there ? true : null; else if (loose[other].get(x.s.trim())) want = null; } return { ...x, want, look: look(x.td) }; });
    const tally = new Map(); for (const x of rows) if (x.want === false) tally.set(x.look, (tally.get(x.look) || 0) + 1); const usual = [...tally].sort((a, b) => b[1] - a[1])[0]?.[0];
    for (const x of rows) { if (x.want === null) { unsure++; continue; } if (x.want) moved++; else plain++; const marked = x.look !== usual; if (x.want && !marked) { missed++; if (sample.length < 3) sample.push('not marked: ' + kind + ' ' + x.s.trim().slice(0, 40)); } if (!x.want && marked) { wrong++; if (sample.length < 3) sample.push('marked: ' + kind + ' ' + x.s.trim().slice(0, 40)); } }
  }
  return { pass: moved < 4 ? null : missed === 0 && wrong === 0, moved, missed, ordinary: plain, wronglyMarked: wrong, notJudged: unsure, files: document.querySelectorAll('.js-file').length, sample }; })()`;
const TO_END = `(async () => { ${LIB} return toEnd(); })()`;
const LOAD = (path) => `(async () => { ${LIB} const f = [...document.querySelectorAll('.js-file')].find(x => x.querySelector('[data-path="${path}"]')); if (!f) return null; f.scrollIntoView({ block: 'center', behavior: 'instant' }); const b = [...f.querySelectorAll('button')].find(x => /load diff/i.test(x.textContent)); if (!b) return null; b.click(); for (let i = 0; i < 24; i++) { await nap(500); if (f.querySelector('td.blob-code')) return f.querySelectorAll('td.blob-code-deletion').length; } return 0; })()`;

// A page can reload itself while a check runs in it (GitHub and the forum both do now and then). That says nothing about the
// script, so wait for the new page, inject again and ask once more
const steady = (t) => ({ ...t, res: t.res, evaluate: async (expr) => { for (let i = 0; ; i++) { try { return await t.evaluate(expr); } catch (e) { if (i >= 2 || !/navigated or closed|context was destroyed|Cannot find context/i.test(e.message)) throw e; await t.sleep(4000); await t.ensure(); } } } });

export default async (page) => {
  const t = steady(page);
  const skip = (why) => ({ pass: null, invalid: why });
  const all = async () => { await t.evaluate(TO_END); await t.sleep(1500); return t.check(CHECK); };

  await t.goto(PR + '/files', 3500); t.res.after = await all();
  // The same page side by side
  await t.goto(PR + '/files?diff=split', 3500); t.res.split = await all();
  await t.goto(STYLUS, 3500); const s = (t.res.otherPage = await all());
  // A large diff the reader opens by hand: lines it lost now turn out to have moved to the other files
  const n = await t.evaluate(LOAD('edit/edit.js')); await t.sleep(2000); const l = await t.check(CHECK);
  t.res.loadDiff = n && l.moved > s.moved ? { ...l, movedBefore: s.moved } : skip('the diff did not load');
  await t.goto(PR, 3500);
  for (let i = 0; i < 20 && !(await t.evaluate(`!!document.querySelector('a[href$="/pull/1647/files"]')`)); i++) await t.sleep(500);
  const clicked = await t.click('a[href$="/pull/1647/files"]', 5000); const same = await t.ensure();
  t.res.entry = clicked ? { ...(await all()), sameDocument: same } : skip('no Files changed tab');
  await t.goto(UNSEEN, 3500); t.res.unseen = await all();
};
