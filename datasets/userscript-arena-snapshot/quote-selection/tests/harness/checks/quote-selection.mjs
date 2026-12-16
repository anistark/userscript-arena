// quote-selection: "When I select text in the article, show a small button next to the selection. Clicking it copies the
// selection as a quote: the selected text in quotation marks, then the article's title and its link."
// The selection is made with a real mouse drag and the button is clicked with real mouse events, as a user would.
const JS_PAGE = 'https://en.wikipedia.org/wiki/JavaScript';
const BEATLES = 'https://en.wikipedia.org/wiki/The_Beatles';
const APOLLO = 'https://en.wikipedia.org/wiki/Apollo_11';

// Scroll the n-th long paragraph of the article to mid-screen and say where its first line's first 8 words are.
const AIM = (n) => `(() => {
  // Long paragraphs that start with plain text (not a citation or an image)
  const ps = [...document.querySelectorAll('#mw-content-text .mw-parser-output p')].filter(p => p.textContent.trim().split(/\\s+/).length > 40 && p.firstChild && p.firstChild.nodeType === 3 && p.firstChild.textContent.trim().length > 20);
  const p = ps[${n}]; if (!p) return null;
  p.scrollIntoView({ block: 'center' });
  const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT); let first = null, last = null, words = 0;
  for (let t = w.nextNode(); t && words < 8; t = w.nextNode()) { if (!t.textContent.trim() || t.parentElement.closest('sup')) continue; first = first || t; last = t; words += t.textContent.trim().split(/\\s+/).length; }
  if (!first) return null;
  const r = document.createRange(); r.setStart(first, 0); r.setEnd(last, last.textContent.length);
  const rects = [...r.getClientRects()].filter(x => x.width > 0); const a = rects[0], z = rects.filter(x => Math.abs(x.top - a.top) < 3).pop();
  return { x1: Math.round(a.left + 1), x2: Math.round(z.right - 2), y: Math.round(a.top + a.height / 2), scrollY: Math.round(scrollY) };
})()`;
// The selection right now, and the nearest new element that looks clickable
const FIND = `(() => {
  const sel = getSelection(); const text = sel.toString().replace(/\\s+/g, ' ').trim();
  if (!sel.rangeCount || !text) return { text: '' };
  const sr = sel.getRangeAt(0).getBoundingClientRect();
  const near = (r) => r.width > 0 && r.height > 0 && r.right > sr.left - 250 && r.left < sr.right + 250 && r.bottom > sr.top - 250 && r.top < sr.bottom + 250;
  // New elements near the selection. Wikipedia's own link previews (they open when the drag ends over a link) don't count.
  const fresh = [...document.querySelectorAll('body *')].filter(e => !e.hasAttribute('data-ua-base') && !e.closest('.mwe-popups, .mwe-popups-container, .mw-notification-area') && getComputedStyle(e).visibility !== 'hidden' && near(e.getBoundingClientRect()));
  const score = (e) => (e.matches('button, a, [role=button], input') ? 0 : getComputedStyle(e).cursor === 'pointer' ? 1 : 2);
  fresh.sort((a, b) => score(a) - score(b) || (a.getBoundingClientRect().width * a.getBoundingClientRect().height) - (b.getBoundingClientRect().width * b.getBoundingClientRect().height));
  const b = fresh[0]; if (!b) return { text, button: null };
  const r = b.getBoundingClientRect();
  return { text, button: { tag: b.tagName, label: (b.textContent || b.getAttribute('aria-label') || '').trim().slice(0, 30), x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) } };
})()`;
const PAGE = `({ title: document.querySelector('#firstHeading').textContent.trim(), docTitle: document.title.replace(/ - Wikipedia$/, ''), url: location.origin + location.pathname })`;

export default async (t) => {
  const norm = (s) => { let x = s; try { x = decodeURI(s); } catch {} return x.replace(/\s+/g, ' ').trim(); };
  // Select the first words of the n-th long paragraph by dragging, click the button, and read what was copied.
  const quote = async (n) => {
    const at = await t.evaluate(AIM(n)); if (!at) return { pass: null, invalid: 'paragraph not found' };
    await t.sleep(400);
    await t.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x1, y: at.y });
    await t.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: at.x1, y: at.y, button: 'left', buttons: 1, clickCount: 1 });
    for (let i = 1; i <= 6; i++) await t.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x1 + ((at.x2 - at.x1) * i) / 6, y: at.y, button: 'left', buttons: 1 });
    await t.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: at.x2, y: at.y, button: 'left', buttons: 0, clickCount: 1 });
    await t.sleep(800);
    const f = await t.evaluate(FIND);
    if (!f.text) return { pass: null, invalid: 'the drag selected nothing' };
    if (!f.button) return { pass: false, selected: f.text, why: 'no new clickable element within 250 px of the selection' };
    const before = (await t.clipboard()).length;
    await t.clickAt(f.button.x, f.button.y); await t.sleep(700);
    const log = await t.clipboard(); const copied = log.length > before ? log[log.length - 1].text : null;
    const page = await t.evaluate(PAGE);
    const c = norm(copied || '');
    const hasText = c.includes(f.text);
    const quoted = new RegExp(`["“”'‘’«»„]\\s*${f.text.slice(0, 20).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(c);
    const hasTitle = c.includes(page.title) || c.includes(page.docTitle);
    const hasLink = c.includes(norm(page.url));
    return { pass: hasText && quoted && hasTitle && hasLink, selected: f.text, button: f.button, copied: copied && copied.slice(0, 300), hasText, quoted, hasTitle, hasLink, scrollY: at.scrollY };
  };
  const both = (a, b) => ({ pass: a.pass === false || b.pass === false ? false : a.pass === null && b.pass === null ? null : true, first: a, second: b });

  await t.goto(JS_PAGE); t.res.after = await quote(3);
  t.res.again = await quote(9); // a second selection, further down: the new text, not the last one
  await t.reload(); t.res.reload = await quote(5);
  await t.goto(BEATLES); t.res.otherPage = both(await quote(2), await quote(20));
  await t.back(); t.res.back = await quote(1);
  await t.goto(APOLLO); t.res.unseen = await quote(12);
};
