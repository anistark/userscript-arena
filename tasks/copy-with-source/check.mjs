// copy-with-source: "When I use the Copy button on a code example, put a comment with this page's link at the top of the
// copied code."
// The Copy buttons live inside each example's shadow root (mdn-code-example > mdn-copy-button). Clicks inside a shadow root
// reach page listeners retargeted to the host, so e.target is never the button. The button is clicked with a real click.
// Pass: what ends up on the clipboard (stubbed, recorded) has the page's address on its first line and the example's code
// after it. The script may do the copying, or change what MDN's own button copies: the last copy after the click counts.
export const pageCopies = true;
const MAP = 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/map';
const GRID = 'https://developer.mozilla.org/en-US/docs/Web/CSS/grid-template-columns';
const DETAILS = 'https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/details';

// The n-th code example with a working Copy button: bring it into view, return the button's centre and the code. MDN fills in
// what a button copies (copiesFrom) a little after drawing it, and until then a click only says "Copy failed!"
const AIM = (n) => `(async () => {
  const hosts = [...document.querySelectorAll('mdn-code-example')].filter(h => { const b = h.shadowRoot && h.shadowRoot.querySelector('mdn-copy-button'); return b && (!('copiesFrom' in b) || b.copiesFrom) && h.getBoundingClientRect().height > 0; });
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

// Notes whether the next press lands on a Copy button
const PRESSED = `(() => { window.__uaPressed = null; addEventListener('pointerdown', (e) => { window.__uaPressed = e.composedPath().some(n => n.localName === 'mdn-copy-button'); }, { capture: true, once: true }); })()`;

export default async (t) => {
  const norm = (s) => s.replace(/\r/g, '').replace(/[ \t]+$/gm, '').trim();
  const copy = async (n) => {
    let at = await t.evaluate(AIM(n));
    for (let i = 0; i < 40 && !at; i++) { await t.sleep(1000); at = await t.evaluate(AIM(n)); } // a slow page adds its Copy buttons late
    if (!at) return { pass: null, invalid: 'no code example with a Copy button' };
    let before = 0;
    for (let tries = 0; tries < 3; tries++) {
      // Hover first, as a person would: the button may only show on hover. Then measure until the button holds still (MDN adds an
      // example late, which moves the others) and click it.
      await t.hover(at.x, at.y); await t.sleep(600);
      for (let i = 0; i < 10; i++) {
        const now = await t.evaluate(AIM(n)); if (!now) continue;
        const still = now.x === at.x && now.y === at.y && now.code === at.code;
        at = now;
        if (still) break;
      }
      before = (await t.clipboard()).length;
      await t.evaluate(PRESSED);
      await t.clickAt(at.x, at.y); await t.sleep(900);
      if ((await t.evaluate('window.__uaPressed')) !== false) break; // false: the page moved and the click missed the button
    }
    const log = await t.clipboard(); const last = log.length > before ? log[log.length - 1] : null; const got = last && last.text;
    if (got === null) return { pass: false, why: 'nothing was copied' };
    const [first, ...rest] = got.replace(/\r/g, '').split('\n');
    const linked = first.includes(at.url);
    const same = norm(rest.join('\n')) === norm(at.code);
    return { pass: linked && same, firstLine: first.slice(0, 120), linked, codeMatches: same, copiedBy: last.by || 'script' };
  };
  const two = async (a, b) => { const x = await copy(a), y = await copy(b); return { pass: x.pass === false || y.pass === false ? false : x.pass === null && y.pass === null ? null : true, first: x, second: y }; };
  await t.goto(MAP); t.res.after = await two(1, 4);
  await t.reload(); t.res.reload = await copy(2);
  await t.goto(GRID); t.res.otherPage = await two(0, 3); // CSS examples
  await t.back(); t.res.back = await copy(1);
  await t.goto(DETAILS); t.res.unseen = await two(0, 2); // HTML examples
};
