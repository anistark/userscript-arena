// filter-diffs: "On a pull request's Files changed page, the 'Filter changed files' box only filters the file tree. Make it hide the diffs of the other files below too."
// GitHub's box filters the file tree beside the diffs. What it leaves in the tree is the ground truth: the diffs on show must be
// the same files. Text is typed with real key presses and removed with Backspace.
const REPO = 'https://github.com/violentmonkey/violentmonkey';
const PR = REPO + '/pull/1544/files'; // 58 files
const PR3 = REPO + '/pull/2715/files'; // 52 files
const BIG = 'https://github.com/refined-github/refined-github/pull/2030/files'; // 102 files, the later ones arrive after the first

const LIB = `
  const nap = (ms) => new Promise(r => setTimeout(r, ms));
  const drawn = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  const tree = () => [...document.querySelectorAll('li[data-tree-entry-type="file"]')];
  const files = () => [...document.querySelectorAll('.js-file[id^="diff-"]')];
  const box = () => document.querySelector('#file-tree-filter-field');
`;
const FOCUS = `(async () => { ${LIB} for (let i = 0; i < 20 && !(box() && tree().length); i++) await nap(400); const b = box(); if (!b || !drawn(b)) return false; b.scrollIntoView({ block: 'nearest' }); b.focus(); return document.activeElement === b; })()`;
const STATE = `(() => { ${LIB}
  // A folder the reader has closed hides its files too, so read the tree's own hidden flags as well as what is drawn
  const want = new Set(tree().filter(drawn).map(e => e.id.replace('file-tree-item-', ''))); const all = files(); const shown = all.filter(drawn).map(f => f.id);
  const extra = shown.filter(id => !want.has(id)).length, missing = all.filter(f => want.has(f.id) && !drawn(f)).length;
  return { pass: shown.length > 0 && extra === 0 && missing === 0, typed: box().value, inTree: want.size, diffsLoaded: all.length, diffsShown: shown.length, shouldBeHidden: extra, missing };
})()`;
const TO_END = `(async () => { ${LIB} let n = -1; for (let i = 0; i < 25; i++) { scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }); await nap(700); const m = files().length; if (m === n && i > 4) break; n = m; } return files().length; })()`;

// A page can reload itself while a check runs in it (GitHub and the forum both do now and then). That says nothing about the
// script, so wait for the new page, inject again and ask once more
const steady = (t) => ({ ...t, res: t.res, evaluate: async (expr) => { for (let i = 0; ; i++) { try { return await t.evaluate(expr); } catch (e) { if (i >= 2 || !/navigated or closed|context was destroyed|Cannot find context/i.test(e.message)) throw e; await t.sleep(4000); await t.ensure(); } } } });

export default async (page) => {
  const t = steady(page);
  const skip = (why) => ({ pass: null, invalid: why });
  const type = async (text) => { for (const c of text) await t.key(c); await t.sleep(1200); };
  const erase = async (n) => { for (let i = 0; i < n; i++) for (const type of ['keyDown', 'keyUp']) await t.send('Input.dispatchKeyEvent', { type, key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 }); await t.sleep(1200); };
  // A filter that hides nothing would pass by doing nothing, so the text must leave some files out and some in
  const filter = async (text) => { // GitHub sometimes sends the page without its file tree: load it once more before giving up
    if (!(await t.evaluate(FOCUS))) { await t.reload(6000); if (!(await t.evaluate(FOCUS))) return skip('no filter box'); } await type(text); const s = await t.check(STATE); return s.inTree > 0 && s.typed === text ? s : { ...s, pass: null, invalid: 'the box did not filter' }; };
  const steps = (...rs) => ({ pass: rs.some((r) => r.pass === false) ? false : rs.some((r) => r.pass === null) ? null : true, steps: rs });

  await t.goto(PR, 3500); t.res.after = await filter('popup');
  // Take the text away again: every diff is back. Then a different one, in capitals
  if (t.res.after.pass) { await erase(5); const cleared = await t.check(STATE); t.res.again = steps(cleared, await filter('TEST')); }
  else t.res.again = t.res.after.pass === null ? t.res.after : { pass: false, why: 'not filtered' };
  await t.reload(3500); t.res.reload = steps(await filter('style'));
  // Diffs that arrive after the text was typed
  await t.goto(BIG, 0); const f = await filter('linkify'); const n0 = f.diffsLoaded; const n = await t.evaluate(TO_END);
  t.res.scroll = f.pass === null ? f : { ...(await t.check(STATE)), loadedWhenTyped: n0, loaded: n };
  await t.goto(REPO + '/pull/1544', 3500);
  for (let i = 0; i < 20 && !(await t.evaluate(`!!document.querySelector('a[href$="/pull/1544/files"]')`)); i++) await t.sleep(500);
  const clicked = await t.click('a[href$="/pull/1544/files"]', 5000); const same = await t.ensure();
  t.res.entry = clicked ? { ...(await filter('views')), sameDocument: same } : skip('no Files changed tab');
  await t.goto(PR3, 3500); if ((await t.evaluate(TO_END)) < 20) { await t.reload(6000); await t.evaluate(TO_END); } const u = await filter('background'); t.res.unseen = u.pass === null ? u : steps(u, await erase(10).then(() => t.check(STATE)));
};
