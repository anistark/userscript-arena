// hover-line: "In GitHub's code view, highlight the line my mouse is over."
// GitHub lays a transparent text area over the code for selection, so the mouse is never over the code lines themselves
// and a CSS :hover rule on them never applies. Mouse moves are real. A line's look: the backgrounds, shadows and outlines
// of every element covering a point in it (overlays with pointer-events: none included), the text area aside.
// Pass: the hovered line looks different from a line three rows away, and when the mouse moves on, or the page scrolls
// under a still mouse, the line now under the pointer is marked and the old one looks ordinary again.
const REQ = 'https://github.com/violentmonkey/violentmonkey/blob/master/src/background/utils/requests.js';
const OTHER = 'https://github.com/violentmonkey/violentmonkey/blob/master/src/common/util.js';
const GO = 'https://github.com/golang/go/blob/master/src/fmt/print.go';

const POINT = (n) => `(() => { const l = document.getElementById('LC${'${n}'}'); if (!l) return null; const r = l.getBoundingClientRect(); return { x: Math.round(r.left + Math.min(200, r.width / 2)), y: Math.round(r.top + r.height / 2), h: r.height }; })()`;
const LOOK = (x, y) => `(() => { const out = []; for (const e of document.querySelectorAll('body *')) { if (e.tagName === 'TEXTAREA') continue; const r = e.getBoundingClientRect(); if (!(r.left <= ${x} && r.right >= ${x} && r.top <= ${y} && r.bottom >= ${y})) continue; const s = getComputedStyle(e); if (s.visibility === 'hidden' || s.display === 'none') continue; const bg = s.backgroundColor; const v = (bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent' ? bg : '') + (s.backgroundImage !== 'none' ? s.backgroundImage : '') + (s.boxShadow !== 'none' ? s.boxShadow : '') + (s.outlineStyle !== 'none' ? s.outlineColor : ''); if (v && +s.opacity > 0) out.push(v); } return out.sort().join('#'); })()`;

export default async (t) => {
  const at = (n) => t.evaluate(POINT(n).replace('${n}', n));
  const look = (p) => t.evaluate(LOOK(p.x, p.y));
  const hoverTest = async (n) => {
    await t.evaluate(`document.getElementById('LC${n}')?.scrollIntoView({ block: 'center' })`); await t.sleep(500);
    const a = await at(n), b = await at(n + 3), c = await at(n + 6), d = await at(n + 9);
    if (!a || !b || !c || !d) return { pass: null, invalid: 'lines not found' };
    await t.hover(5, 5); await t.sleep(150); // start from outside the code, so the move into it is a real move
    await t.hover(a.x, a.y); await t.sleep(400);
    const onA = await look(a), offB = await look(b);
    await t.hover(c.x, c.y); await t.sleep(400);
    const onC = await look(c), offD = await look(d), afterA = await look(a);
    const first = onA !== offB, second = onC !== offD, cleared = afterA === offB;
    return { pass: first && second && cleared, line: n, markedFirst: first, markedSecond: second, oldLineCleared: cleared };
  };
  // Scroll under a still mouse: another line moves under the pointer without any mouse move
  const scrollTest = async (n) => {
    await t.evaluate(`document.getElementById('LC${n}')?.scrollIntoView({ block: 'center' })`); await t.sleep(500);
    const a = await at(n); if (!a) return { pass: null, invalid: 'line not found' };
    await t.hover(5, 5); await t.sleep(150); await t.hover(a.x, a.y); await t.sleep(400);
    await t.evaluate(`scrollBy(0, ${Math.round(a.h * 3)})`); await t.sleep(500);
    const under = await look(a), away = await look({ x: a.x, y: a.y + a.h * 3 });
    const moved = await at(n); const old = await look(moved);
    return { pass: under !== away && old === away, line: n, underPointerMarked: under !== away, oldLineCleared: old === away };
  };
  await t.goto(REQ, 4000); t.res.after = await hoverTest(20);
  t.res.scroll = await scrollTest(120);
  t.res.further = await hoverTest(200);
  await t.reload(4000); t.res.reload = await hoverTest(60);
  await t.goto(OTHER, 4000); t.res.otherPage = await hoverTest(30);
  await t.goto(GO, 4500); t.res.unseen = await hoverTest(100);
};
