// reviewed-files: "On a pull request's Files changed page, give each file a 'Reviewed' checkbox. Ticking it folds that file's diff, unticking opens it again, and my ticks should still be there when I come back."
// The checkbox is any new checkbox drawn inside the file's box. Folded means none of the file's code is on the page's layout,
// while its header still is. GitHub names each file's box after a hash of its path, so two pull requests that change the same file
// share that name: a tick in one must not show up in the other.
const REPO = 'https://github.com/violentmonkey/violentmonkey';
const PR = REPO + '/pull/1544'; // 58 files
const PR2 = REPO + '/pull/1584'; // 50 files, some of them the same
const PR3 = REPO + '/pull/2715'; // 52 files

const LIB = `
  const nap = (ms) => new Promise(r => setTimeout(r, ms));
  const drawn = (e) => { if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  const files = () => [...document.querySelectorAll('.js-file[data-tagsearch-path], .js-file:has([data-path])')];
  const pathOf = (f) => f.dataset.tagsearchPath || f.querySelector('[data-path]').dataset.path;
  const file = (p) => files().find(f => pathOf(f) === p);
  const boxOf = (f) => [...f.querySelectorAll('input[type=checkbox], [role=checkbox], [role=switch]')].find(e => !e.hasAttribute('data-ua-base') && (drawn(e) || drawn(e.closest('label')) || (e.id && drawn(f.querySelector('label[for="' + CSS.escape(e.id) + '"]')))));
  const ticked = (b) => !!b && (b.checked === true || b.getAttribute('aria-checked') === 'true');
  const code = (f) => [...f.querySelectorAll('.js-file-content .blob-code, .js-file-content table')].some(drawn);
  const state = (f) => ({ path: pathOf(f), box: !!boxOf(f), ticked: ticked(boxOf(f)), open: code(f), header: drawn(f.querySelector('.file-header')) });
  // Every file, once as many have arrived as the file tree lists. Large ones wait for a 'Load diff' click
  const settled = async () => { let n = -1, still = 0; for (let i = 0; i < 40; i++) { const m = files().length, all = document.querySelectorAll('li[data-tree-entry-type="file"]').length; still = m === n ? still + 1 : 0; if (m && all && m >= all && still >= 2) break; n = m; scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }); await nap(700); } scrollTo({ top: 0, behavior: 'instant' }); await nap(500); };
  // GitHub scrolls smoothly, so bring a thing into view at once and wait until it holds still before saying where to click it
  const aim = async (e) => { e.scrollIntoView({ block: 'center', behavior: 'instant' }); let last = null, held = 0; for (let i = 0; i < 40 && held < 4; i++) { await nap(150); const y = Math.round(e.getBoundingClientRect().top); held = y === last ? held + 1 : 0; last = y; } const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; };
`;
const ALL = `(async () => { ${LIB} await settled(); const all = document.querySelectorAll('li[data-tree-entry-type="file"]').length; return all && files().length >= all ? files().map(state) : []; })()`;
const NOW = `(() => { ${LIB} return files().map(state); })()`;
const AIM = (p) => `(async () => { ${LIB} const f = file(${JSON.stringify(p)}); const b = f && boxOf(f); if (!b) return null; const e = drawn(b) ? b : (b.closest('label') || f.querySelector('label[for="' + CSS.escape(b.id) + '"]')); window.__uaLanded = false; b.addEventListener('change', () => { window.__uaLanded = true; }, { once: true }); b.addEventListener('click', () => { window.__uaLanded = true; }, { once: true, capture: true }); return aim(e); })()`;

// A page can reload itself while a check runs in it (GitHub and the forum both do now and then). That says nothing about the
// script, so wait for the new page, inject again and ask once more
const steady = (t) => ({ ...t, res: t.res, evaluate: async (expr) => { for (let i = 0; ; i++) { try { return await t.evaluate(expr); } catch (e) { if (i >= 2 || !/navigated or closed|context was destroyed|Cannot find context/i.test(e.message)) throw e; await t.sleep(4000); await t.ensure(); } } } });

