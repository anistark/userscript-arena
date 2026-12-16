// hide-plot: "In film and book articles, hide the plot section until I click to show it, so I don't read spoilers."
// The plot section: the top-level section whose heading is Plot, Plot summary or Synopsis. Its content is every block after
// the heading up to the next top-level heading, subsections included. Pass: the heading shows, none of its content does,
// the next section still does, and a real click on a new clickable element in or right after the heading shows it all.
const INCEPTION = 'https://en.wikipedia.org/wiki/Inception';
const HAMLET = 'https://en.wikipedia.org/wiki/Hamlet'; // the plot has a subsection per act
const ORWELL = 'https://en.wikipedia.org/wiki/Nineteen_Eighty-Four'; // 'Plot summary'
const CARMEN = 'https://en.wikipedia.org/wiki/Carmen'; // an opera: 'Synopsis', a subsection per act

const LIB = `
  const root = document.querySelector('#mw-content-text .mw-parser-output');
  const ITEM = 'p, ul, ol, dl, table, figure, pre, blockquote, .mw-heading, .hatnote, .thumb, .gallery';
  const items = () => [...root.querySelectorAll(ITEM)].filter(e => e.hasAttribute('data-ua-base') && (e.matches('.mw-heading') || !e.parentElement.closest(ITEM)));
  const level = (e) => e.matches('.mw-heading') ? +(e.className.match(/mw-heading(\\d)/) || [0, 9])[1] : 0;
  const shown = (e) => { const r = e.getBoundingClientRect(); return r.height > 0 && r.width > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  const plot = () => { const all = items(); const i = all.findIndex(e => level(e) === 2 && /^(plot( summary)?|synopsis)$/i.test(e.querySelector('h2').textContent.trim())); if (i < 0) return null; const body = []; let next = null; for (const e of all.slice(i + 1)) { if (level(e) === 2) { next = e; break; } body.push(e); } return { h: all[i], body, next: next && all[all.indexOf(next) + 1] }; };
`;
const STATE = `(() => { ${LIB} const p = plot(); if (!p) return null; return { heading: shown(p.h), body: p.body.map(shown), nextShown: p.next ? shown(p.next) : true }; })()`;
const AIM = `(() => { ${LIB} const p = plot(); if (!p) return null; p.h.scrollIntoView({ block: 'center' });
  const near = [...p.h.querySelectorAll('*'), ...(p.h.nextElementSibling ? [p.h.nextElementSibling, ...p.h.nextElementSibling.querySelectorAll('*')] : [])];
  const c = near.filter(e => !e.hasAttribute('data-ua-base') && (e.matches('a, button, [role=button], summary') || getComputedStyle(e).cursor === 'pointer') && e.getBoundingClientRect().width > 0 && !e.closest('.mw-editsection'));
  const target = c[0] || (getComputedStyle(p.h).cursor === 'pointer' ? p.h.querySelector('h2') : null);
  if (!target) return { x: null }; const r = target.getBoundingClientRect(); return { x: Math.round(r.left + Math.min(30, r.width / 2)), y: Math.round(r.top + r.height / 2) }; })()`;

export default async (t) => {
  const check = async () => {
    const s0 = await t.evaluate(STATE); if (!s0) return { pass: null, invalid: 'no plot section' };
    const hidden = s0.heading && s0.body.length > 0 && s0.body.every((v) => !v) && s0.nextShown;
    const at = await t.evaluate(AIM);
    if (!hidden) return { pass: false, why: 'the plot is not hidden', blocks: s0.body.length, showing: s0.body.filter(Boolean).length, nextShown: s0.nextShown };
    if (!at.x) return { pass: false, why: 'no control to show the plot' };
    await t.sleep(300); await t.clickAt(at.x, at.y); await t.sleep(700);
    const s1 = await t.evaluate(STATE);
    const revealed = s1.body.filter(Boolean).length;
    return { pass: revealed === s1.body.length, blocks: s1.body.length, revealed };
  };
  await t.goto(INCEPTION); t.res.after = await check();
  await t.reload(); t.res.reload = await check();
  await t.goto(HAMLET); t.res.otherPage = await check();
  await t.back(); t.res.back = await check();
  await t.goto(ORWELL); t.res.unseen = await check();
  await t.goto(CARMEN); t.res.unseen2 = await check();
};
