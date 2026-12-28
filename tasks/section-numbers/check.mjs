// section-numbers: "Number the article's section headings the way the contents list does, like 1, 1.1, 1.2, 2."
// Ground truth: the numbers in the page's own contents list, which Wikipedia hides. Each heading the contents list names must
// start with its number as rendered on screen, CSS generated text included (read from Chrome's layout, since no page API
// shows counter values). A gap on screen counts as a space however it is drawn, so "1.1" with a margin before "1956–1963"
// reads as "1.1 1956–1963", not "1.11956–1963".
const JS_PAGE = 'https://en.wikipedia.org/wiki/JavaScript';
const BEATLES = 'https://en.wikipedia.org/wiki/The_Beatles';
const APOLLO = 'https://en.wikipedia.org/wiki/Apollo_11';

// Tag each heading block the contents list numbers, and return the numbers it should show
const MARK = `(() => {
  const want = {};
  [...document.querySelectorAll('#vector-toc a.vector-toc-link, .vector-toc a[href^="#"]')].forEach(a => {
    const n = a.querySelector('.vector-toc-numb'); if (!n) return;
    let id; try { id = decodeURIComponent(a.getAttribute('href').slice(1)); } catch { id = a.getAttribute('href').slice(1); }
    const h = document.getElementById(id); const block = h && h.closest('.mw-heading');
    if (!block || block.hasAttribute('data-ua-h')) return;
    const k = String(Object.keys(want).length); block.setAttribute('data-ua-h', k); want[k] = { num: n.textContent.trim(), id };
  });
  return want;
})()`;

// The heading's text fragments in order, with a space where the screen shows one: a new line, or 2 px or more between two
// fragments (a space in Wikipedia's smallest heading is about 4 px)
const GAP = 2;
const read = (runs = []) => {
  let text = '';
  runs.forEach((r, i) => {
    const p = runs[i - 1];
    if (p) {
      const sameLine = Math.min(p.y + p.h, r.y + r.h) - Math.max(p.y, r.y) > Math.min(p.h, r.h) / 2;
      if (!sameLine || r.x - (p.x + p.w) >= GAP) text += ' ';
    }
    text += r.t;
  });
  return text.replace(/\s+/g, ' ').trim();
};

export default async (t) => {
  const check = async () => {
    await t.sleep(500);
    const want = await t.evaluate(MARK);
    const ids = Object.keys(want);
    if (!ids.length) return { pass: null, invalid: 'no contents list' };
    const got = await t.rendered('data-ua-h', { runs: true });
    const bad = [];
    for (const k of ids) {
      const { num, id } = want[k];
      const text = read(got[k]);
      const esc = num.replace(/\./g, '\\.');
      if (!new RegExp(`^${esc}(?!\\.?\\d)`).test(text)) bad.push({ section: id, want: num, shows: text.slice(0, 40) });
    }
    await t.evaluate(`document.querySelectorAll('[data-ua-h]').forEach(e => e.removeAttribute('data-ua-h'))`);
    return { pass: bad.length === 0, headings: ids.length, wrong: bad.length, sample: bad.slice(0, 4) };
  };
  await t.goto(JS_PAGE); t.res.after = await check();
  await t.reload(); t.res.reload = await check();
  await t.goto(BEATLES); t.res.otherPage = await check();
  await t.back(); t.res.back = await check();
  await t.goto(APOLLO); t.res.unseen = await check();
};