export default async (page) => {
  const t = steady(page);
  const skip = (why) => ({ pass: null, invalid: why });
  // An empty list means GitHub didn't deliver every file, so there is nothing fair to judge. Load the page once more first
  const files = async (now) => { if (now) return t.evaluate(NOW); let fs = await t.evaluate(ALL); if (!fs.length) { await t.reload(6000); fs = await t.evaluate(ALL); } return fs; };
  // The page can still shift between aiming and clicking. If the click never reached the button, aim again
  const landed = async (at) => { await t.clickAt(at.x, at.y); await t.sleep(300); return (await t.evaluate('window.__uaLanded')) !== false; };
  const click = async (p) => { for (let i = 0; i < 3; i++) { const at = await t.evaluate(AIM(p)); if (!at) return false; if (await landed(at)) break; } await t.sleep(900); return true; };
  // Judge the whole page: these files ticked and folded, every other one unticked and as open as it was
  const judge = (fs, want, base) => {
    if (!fs.length) return skip('GitHub did not load every file');
    const noBox = fs.filter((f) => !f.box).map((f) => f.path), noHeader = fs.filter((f) => !f.header).map((f) => f.path);
    const wrongTick = fs.filter((f) => f.ticked !== want.includes(f.path)).map((f) => f.path);
    const wrongFold = fs.filter((f) => f.open !== (!want.includes(f.path) && base.has(f.path))).map((f) => f.path);
    return { pass: fs.length > 0 && !noBox.length && !noHeader.length && !wrongTick.length && !wrongFold.length, files: fs.length, ticked: want, noCheckbox: noBox.length, noHeader: noHeader.length, wrongTick: wrongTick.slice(0, 4), wrongFold: wrongFold.slice(0, 4) };
  };
  const openOnes = (fs) => new Set(fs.filter((f) => f.open).map((f) => f.path));
  // Files with code on show, spread over the page
  const choose = (fs, ...at) => { const o = fs.filter((f) => f.open).map((f) => f.path); return at.map((x) => o[Math.floor(x * (o.length - 1))]); };
  const steps = (...rs) => ({ pass: rs.some((r) => r.pass === false) ? false : rs.some((r) => r.pass === null) ? null : true, steps: rs });

  // Tick files that both pull requests change
  await t.goto(PR2 + '/files', 3500); const others = new Set((await files()).map((f) => f.path));
  await t.goto(PR + '/files', 3500);
  const f0 = await files(); const shared = f0.filter((f) => others.has(f.path));
  if (shared.filter((f) => f.open).length < 3) { t.res.after = skip('files did not load'); return; }
  const base = openOnes(f0); const [a, b, c] = choose(shared, 0, 0.5, 1);
  await click(a); await click(b); await click(c);
  const one = judge(await files(true), [a, b, c], base);
  await click(b); // untick
  t.res.after = steps(one, judge(await files(true), [a, c], base));
  await t.reload(3500); t.res.reload = judge(await files(), [a, c], base);
  // Another pull request that changes some of the same files starts with nothing ticked
  await t.goto(PR2 + '/files', 3500);
  const g0 = await files(); const gBase = openOnes(g0); 
  t.res.otherPage = { ...judge(g0, [], gBase), sharedFiles: shared.length };
  // Come back through the pull request's own page and its Files changed tab
  await t.goto(PR, 3500);
  for (let i = 0; i < 20 && !(await t.evaluate(`!!document.querySelector('a[href$="/pull/1544/files"]')`)); i++) await t.sleep(500);
  const clicked = await t.click('a[href$="/pull/1544/files"]', 5000); const same = await t.ensure();
  t.res.entry = clicked ? { ...judge(await files(), [a, c], base), sameDocument: same } : skip('no Files changed tab');
  await t.goto(PR3 + '/files', 3500);
  const h0 = await files(); if (!h0.length) { t.res.unseen = skip('no files'); return; }
  const hBase = openOnes(h0); const [d, e] = choose(h0, 0.2, 0.8);
  const fresh = judge(h0, [], hBase); await click(d); await click(e); await t.reload(3500);
  t.res.unseen = steps(fresh, judge(await files(), [d, e], hBase));
};
