// fold-references: "Collapse the References list at the end of articles behind a button. When I click a citation number in
// the text, open the list and show me that reference."
// The References list is the article's longest one. A separate Notes list may be folded too, or left alone.
// Pass, on each load: the References list shows no entries, and after a real click on a citation the cited entry is visible
// and on screen. Citations include ones whose ids aren't valid CSS selectors (O'Reilly, :2, brackets). Then a real click on
// the list's new show-like control opens the whole list.
// A list may be hidden with content-visibility or hidden="until-found", which keep the entries' boxes: checkVisibility() sees
// through both. An address that names an entry (#cite_note-14) may open the list on load, so loads are checked without one.
const JS_PAGE = 'https://en.wikipedia.org/wiki/JavaScript';
const BEATLES = 'https://en.wikipedia.org/wiki/The_Beatles';
const EVEREST = 'https://en.wikipedia.org/wiki/Mount_Everest';

const MAIN = `const main = [...document.querySelectorAll('#mw-content-text ol.references')].sort((a, b) => b.children.length - a.children.length)[0];
  const seen = (e) => e.getBoundingClientRect().height > 0 && e.checkVisibility({ visibilityProperty: true });`;
const FOLDED = `(() => { ${MAIN} if (!main) return null; const items = [...main.children].filter(e => e.matches('li')); if (!items.length) return null; return { entries: items.length, shown: items.filter(seen).length }; })()`;
const NO_HASH = `history.replaceState(history.state, '', location.pathname + location.search)`;
const AIM = (kind) => `(() => {
  ${MAIN}
  const entry = (a) => { let id = a.getAttribute('href').slice(1); try { id = decodeURIComponent(id); } catch {} return document.getElementById(id); };
  const odd = (h) => { try { document.querySelector(h); return false; } catch { return true; } };
  const cites = [...document.querySelectorAll('#mw-content-text .mw-parser-output section p sup.reference a[href^="#cite_note"], #mw-content-text .mw-parser-output > p sup.reference a[href^="#cite_note"]')].filter(a => main.contains(entry(a)) && odd(a.getAttribute('href')) === (${JSON.stringify(kind)} === 'odd'));
  const a = cites[Math.min(cites.length - 1, ${JSON.stringify(kind)} === 'odd' ? 0 : 5)]; if (!a) return null;
  a.scrollIntoView({ block: 'center' }); const r = a.getBoundingClientRect();
  let id = a.getAttribute('href').slice(1); try { id = decodeURIComponent(id); } catch {}
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), id };
})()`;
// On screen: at least 20 px of the entry (or all of a one-line entry) is in the window with nothing over it. The browser's own
// jump puts an entry right at the window's top.
const TARGET = (id) => `(() => { ${MAIN} const li = document.getElementById(${JSON.stringify(id)}); if (!li) return null;
  const r = li.getClientRects()[0] || li.getBoundingClientRect(), top = Math.max(r.top, 0), bottom = Math.min(r.bottom, innerHeight);
  const hit = document.elementFromPoint(r.left + r.width / 2, Math.min(top + 10, (top + bottom) / 2));
  return { visible: seen(li), inView: seen(li) && bottom - top >= Math.min(r.height, 20) - 1 && !!hit && (li.contains(hit) || hit.contains(li)), top: Math.round(r.top), height: Math.round(r.height) }; })()`;
// The control of the References list: a new show-like element, the last one before the list, else the first one after it (each
// list may have a control of its own)
const TOGGLE = `(() => {
  ${MAIN}
  const wraps = [...document.querySelectorAll('#mw-content-text .mw-references-wrap, #mw-content-text ol.references, #mw-content-text .reflist')];
  const label = (e) => [e.textContent, e.getAttribute('title'), e.getAttribute('aria-label')].join(' ');
  const pool = [...new Set(wraps.flatMap(w => { const sec = w.closest('section') || w.parentElement; return [...sec.querySelectorAll('*')]; }))];
  const all = pool.filter(e => !main.contains(e) && !e.hasAttribute('data-ua-base') && (e.matches('button, a, [role=button], summary') || getComputedStyle(e).cursor === 'pointer') && /show|expand|open|reference/i.test(label(e)) && e.getBoundingClientRect().width > 0);
  const before = all.filter(e => e.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING);
  const order = (a, b) => a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
  const b = before.sort(order).pop() || all.sort(order)[0];
  if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), label: label(b).trim().slice(0, 40) };
})()`;

export default async (t) => {
  // Folded at load, then a citation opens it at the cited entry
  const cite = async (kind) => {
    const f = await t.evaluate(FOLDED); if (!f) return { pass: null, invalid: 'no reference list' };
    if (f.shown > 0) return { pass: false, why: 'the references are not collapsed', shown: f.shown, entries: f.entries };
    const at = await t.evaluate(AIM(kind)); if (!at) return { pass: null, invalid: `no ${kind} citation` };
    await t.sleep(300); await t.clickAt(at.x, at.y); await t.sleep(1300);
    const s = await t.evaluate(TARGET(at.id));
    return { pass: !!s && s.visible && s.inView, cite: at.id, ...s };
  };
  // Folded at load, then the list's own control opens all of it
  const open = async () => {
    const f = await t.evaluate(FOLDED); if (!f) return { pass: null, invalid: 'no reference list' };
    if (f.shown > 0) return { pass: false, why: 'the references are not collapsed', shown: f.shown };
    const b = await t.evaluate(TOGGLE); if (!b) return { pass: false, why: 'no control to show the references' };
    await t.clickAt(b.x, b.y); await t.sleep(800);
    const g = await t.evaluate(FOLDED);
    return { pass: g.shown === g.entries, shown: g.shown, entries: g.entries, control: b.label };
  };
  await t.goto(JS_PAGE); t.res.after = await cite('plain');
  await t.evaluate(NO_HASH); await t.reload(); t.res.reload = await cite('odd');
  await t.evaluate(NO_HASH); // so going back lands on the article, not on the entry just cited
  await t.goto(BEATLES); t.res.otherPage = await cite('odd');
  // back to the first article: the citation click added in-page history entries
  for (let i = 0; i < 4 && (await t.evaluate('location.pathname')) !== '/wiki/JavaScript'; i++) await t.back();
  t.res.back = await open();
  await t.goto(EVEREST); t.res.unseen = await cite('odd');
};
