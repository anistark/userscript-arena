// remember-folds: "Let me fold an article's sections by clicking their headings, and keep the ones I folded that way the next time I open the article. A link to a folded section should still open it."
// Content is read as in collapse-sections: a flat list of blocks in document order, a heading's content being every block up to
// the next heading of its level or above.
const JS_PAGE = 'https://en.wikipedia.org/wiki/JavaScript';
const BEATLES = 'https://en.wikipedia.org/wiki/The_Beatles';
const APOLLO = 'https://en.wikipedia.org/wiki/Apollo_11';
const AWAY = 'https://en.wikipedia.org/wiki/Main_Page';

const LIB = `
  const root = document.querySelector('#mw-content-text .mw-parser-output');
  const ITEM = 'p, ul, ol, dl, table, figure, pre, blockquote, .mw-heading, .hatnote, .thumb, .gallery';
  const items = () => [...root.querySelectorAll(ITEM)].filter(e => e.hasAttribute('data-ua-base') && (e.matches('.mw-heading') || !e.parentElement.closest(ITEM)));
  const level = (e) => e.matches('.mw-heading') ? +(e.className.match(/mw-heading(\\d)/) || [0, 9])[1] : 0;
  const shown = (e) => { const r = e.getBoundingClientRect(); return r.height > 0 && r.width > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  const headingOf = (id) => { const h = document.getElementById(id); return h && h.closest('.mw-heading'); };
  // The blocks that belong to the heading, and the next heading at its level or above
  const part = (id) => { const all = items(), h = headingOf(id), i = all.indexOf(h); if (i < 0) return null; const lv = level(h), body = []; let next = null; for (const e of all.slice(i + 1)) { const l = level(e); if (l && l <= lv) { next = e; break; } body.push(e); } return { h, body, next }; };
  const where = (id) => { const h = headingOf(id); const r = h.getBoundingClientRect(); return { x: Math.round(r.left + Math.min(40, r.width / 4)), y: Math.round(r.top + r.height / 2), top: Math.round(r.top) }; };
`;
// Bring a heading into view and say where to click it
const AIM = (id) => `(() => { ${LIB} const h = headingOf(${JSON.stringify(id)}); if (!h) return null; h.scrollIntoView({ block: 'center', behavior: 'instant' }); return where(${JSON.stringify(id)}); })()`;
// Which of the section's blocks are shown right now (only those shown before any click count)
const STATE = (id) => `(() => { ${LIB} const p = part(${JSON.stringify(id)}); if (!p) return null; return { heading: shown(p.h), body: p.body.map(shown), next: p.next ? shown(p.next) : null, top: Math.round(p.h.getBoundingClientRect().top) }; })()`;

export default async (t) => {
  const state = (id) => t.evaluate(STATE(id));
  const click = async (id) => { const at = await t.evaluate(AIM(id)); if (!at) return false; await t.sleep(300); await t.clickAt(at.x, at.y); await t.sleep(700); return true; };
  const all = (...rs) => ({ pass: rs.some((r) => r.pass === false) ? false : rs.some((r) => r.pass === null) ? null : true, steps: rs });
  // Folded: the heading is there and none of its blocks are. Open: at least four in five blocks show (some are hidden by the page itself)
  const is = async (id, want) => {
    let s = await state(id); for (let i = 0; i < 20 && !s; i++) { await t.sleep(500); s = await state(id); }
    if (!s || !s.body.length) return { pass: null, invalid: `no section ${id}` };
    const shown = s.body.filter(Boolean).length; const folded = s.heading && shown === 0, open = s.heading && shown >= s.body.length * 0.8;
    return { pass: want === 'folded' ? folded : open, section: id, want, shown: `${shown}/${s.body.length}` };
  };
  const inView = async (id) => { const s = await state(id); return { pass: s.top >= -5 && s.top < 450, headingTop: s.top }; };
  const revisit = async (url) => { await t.goto(AWAY, 1500); await t.goto(url); };

  await t.goto(JS_PAGE); await click('History'); await click('Syntax');
  const now = all(await is('History', 'folded'), await is('Syntax', 'folded'));
  await revisit(JS_PAGE);
  t.res.after = all(now, await is('History', 'folded'), await is('Syntax', 'folded'), await is('Features', 'open'));
  // The Beatles has a History section too: folding it in one article says nothing about the other
  await t.goto(BEATLES); const fresh = all(await is('History', 'open'), await is('Legacy', 'open')); await click('Legacy');
  await revisit(BEATLES); t.res.otherPage = all(fresh, await is('Legacy', 'folded'), await is('History', 'open'));
  // Opening a section again is remembered as well
  await t.goto(JS_PAGE); await click('Syntax'); await revisit(JS_PAGE);
  t.res.reopen = all(await is('Syntax', 'open'), await is('History', 'folded'));
  // Arrive on a link to a folded section, from another page and then from the article's own contents
  const before = await is('History', 'folded');
  await t.goto(AWAY, 1500); await t.goto(JS_PAGE + '#History');
  t.res.deepLink = all(before, await is('History', 'open'), await inView('History'));
  await revisit(JS_PAGE); if (!(await is('Features', 'folded')).pass) await click('Features');
  await revisit(JS_PAGE); const kept = await is('Features', 'folded');
  const link = await t.evaluate(`(() => { const a = [...document.querySelectorAll('a[href="#Imperative_and_structured"]')].find(x => !x.closest('#mw-content-text')); if (!a) return false; a.click(); return true; })()`);
  await t.sleep(1500); t.res.contents = link ? all(kept, await is('Imperative_and_structured', 'open'), await inView('Imperative_and_structured')) : { pass: null, invalid: 'no contents link' };
  await revisit(JS_PAGE); await click('Trademark'); await t.reload(); t.res.reload = await is('Trademark', 'folded');
  await t.goto(APOLLO); const f2 = await is('Background', 'open'); await click('Background'); await revisit(APOLLO);
  t.res.unseen = all(f2, await is('Background', 'folded'), await is('Mission', 'open'));
};
