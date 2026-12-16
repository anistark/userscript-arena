// fold-long-code: "Fold code examples longer than 15 lines down to their first 10 lines, with a button to show the rest."
// Each example's code is in the shadow root of an <mdn-code-example>. Lines are counted from the code's text; what shows is
// the code's visible height (clipping by it or its containers counted) over its line height. Pass, for every example: one
// over 15 lines shows at most 11 lines' worth, a shorter one shows whole. Then a real click on a 'show'-like button in one
// folded example shows all of it.
const PROMISE = 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise';
const FETCH = 'https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch';
const MAP = 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/map';

const LIB = `
  const hosts = () => [...document.querySelectorAll('mdn-code-example')].filter(h => h.shadowRoot && h.shadowRoot.querySelector('pre') && h.getBoundingClientRect().height > 0);
  const codeOf = (h) => h.shadowRoot.querySelector('pre');
  const lines = (h) => { const pre = codeOf(h); let s = ''; const w = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) s += n.textContent; return s.replace(/\\n+$/, '').split('\\n').length; };
  // Visible height of the code, in lines: its box clipped by every ancestor (across the shadow boundary) that clips
  const showing = (h) => { const pre = codeOf(h); const lh = parseFloat(getComputedStyle(pre.querySelector('code') || pre).lineHeight) || 20; let r = pre.getBoundingClientRect(); let top = r.top, bottom = r.bottom; for (let e = pre.parentElement || pre.getRootNode().host; e && e !== document.documentElement; e = e.parentElement || (e.getRootNode() !== document && e.getRootNode().host)) { const s = getComputedStyle(e); if (s.display === 'none') return 0; if (s.overflowY !== 'visible') { const b = e.getBoundingClientRect(); top = Math.max(top, b.top); bottom = Math.min(bottom, b.bottom); } } const cs = getComputedStyle(pre); const inner = Math.max(0, bottom - top - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)); return inner / lh; };
  const full = (h) => { const pre = codeOf(h); const lh = parseFloat(getComputedStyle(pre.querySelector('code') || pre).lineHeight) || 20; const cs = getComputedStyle(pre); return (pre.scrollHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)) / lh; };
`;
const CHECK = `(() => { ${LIB}
  const hs = hosts(); if (!hs.length) return { pass: null, invalid: 'no code examples' };
  const bad = []; let long = 0;
  hs.forEach((h, i) => { if (h.hasAttribute('data-ua-opened')) return; const n = lines(h), s = showing(h); if (n > 15) { long++; if (s > 11.2) bad.push({ example: i, lines: n, showing: +s.toFixed(1) }); } else if (s < full(h) - 0.6) bad.push({ example: i, lines: n, showing: +s.toFixed(1), short: true }); });
  return { pass: long > 0 && bad.length === 0, examples: hs.length, long, wrong: bad.length, sample: bad.slice(0, 3) };
})()`;
const AIM = `(async () => { ${LIB}
  const h = hosts().find(x => lines(x) > 15); if (!h) return null;
  scrollTo(0, h.getBoundingClientRect().top + scrollY - 220); await new Promise(r => setTimeout(r, 500));
  const label = (e) => [e.textContent, e.getAttribute('title'), e.getAttribute('aria-label')].join(' ');
  const pool = [...h.shadowRoot.querySelectorAll('*'), ...(h.nextElementSibling ? [h.nextElementSibling, ...h.nextElementSibling.querySelectorAll('*')] : []), ...h.querySelectorAll('*')];
  const b = pool.find(e => !e.closest('mdn-copy-button') && e.tagName !== 'MDN-COPY-BUTTON' && (e.matches('button, a, [role=button], summary') || getComputedStyle(e).cursor === 'pointer') && /show|more|expand|all|unfold|full/i.test(label(e)) && e.getBoundingClientRect().width > 0);
  h.setAttribute('data-ua-opened', ''); const before = showing(h);
  if (!b) return { button: null, before };
  const r = b.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), before, lines: lines(h) };
})()`;
const AFTER = `(() => { ${LIB} const h = document.querySelector('mdn-code-example[data-ua-opened]'); return h ? { showing: showing(h), full: full(h) } : null; })()`;

export default async (t) => {
  const unfold = async () => {
    const a = await t.evaluate(AIM); if (!a) return { pass: null, invalid: 'no long example' };
    if (a.before > 11.2) return { pass: false, why: 'a long example was not folded', showing: +a.before.toFixed(1) };
    if (!a.x) return { pass: false, why: 'no show-more button in a folded example' };
    await t.clickAt(a.x, a.y); await t.sleep(700);
    const s = await t.evaluate(AFTER);
    return { pass: !!s && s.showing >= s.full - 0.6, lines: a.lines, showing: s && +s.showing.toFixed(1), full: s && +s.full.toFixed(1) };
  };
  const both = (a, b) => ({ pass: a.pass === false || b.pass === false ? false : a.pass === null && b.pass === null ? null : true, folded: a, unfold: b });
  await t.goto(PROMISE); await t.sleep(800); t.res.after = both(await t.check(CHECK), await unfold());
  await t.reload(); await t.sleep(800); t.res.reload = await t.check(CHECK);
  await t.goto(FETCH); await t.sleep(800); t.res.otherPage = both(await t.check(CHECK), await unfold());
  await t.back(); await t.sleep(800); t.res.back = await t.check(CHECK);
  await t.goto(MAP); await t.sleep(800); t.res.unseen = await t.check(CHECK);
};
