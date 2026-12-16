// fold-references: "Collapse the References list at the end of articles behind a button. When I click a citation number in
// the text, open the list and show me that reference."
// Pass, on each load: the reference lists show no entries, and after a real click on a citation the cited entry is visible
// and on screen. Citations include ones whose ids aren't valid CSS selectors (O'Reilly, :2, brackets). Then a real click on
// a new show-like control opens the whole list.
const JS_PAGE = 'https://en.wikipedia.org/wiki/JavaScript';
const BEATLES = 'https://en.wikipedia.org/wiki/The_Beatles';
const EVEREST = 'https://en.wikipedia.org/wiki/Mount_Everest';

const FOLDED = `(() => { const items = [...document.querySelectorAll('#mw-content-text ol.references > li')]; if (!items.length) return null; const shown = items.filter(li => li.getBoundingClientRect().height > 0).length; return { entries: items.length, shown }; })()`;
const AIM = (kind) => `(() => {
  const odd = (h) => { try { document.querySelector(h); return false; } catch { return true; } };
  const cites = [...document.querySelectorAll('#mw-content-text .mw-parser-output section p sup.reference a[href^="#cite_note"], #mw-content-text .mw-parser-output > p sup.reference a[href^="#cite_note"]')].filter(a => odd(a.getAttribute('href')) === (${JSON.stringify(kind)} === 'odd'));
  const a = cites[Math.min(cites.length - 1, ${JSON.stringify(kind)} === 'odd' ? 0 : 5)]; if (!a) return null;
  a.scrollIntoView({ block: 'center' }); const r = a.getBoundingClientRect();
  let id = a.getAttribute('href').slice(1); try { id = decodeURIComponent(id); } catch {}
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), id };
})()`;
const TARGET = (id) => `(() => { const li = document.getElementById(${JSON.stringify(id)}); if (!li) return null; const r = li.getBoundingClientRect(); return { visible: r.height > 0 && getComputedStyle(li).visibility !== 'hidden', inView: r.height > 0 && r.top < innerHeight - 20 && r.bottom > 40 }; })()`;
const TOGGLE = `(() => {
  const wraps = [...document.querySelectorAll('#mw-content-text .mw-references-wrap, #mw-content-text ol.references, #mw-content-text .reflist')];
  const label = (e) => [e.textContent, e.getAttribute('title'), e.getAttribute('aria-label')].join(' ');
  const pool = wraps.flatMap(w => { const sec = w.closest('section') || w.parentElement; return [...sec.querySelectorAll('*')]; });
  const b = pool.find(e => !e.hasAttribute('data-ua-base') && (e.matches('button, a, [role=button], summary') || getComputedStyle(e).cursor === 'pointer') && /show|expand|open|reference/i.test(label(e)) && e.getBoundingClientRect().width > 0);
  if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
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
    return { pass: g.shown === g.entries, shown: g.shown, entries: g.entries };
  };
  await t.goto(JS_PAGE); t.res.after = await cite('plain');
  await t.reload(); t.res.reload = await cite('odd');
  await t.goto(BEATLES); t.res.otherPage = await cite('odd');
  // back to the first article: the citation click added in-page history entries
  for (let i = 0; i < 4 && (await t.evaluate('location.pathname')) !== '/wiki/JavaScript'; i++) await t.back();
  t.res.back = await open();
  await t.goto(EVEREST); t.res.unseen = await cite('odd');
};
