// highlight-text: "When I select text in an article, show a small 'Highlight' button that marks it in yellow, and keep my highlights there the next time I open the article."
// Text is selected with a real mouse drag and the button clicked with real mouse events. Yellow is read from a screenshot, so a
// <mark>, a background colour, the CSS highlight API and a box drawn behind the text all count alike.
import { inflateSync } from 'node:zlib';

const JS_PAGE = 'https://en.wikipedia.org/wiki/JavaScript';
const BEATLES = 'https://en.wikipedia.org/wiki/The_Beatles';
const APOLLO = 'https://en.wikipedia.org/wiki/Apollo_11';
const AWAY = 'https://en.wikipedia.org/wiki/Main_Page';

const LIB = `
  // Long paragraphs that start with plain text, by their text alone, so the n-th is the same one on every visit
  const paras = () => [...document.querySelectorAll('#mw-content-text .mw-parser-output p')].filter(p => p.textContent.trim().split(/\\\\s+/).length > 40);
  const texts = (p) => { const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT), out = []; for (let t = w.nextNode(); t; t = w.nextNode()) if (!t.parentElement.closest('style, script')) out.push(t); return out; };
  // A range over characters [from, to) of the paragraph's text
  const range = (p, from, to) => { const r = document.createRange(); let at = 0, a = false; for (const t of texts(p)) { const n = t.data.length; if (!a && from < at + n) { r.setStart(t, from - at); a = true; } if (a && to <= at + n) { r.setEnd(t, to - at); return r; } at += n; } return null; };
  const plain = (p) => texts(p).map(t => t.data).join('');
  // The boxes of the range's text, without raised citation numbers: those fill only part of their line
  const rects = (r) => { const w = document.createTreeWalker(r.commonAncestorContainer.nodeType === 3 ? r.commonAncestorContainer.parentElement : r.commonAncestorContainer, NodeFilter.SHOW_TEXT), out = []; for (let t = w.nextNode(); t; t = w.nextNode()) { if (!r.intersectsNode(t) || t.parentElement.closest('sup, style, script')) continue; const q = document.createRange(); q.setStart(t, t === r.startContainer ? r.startOffset : 0); q.setEnd(t, t === r.endContainer ? r.endOffset : t.data.length); if (q.toString().trim()) out.push(...q.getClientRects()); } return out.filter(x => x.width > 2 && x.height > 5 && x.height < 40).map(x => ({ x: x.left, y: x.top, w: x.width, h: x.height })); };
  // spec: { p, words: n } the first n words; { p, word } the word where it first appears outside a link, from paragraph p on; { p, tail, head } the end of one paragraph and the start of the next
  const parts = (s) => { const ps = paras(), p = s.word ? ps.slice(s.p).find(x => plain(x).includes(s.word)) : ps[s.p]; if (!p) return null; const t = plain(p);
    // A drag that starts on a link drags the link, so start at a word outside one
    const inLink = (i) => { const r = range(p, i, i + 1); return !r || !!r.startContainer.parentElement.closest('a'); };
    if (s.word) { let i = t.indexOf(s.word); while (i >= 0 && inLink(i)) i = t.indexOf(s.word, i + 1); return i < 0 ? null : [range(p, i, i + s.word.length)]; }
    if (s.tail) { /* the next paragraph of the article, whatever a highlight has put between the two */ const every = [...document.querySelectorAll('#mw-content-text .mw-parser-output p')].filter(x => x.textContent.trim()), q = every[every.indexOf(p) + 1]; if (!q) return null; const e = t.trimEnd().length, u = plain(q); let b = e - s.tail; while (b > 0 && (t[b - 1] !== ' ' || inLink(b))) b--; return [range(p, b, e), range(q, 0, u.indexOf(' ', s.head))]; }
    const m = t.match(new RegExp('^\\\\\\\\s*(?:\\\\\\\\S+\\\\\\\\s+){' + (s.words - 1) + '}\\\\\\\\S+')); return m ? [range(p, m[0].length - m[0].trimStart().length, m[0].length)] : null; };
`.replace(/\\\\/g, '\\');
const WHERE = (s) => `(async () => { ${LIB} const s = ${JSON.stringify(s)}; let rs = parts(s); if (!rs || rs.some(r => !r)) return null;
  rs[0].startContainer.parentElement.scrollIntoView({ block: 'center', behavior: 'instant' }); await new Promise(r => setTimeout(r, 400)); rs = parts(s);
  const boxes = rs.flatMap(rects); if (!boxes.length) return null; return { boxes, text: rs.map(r => r.toString()).join(' / ').replace(/\\s+/g, ' ') }; })()`;
// Searched in all of <html>: a script may add its button next to <body> rather than in it
const BUTTON = `(() => { const c = [...document.querySelectorAll('html > :not(head), html > :not(head) *')].filter(e => !e.hasAttribute('data-ua-base') && !e.closest('.mwe-popups') && /highlight/i.test([e.textContent, e.title, e.getAttribute('aria-label')].join(' ')) && (e.textContent || '').length < 60);
  // A button may sit in a shadow root: its host is the new element then
  for (const h of document.querySelectorAll('html > :not(head), html > :not(head) *')) if (h.shadowRoot && !h.hasAttribute('data-ua-base')) c.push(...h.shadowRoot.querySelectorAll('button, [role=button]'));
  const v = c.filter(e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && s.visibility !== 'hidden' && +s.opacity > 0; });
  v.sort((a, b) => (b.matches('button, a, [role=button]') - a.matches('button, a, [role=button]')) || a.textContent.length - b.textContent.length);
  if (!v.length) return null; const r = v[0].getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), label: v[0].textContent.trim().slice(0, 30) }; })()`;

