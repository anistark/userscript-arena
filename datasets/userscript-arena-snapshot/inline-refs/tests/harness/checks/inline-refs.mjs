// inline-refs: "When I click a citation number in an article, show that reference's text right there, next to the citation,
// instead of jumping down to the reference list."
// Clicks are real mouse clicks. On each page one citation has an id that isn't a valid CSS selector (O'Reilly, :0, brackets),
// and one is ordinary. Pass: the page doesn't jump (scroll moves under 300 px), and a new visible element within 500 px of
// the citation shows the start of that reference's text.
const JS_PAGE = 'https://en.wikipedia.org/wiki/JavaScript';
const BEATLES = 'https://en.wikipedia.org/wiki/The_Beatles';
const EVEREST = 'https://en.wikipedia.org/wiki/Mount_Everest';

// Pick a citation in the article's paragraphs: kind 'odd' (its target id isn't a valid selector) or 'plain'
const AIM = (kind) => `(() => {
  const odd = (h) => { try { document.querySelector(h); return false; } catch { return true; } };
  const cites = [...document.querySelectorAll('#mw-content-text .mw-parser-output > section p sup.reference a[href^="#"], #mw-content-text .mw-parser-output > p sup.reference a[href^="#"]')]
    .filter(a => odd(a.getAttribute('href')) === (${JSON.stringify(kind)} === 'odd'));
  const a = cites[Math.min(cites.length - 1, ${JSON.stringify(kind)} === 'odd' ? 0 : 6)]; if (!a) return null;
  let id = a.getAttribute('href').slice(1); try { id = decodeURIComponent(id); } catch {}
  const li = document.getElementById(id); const rt = li && (li.querySelector('.reference-text') || li);
  if (!rt) return null;
  a.scrollIntoView({ block: 'center' });
  const r = a.getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), href: a.getAttribute('href'), want: rt.textContent.replace(/\\s+/g, ' ').trim().slice(0, 40), y0: Math.round(scrollY) };
})()`;
const SHOWN = (want, href) => `(() => {
  const a = [...document.querySelectorAll('sup.reference a')].find(x => x.getAttribute('href') === ${JSON.stringify(href)} && x.getBoundingClientRect().width > 0 && x.getBoundingClientRect().top > -200 && x.getBoundingClientRect().top < innerHeight + 200);
  const ar = a ? a.getBoundingClientRect() : { top: innerHeight / 2, bottom: innerHeight / 2 };
  const norm = (s) => s.replace(/\\s+/g, ' ').trim();
  const hit = [...document.querySelectorAll('body *')].filter(e => !e.hasAttribute('data-ua-base') && norm(e.textContent).includes(${JSON.stringify(want)})).find(e => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && +s.opacity > 0 && r.bottom > ar.top - 500 && r.top < ar.bottom + 500; });
  return { y: Math.round(scrollY), shown: !!hit, hash: location.hash };
})()`;

export default async (t) => {
  const open = async (kind) => {
    const at = await t.evaluate(AIM(kind)); if (!at) return { pass: null, invalid: `no ${kind} citation on this page` };
    await t.sleep(400);
    await t.clickAt(at.x, at.y); await t.sleep(1300);
    const s = await t.evaluate(SHOWN(at.want, at.href));
    const moved = s.y - at.y0;
    return { pass: s.shown && Math.abs(moved) < 300, cite: at.href, shown: s.shown, scrolled: moved, want: at.want };
  };
  const both = async () => { const a = await open('plain'), b = await open('odd'); return { pass: a.pass === false || b.pass === false ? false : a.pass === null && b.pass === null ? null : true, plain: a, odd: b }; };
  await t.goto(JS_PAGE); t.res.after = await both();
  await t.reload(); t.res.reload = await open('plain');
  await t.goto(BEATLES); t.res.otherPage = await both();
  // back to the first article: citations clicked may have added in-page history entries
  for (let i = 0; i < 4 && (await t.evaluate('location.pathname')) !== '/wiki/JavaScript'; i++) await t.back();
  t.res.back = await open('plain');
  await t.goto(EVEREST); t.res.unseen = await both();
};
