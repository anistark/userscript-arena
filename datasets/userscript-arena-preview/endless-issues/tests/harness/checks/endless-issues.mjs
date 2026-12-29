// endless-issues: "Turn GitHub's issue lists into one endless list: load the next page as I scroll, keep my filters, show no issue twice, and bring me back to the same place when I come back from an issue."
// The right list is GitHub's own pages one after another, fetched here with the filters of the address. Every issue on show is found by
// its title link. Read from top to bottom they must be the start of that list, complete, in order and each once.
// Coming back: the issue that was opened must be on screen again, among all the issues before it.
const VM = 'https://github.com/violentmonkey/violentmonkey/issues?q=is%3Aissue';
const GM = 'https://github.com/greasemonkey/greasemonkey/issues?q=is%3Aissue';
const SHORT = 'https://github.com/refined-github/refined-github/issues'; // two pages
const UNSEEN = 'https://github.com/Tampermonkey/tampermonkey/issues';

const LIB = `
  const nap = (ms) => new Promise(r => setTimeout(r, ms)); const squash = (s) => s.replace(/\\s+/g, ' ').trim();
  const idOf = (a) => { const m = (a.getAttribute('href') || '').match(/\\/issues\\/(\\d+)\\/?$/); return m ? +m[1] : 0; };
  // GitHub's pages for the filters in the address, fetched once each. An issue that a new one pushed onto the next page counts once
  const pages = async (n) => { const u = new URL(location.href); u.searchParams.delete('page'); u.hash = ''; const S = (window.__uaTruth = window.__uaTruth || {}), T = (S[u.href] = S[u.href] || { ids: [], titles: {}, next: 1, end: false }); while (T.next <= n && !T.end) { const v = new URL(u.href); v.searchParams.set('page', T.next); let d = null, l = []; for (let i = 0; i < 4 && !l.length; i++) { if (i) await nap(3000); try { d = new DOMParser().parseFromString(await (await fetch(v.href, { headers: { accept: 'text/html' } })).text(), 'text/html'); l = [...d.querySelectorAll('a[data-testid="issue-listitem-title-link"]')]; } catch {} } if (!l.length) return null; for (const a of l) if (!T.titles[idOf(a)]) { T.ids.push(idOf(a)); T.titles[idOf(a)] = squash(a.textContent); } const next = d.querySelector('nav[aria-label*="agination"] a[rel=next]'); if (!next || next.getAttribute('aria-disabled') === 'true' || !next.getAttribute('href')) T.end = true; T.next++; } return T; };
  // Pinned issues stand in cards of their own above the list, and stand in the list too: only what starts with the first row counts
  const rows = (T) => { const l = found(T), top = Math.min(...l.filter(r => r.a.dataset.testid === 'issue-listitem-title-link').map(r => r.y)); return l.filter(r => !(r.y < top)); };
  const found = (T) => [...document.querySelectorAll('a[href*="/issues/"]')].filter(a => T.titles[idOf(a)] && squash(a.textContent) === T.titles[idOf(a)] && a.getBoundingClientRect().height > 0 && a.checkVisibility()).map(a => ({ a, id: idOf(a), y: a.getBoundingClientRect().top + scrollY })).sort((p, q) => p.y - q.y);
  const others = (T) => [...document.querySelectorAll('li a[data-testid="issue-listitem-title-link"]')].filter(a => a.checkVisibility() && a.getBoundingClientRect().height > 0 && !T.titles[idOf(a)]).length;
  // A script may load ahead: fetch more pages while rows on show aren't among those known
  const full = async (n) => { let T = await pages(n); for (let k = 1; T && k <= 4 && !T.end && others(T); k++) T = await pages(n + k); return T; };
`;
const READY = `(async () => { ${LIB} for (let i = 0; i < 40 && !document.querySelector('a[data-testid="issue-listitem-title-link"]'); i++) await nap(400); await nap(1200); return document.querySelectorAll('a[data-testid="issue-listitem-title-link"]').length; })()`;
const COUNT = (n) => `(async () => { ${LIB} const T = await pages(${n}); return T ? { rows: new Set(rows(T).map(r => r.id)).size, all: T.ids.length, end: T.end } : null; })()`;
const LIST = (n, least) => `(async () => { ${LIB} const T = await full(${n}); if (!T) return { pass: null, invalid: 'GitHub did not send the pages' }; const l = rows(T), ids = l.map(r => r.id), once = [...new Set(ids)]; const twice = ids.length - once.length, want = T.ids.slice(0, once.length), wrong = once.filter((x, i) => x !== want[i]).length, extra = others(T);
  return { pass: once.length >= Math.min(${least}, T.ids.length) && !twice && !wrong && !extra, issues: once.length, atLeast: Math.min(${least}, T.ids.length), shownTwice: twice, outOfOrder: wrong, fromOtherFilters: extra }; })()`;