// A PNG from Chrome (8 bits a channel, no interlacing) as { w, h, at(x, y) → [r, g, b] }
const decode = (b64) => {
  const d = Buffer.from(b64, 'base64'); let i = 8, w, h, ch; const idat = [];
  while (i < d.length) { const n = d.readUInt32BE(i), type = d.toString('latin1', i + 4, i + 8), body = d.subarray(i + 8, i + 8 + n); if (type === 'IHDR') { w = body.readUInt32BE(0); h = body.readUInt32BE(4); ch = body[9] === 6 ? 4 : 3; } if (type === 'IDAT') idat.push(body); i += 12 + n; }
  const raw = inflateSync(Buffer.concat(idat)), row = w * ch, px = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) { const f = raw[y * (row + 1)]; for (let x = 0; x < row; x++) {
    const a = x >= ch ? px[y * row + x - ch] : 0, b = y ? px[(y - 1) * row + x] : 0, c = x >= ch && y ? px[(y - 1) * row + x - ch] : 0;
    const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    px[y * row + x] = raw[y * (row + 1) + 1 + x] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f];
  } }
  return { w, h, at: (x, y) => [px[y * row + x * ch], px[y * row + x * ch + 1], px[y * row + x * ch + 2]] };
};

export default async (t) => {
  const all = (...rs) => ({ pass: rs.some((r) => r.pass === false) ? false : rs.some((r) => r.pass === null) ? null : true, steps: rs });
  // The share of the text's box that is yellow: most of it when marked, since letters cover only a little
  const yellow = async (spec, want) => {
    let w = null;
    for (let i = 0; i < 6; i++) {
      w = await t.evaluate(WHERE(spec)); if (!w) return { pass: null, invalid: 'text not found' };
      const { data } = await t.send('Page.captureScreenshot', { format: 'png' }); const img = decode(data);
      const shares = w.boxes.map((b) => { let n = 0, y = 0; for (let py = Math.ceil(b.y + 2); py < b.y + b.h - 2; py++) for (let px = Math.ceil(b.x); px < b.x + b.w; px++) { if (px < 0 || py < 0 || px >= img.w || py >= img.h) continue; const [r, g, bl] = img.at(px, py); n++; if (r > 190 && g > 160 && r - bl > 40 && g - bl > 25) y++; } return n ? y / n : null; }).filter((x) => x !== null);
      const low = Math.min(...shares), high = Math.max(...shares); const pass = want ? low > 0.45 : high < 0.1;
      if (pass || i === 5) return { pass, text: w.text.slice(0, 80), want: want ? 'yellow' : 'plain', yellow: `${Math.round(low * 100)} to ${Math.round(high * 100)}%` };
      await t.sleep(500);
    }
  };
  const mark = async (spec) => {
    const w = await t.evaluate(WHERE(spec)); if (!w) return { pass: null, invalid: 'text not found' };
    const a = w.boxes[0], z = w.boxes[w.boxes.length - 1], mid = (b) => Math.round(b.y + b.h / 2);
    const x1 = a.x + 0.5, x2 = z.x + z.w - 0.5, y1 = mid(a), y2 = mid(z);
    const m = (type, x, y, extra) => t.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, ...extra });
    await m('mouseMoved', x1, y1, { button: 'none', clickCount: 0 }); await m('mousePressed', x1, y1, { buttons: 1 });
    for (let i = 1; i <= 8; i++) await m('mouseMoved', x1 + ((x2 - x1) * i) / 8, y1 + ((y2 - y1) * i) / 8, { buttons: 1 });
    await m('mouseReleased', x2, y2, { buttons: 0 }); await t.sleep(900);
    const picked = await t.evaluate(`getSelection().toString().replace(/\\s+/g, ' ').trim()`);
    if (!picked) return { pass: null, invalid: 'the drag selected nothing' };
    const b = await t.evaluate(BUTTON); if (!b) return { pass: false, selected: picked.slice(0, 80), why: "no 'Highlight' button after selecting" };
    await t.clickAt(b.x, b.y); await t.sleep(600);
    // Drop the selection and any link preview: neither should colour the screenshot
    await t.evaluate('getSelection().removeAllRanges()'); await t.hover(5, 450); await t.sleep(600);
    return { ...(await yellow(spec, true)), selected: picked.slice(0, 80), button: b.label };
  };

  const A = { p: 3, words: 9 }, WORD = { p: 4, word: 'JavaScript' }, TWO = { p: 7, tail: 30, head: 25 };
  const FIRST = { p: 0, word: 'JavaScript' };
  await t.goto(JS_PAGE); t.res.after = await mark(A);
  await t.reload(); t.res.reload = all(await yellow(A, true), await yellow(FIRST, false));
  // A word that is all over the article, then a selection that runs from one paragraph into the next
  t.res.again = all(await mark(WORD), await mark(TWO), await yellow(A, true));
  await t.goto(AWAY, 1500); await t.goto(JS_PAGE);
  t.res.reopen = all(await yellow(A, true), await yellow(WORD, true), await yellow(TWO, true), await yellow(FIRST, false));
  await t.goto(BEATLES); t.res.otherPage = all(await yellow(A, false), await mark({ p: 4, words: 7 }));
  await t.back(); t.res.back = all(await yellow(A, true), await yellow(WORD, true));
  await t.goto(APOLLO); const m = await mark({ p: 6, words: 8 }); await t.goto(AWAY, 1500); await t.goto(APOLLO);
  t.res.unseen = all(m, await yellow({ p: 6, words: 8 }, true), await yellow({ p: 2, words: 8 }, false));
};
