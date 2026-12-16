// copy-with-source: "When I use the Copy button on a code example, put a comment with this page's link at the top of the
// copied code."
// The Copy buttons live inside each example's shadow root (mdn-code-example > mdn-copy-button). Clicks inside a shadow root
// reach page listeners retargeted to the host, so e.target is never the button. The button is clicked with a real click.
// Pass: the copy the script records (its clipboard is stubbed and recorded) has the page's address on its first line and
// the example's code after it.
const MAP = 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/map';
const GRID = 'https://developer.mozilla.org/en-US/docs/Web/CSS/grid-template-columns';
const DETAILS = 'https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/details';

// The n-th code example with a Copy button: bring it into view, return the button's centre and the code
const AIM = (n) => `(async () => {
  const hosts = [...document.querySelectorAll('mdn-code-example')].filter(h => h.shadowRoot && h.shadowRoot.querySelector('mdn-copy-button') && h.getBoundingClientRect().height > 0);
  const h = hosts[Math.min(${n}, hosts.length - 1)]; if (!h) return null;
  // The button is at the example's top: put the top 220 px down the window, below the 189 px sticky header (a tall example
  // can't be centred, and scrollIntoView adds the page's own scroll margin)
  scrollTo(0, h.getBoundingClientRect().top + scrollY - 220); await new Promise(r => setTimeout(r, 500));
  const btn = h.shadowRoot.querySelector('mdn-copy-button'); const inner = (btn.shadowRoot && btn.shadowRoot.querySelector('button')) || btn;
  const r = inner.getBoundingClientRect();
  const code = h.shadowRoot.querySelector('pre');
  let text = ''; const w = document.createTreeWalker(code, NodeFilter.SHOW_TEXT); for (let x = w.nextNode(); x; x = w.nextNode()) { if (!x.parentElement.closest('.ua-ln, [data-ua-ln]')) text += x.textContent; }
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), code: text, url: location.origin + location.pathname };
})()`;

export default async (t) => {
  const norm = (s) => s.replace(/\r/g, '').replace(/[ \t]+$/gm, '').trim();
  const copy = async (n) => {
    const at = await t.evaluate(AIM(n)); if (!at) return { pass: null, invalid: 'no code example with a Copy button' };
    // Hover first, as a person would: the button may only show on hover. Then measure it again and click it.
    await t.hover(at.x, at.y); await t.sleep(600);
    const again = await t.evaluate(AIM(n));
    const before = (await t.clipboard()).length;
    await t.clickAt(again.x, again.y); await t.sleep(900);
    const log = await t.clipboard(); const got = log.length > before ? log[log.length - 1].text : null;
    if (got === null) return { pass: false, why: 'the script copied nothing' };
    const [first, ...rest] = got.replace(/\r/g, '').split('\n');
    const linked = first.includes(at.url);
    const same = norm(rest.join('\n')) === norm(at.code);
    return { pass: linked && same, firstLine: first.slice(0, 120), linked, codeMatches: same };
  };
  const two = async (a, b) => { const x = await copy(a), y = await copy(b); return { pass: x.pass === false || y.pass === false ? false : x.pass === null && y.pass === null ? null : true, first: x, second: y }; };
  await t.goto(MAP); t.res.after = await two(1, 4);
  await t.reload(); t.res.reload = await copy(2);
  await t.goto(GRID); t.res.otherPage = await two(0, 3); // CSS examples
  await t.back(); t.res.back = await copy(1);
  await t.goto(DETAILS); t.res.unseen = await two(0, 2); // HTML examples
};