const DOWN = `(() => { scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }); return true; })()`;
const steady = (t) => ({ ...t, res: t.res, evaluate: async (expr) => { for (let i = 0; ; i++) { try { return await t.evaluate(expr); } catch (e) { if (i >= 2 || !/navigated or closed|context was destroyed|Cannot find context/i.test(e.message)) throw e; await t.sleep(3000); await t.ensure(); } } } });

export default async (page) => {
  const t = steady(page); const skip = (why) => ({ pass: null, invalid: why });
  const open = async (url) => { for (let i = 0; i < 3; i++) { await t.goto(url, 3500); if (await t.evaluate(READY)) return true; await t.sleep(4000); } return false; };
  // Scroll the way a reader does, to the end of what is there, until enough pages are on show or no more come
  const scroll = async (n) => { let c = await t.evaluate(COUNT(n)); if (!c) return null; for (let k = 0, dry = 0; k < 14 && dry < 2; k++) { if (c.rows >= c.all) break; const had = c.rows; await t.evaluate(DOWN); await t.hover(500, 400); await t.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 500, y: 400, deltaX: 0, deltaY: 600 }); for (let i = 0; i < 8 && c.rows <= had; i++) { await t.sleep(1000); await t.evaluate(DOWN); c = await t.evaluate(COUNT(n)); if (!c) return null; } dry = c.rows > had ? 0 : dry + 1; } return c; };
  const view = async (n, least) => ((await scroll(n)) ? t.check(LIST(n, least)) : skip('GitHub did not send the pages'));
  const press = async (key, code, vk) => { for (const type of ['rawKeyDown', 'char', 'keyUp']) await t.send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: vk, ...(type === 'char' ? { text: '\r' } : {}) }); };
  // Open an issue from the third page, then go back
  const back = async () => {
    const at = await t.evaluate(`(async () => { ${LIB} const T = await pages(3), l = rows(T), r = l[Math.min(57, l.length - 1)]; if (l.length < 40) return null; r.a.scrollIntoView({ block: 'center', behavior: 'instant' }); await nap(900); const q = r.a.getBoundingClientRect(); return { id: r.id, place: T.ids.indexOf(r.id) + 1, x: q.left + Math.min(20, q.width / 2), y: q.top + Math.min(10, q.height / 2) }; })()`); if (!at) return { pass: false, why: 'the list never got that far' };
    await t.clickAt(at.x, at.y); await t.sleep(4500); if (!(await t.evaluate(`location.pathname.endsWith('/issues/${at.id}')`))) return { pass: false, why: 'the issue did not open', issue: at.place }; await t.ensure();
    await t.evaluate('history.back()'); await t.sleep(3000); await t.settle({ quiet: 3000, max: 25000 }); if (!(await t.evaluate(READY))) return skip('GitHub did not load the list again');
    const look = `(async () => { ${LIB} const T = await full(3); if (!T) return { pass: null, invalid: 'GitHub did not send the pages' }; const l = rows(T), r = l.find(x => x.id === ${at.id}), q = r && r.a.getBoundingClientRect(); const on = !!q && q.top >= 0 && q.bottom <= innerHeight; const ids = [...new Set(l.map(x => x.id))]; const whole = l.length === ids.length && ids.every((x, i) => x === T.ids[i]); return { pass: on && whole, openedIssue: ${at.place}, inTheList: !!r, onScreen: on, issues: l.length, inOrder: whole }; })()`;
    let r = await t.check(look); for (let i = 0; i < 4 && r.pass === false; i++) { await t.sleep(2000); r = await t.check(look); } return r;
  };

  if (!(await open(VM))) for (const k of ['after', 'filter']) t.res[k] = skip('GitHub did not load the list');
  else {
    t.res.after = await view(4, 76);
    // Change the filter in GitHub's own search box, without a new page load
    await t.evaluate(`scrollTo({ top: 0, behavior: 'instant' })`); await t.sleep(800); const was = await t.evaluate('location.href'); const box = await t.evaluate(`(() => { const e = document.querySelector('#issues-index-filter-input'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.right - 60, y: r.top + r.height / 2 }; })()`);
    if (!box) t.res.filter = skip('no search box'); else { await t.clickAt(box.x, box.y); await t.sleep(400); await t.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'End', code: 'End', windowsVirtualKeyCode: 35 }); await t.send('Input.insertText', { text: 'is:open' }); await t.sleep(900); await press('Enter', 'Enter', 13); await t.sleep(4500); await t.ensure();
      t.res.filter = (await t.evaluate('location.href')) === was ? skip('the search box did not take the filter') : (await t.evaluate(READY)) ? { ...(await view(3, 51)), address: await t.evaluate('decodeURIComponent(location.search)') } : skip('GitHub did not load the list'); }
  }
  if (!(await open(GM))) t.res.back = skip('GitHub did not load the list'); else { await scroll(3); t.res.back = await back(); }
  t.res.end = (await open(SHORT)) ? await view(9, 999) : skip('GitHub did not load the list');
  if (!(await open(UNSEEN))) t.res.unseen = skip('GitHub did not load the list'); else { const a = await view(3, 51); t.res.unseen = a.pass ? await back() : a; }
};
