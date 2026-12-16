// collapse-sections: "Let me collapse and expand each section of the article by clicking its heading. Following a link from
// the contents to a section should open it if it is collapsed."
// Content is read as a flat list of blocks in document order, so the check doesn't care how the page nests its sections.
// A heading's content is every block after it up to the next heading of the same or a higher level.
const JS_PAGE = 'https://en.wikipedia.org/wiki/JavaScript';
const BEATLES = 'https://en.wikipedia.org/wiki/The_Beatles';
const APOLLO = 'https://en.wikipedia.org/wiki/Apollo_11';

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
const AIM = (id) => `(() => { ${LIB} const h = headingOf(${JSON.stringify(id)}); if (!h) return null; h.scrollIntoView({ block: 'center' }); return where(${JSON.stringify(id)}); })()`;
// Which of the section's blocks are shown right now (only those shown before any click count)
const STATE = (id) => `(() => { ${LIB} const p = part(${JSON.stringify(id)}); if (!p) return null; return { heading: shown(p.h), body: p.body.map(shown), next: p.next ? shown(p.next) : null, top: Math.round(p.h.getBoundingClientRect().top) }; })()`;

export default async (t) => {
  const state = (id) => t.evaluate(STATE(id));
  const click = async (id) => { const at = await t.evaluate(AIM(id)); if (!at) return false; await t.sleep(300); await t.clickAt(at.x, at.y); await t.sleep(700); return true; };
  // Click to collapse, check, click to expand, check. `id` is a heading's id.
  const toggle = async (id) => {
    const s0 = await state(id);
    if (!s0) return { pass: null, invalid: `no section ${id}` };
    const was = s0.body.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
    await click(id); const s1 = await state(id);
    const collapsed = s1.heading && was.every((i) => !s1.body[i]) && s1.next !== false;
    await click(id); const s2 = await state(id);
    const expanded = was.every((i) => s2.body[i]);
    return { pass: was.length > 0 && collapsed && expanded, section: id, blocks: was.length, collapsed, expanded, stillShownWhenCollapsed: was.filter((i) => s1.body[i]).length };
  };
  // Collapse `outer` by its heading, then follow the contents link to `target` (outer itself or a subsection): it must be shown and in view.
  const viaContents = async (outer, target) => {
    const s0 = await state(target); if (!s0) return { pass: null, invalid: `no section ${target}` };
    const was = s0.body.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
    await click(outer); const hidden = await state(target);
    const hiddenBefore = !hidden.heading || was.every((i) => !hidden.body[i]); // the heading click must really have collapsed it
    const link = await t.evaluate(`(() => { const a = document.querySelector('#vector-toc a[href="#${target}"]') || [...document.querySelectorAll('a[href="#${target}"]')].find(x => !x.closest('#mw-content-text')); if (!a) return false; a.click(); return true; })()`);
    await t.sleep(1500); const s = await state(target);
    const inView = s.top >= -5 && s.top < 450;
    return { pass: hiddenBefore && link && was.length > 0 && s.heading && was.every((i) => s.body[i]) && inView, outer, target, clickedContents: link, hiddenBefore, shown: was.filter((i) => s.body[i]).length + '/' + was.length, headingTop: s.top };
  };
  const all = (...rs) => ({ pass: rs.some((r) => r.pass === false) ? false : rs.every((r) => r.pass === null) ? null : true, steps: rs });

  await t.goto(JS_PAGE);
  t.res.after = all(await toggle('History'), await toggle('Creation_at_Netscape'));
  t.res.contents = await viaContents('History', 'History');
  t.res.contentsAgain = await viaContents('History', 'History'); // the same link again: the address already ends in #History
  t.res.contentsSub = await viaContents('Features', 'Imperative_and_structured');
  await t.reload(); t.res.reload = await toggle('Syntax');
  await t.goto(BEATLES); t.res.otherPage = all(await toggle('History'), await viaContents('Legacy', 'Legacy'));
  // Back to the JavaScript article. Contents links added in-page history entries on The Beatles, so step back past those.
  for (let i = 0; i < 4 && (await t.evaluate('location.pathname')) !== '/wiki/JavaScript'; i++) await t.back();
  t.res.back = await toggle('Trademark');
  await t.goto(APOLLO); t.res.unseen = all(await toggle('Background'), await viaContents('Mission', 'Launch_and_flight_to_lunar_orbit'));
};
