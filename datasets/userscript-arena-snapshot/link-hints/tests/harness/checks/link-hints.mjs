// link-hints: "On every site, when I press F, show a short letter code on every link and button on screen. Typing a code opens that one."
// The codes are read from Chrome's layout (any text of one to three letters that wasn't there before F), so it doesn't matter how
// they are drawn, shadow trees included. A link or button has its code when one stands on it or within 14 px, and each code can
// only serve one of them. A code may begin another one only if both can be typed: that is tried on the first page. Not asked for: disabled and see-through ones, ones under something else, ones cut off by the screen's
// edge. A few may be missed (3%), since what counts as on screen is a matter of pixels.
const WIKI = 'https://en.wikipedia.org/wiki/JavaScript';
const REPO = 'https://github.com/violentmonkey/violentmonkey';
const FORUM = 'https://meta.discourse.org/top?period=yearly';
const MDN = 'https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/overflow'; // some of its buttons are in shadow trees

const LIB = `
  const nap = (ms) => new Promise(r => setTimeout(r, ms));
  const deep = (root, out = []) => { for (const e of root.querySelectorAll('*')) { if (e.matches('a[href], button')) out.push(e); if (e.shadowRoot && e.hasAttribute('data-ua-base')) deep(e.shadowRoot, out); } return out; };
  const hitAt = (x, y) => { let e = document.elementFromPoint(x, y); while (e && e.shadowRoot) { const i = e.shadowRoot.elementFromPoint(x, y); if (!i || i === e) break; e = i; } return e; };
  const within = (e, a) => { for (let x = e; x; x = x.parentNode || x.host) if (x === a) return true; return false; };
  const clear = (e) => { for (let x = e; x && x.nodeType === 1; x = x.parentElement || (x.getRootNode() && x.getRootNode().host)) { const s = getComputedStyle(x); if (+s.opacity < 0.1 || s.visibility !== 'visible') return false; } return true; };
  // The links and buttons a reader sees and can click: whole on screen, and on top at the middle of their first line
  const targets = () => deep(document).filter(e => !e.disabled && !e.closest('[inert]')).map(e => { const rs = [...e.getClientRects()].filter(r => r.width > 4 && r.height > 4); const inner = rs.length ? rs : [...e.querySelectorAll('*')].flatMap(x => [...x.getClientRects()]).filter(r => r.width > 4 && r.height > 4).slice(0, 1); return { e, rs: inner }; }).filter(({ e, rs }) => { if (!rs.length || !rs.every(r => r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight)) return false; const r = rs[0], h = hitAt(r.left + r.width / 2, r.top + r.height / 2); return h && within(h, e) && clear(e); });
`;
const TARGETS = `(async () => { ${LIB} window.__uaTargets = targets(); return { x: scrollX, y: scrollY, list: window.__uaTargets.map(({ e, rs }) => ({ tag: e.tagName, href: e.tagName === 'A' ? e.href : null, plain: e.tagName === 'A' && !e.target && !e.classList.contains('mw-redirect'), name: (e.textContent || e.getAttribute('aria-label') || '').trim().replace(/\\s+/g, ' ').slice(0, 30), rs: rs.map(r => [r.left, r.top, r.right, r.bottom]) })) }; })()`;
// 'stay' keeps the page where it is, to try a second code on it
const WATCH = (i, stay = false) => `(() => { window.__uaHit = 0; const e = window.__uaTargets[${i}].e; e.addEventListener('click', (v) => { window.__uaHit++; if (${stay}) v.preventDefault(); }, { capture: true }); return true; })()`;

// A page can reload itself while a check runs in it (GitHub and the forum both do now and then). That says nothing about the
// script, so wait for the new page, inject again and ask once more
const steady = (t) => ({ ...t, res: t.res, evaluate: async (expr) => { for (let i = 0; ; i++) { try { return await t.evaluate(expr); } catch (e) { if (i >= 2 || !/navigated or closed|context was destroyed|Cannot find context/i.test(e.message)) throw e; await t.sleep(4000); await t.ensure(); } } } });


export default async (page) => {
  const t = steady(page);
  const skip = (why) => ({ pass: null, invalid: why });
  // Every short run of letters on the page as laid out, in window coordinates. Letters drawn one by one side by side are joined
  const letters = async () => {
    const s = await t.send('DOMSnapshot.captureSnapshot', { computedStyles: ['visibility', 'opacity'] }); const d = s.documents[0], S = s.strings, L = d.layout, tb = d.textBoxes; const w = await t.evaluate('[scrollX, scrollY, innerWidth, innerHeight]'); const out = [];
    tb.layoutIndex.forEach((li, i) => { const ti = L.text[li]; if (ti < 0) return; const v = S[ti].substr(tb.start[i], tb.length[i]).trim(); if (!/^[a-z]{1,3}$/i.test(v)) return; const st = (L.styles[li] || []).map((x) => S[x]); if (st[0] && st[0] !== 'visible') return; const [x, y, bw, h] = tb.bounds[i]; out.push({ s: v.toLowerCase(), l: x - w[0], t: y - w[1], r: x + bw - w[0], b: y + h - w[1] }); });
    out.sort((a, b) => Math.round(a.t) - Math.round(b.t) || a.l - b.l); const joined = []; for (const c of out) { const p = joined[joined.length - 1]; if (p && Math.abs(p.t - c.t) < 1.5 && c.l - p.r < 1.3 && c.l - p.r > -1.5 && (p.s + c.s).length <= 3) { p.s += c.s; p.r = c.r; } else joined.push({ ...c }); }
    return joined.filter((c) => c.r > 0 && c.b > 0 && c.l < w[2] && c.t < w[3]);
  };
  const key = (c) => `${c.s}@${Math.round(c.l)},${Math.round(c.t)}`;
  const gap = (c, r) => Math.hypot(Math.max(0, r[0] - c.r, c.l - r[2]), Math.max(0, r[1] - c.b, c.t - r[3])); const far = (c, x) => Math.min(...x.rs.map((r) => gap(c, r)));
  const press = async () => {
    await t.evaluate('document.activeElement && document.activeElement.blur && document.activeElement.blur(), true'); await t.hover(2, 450); await t.sleep(300);
    const T = await t.evaluate(TARGETS), before = new Set((await letters()).map(key)); await t.key('f'); await t.sleep(1200);
    return { T: T.list, codes: (await letters()).filter((c) => !before.has(key(c))) };
  };
  let bothWork = false;
  // Give every target a code of its own (as many as can have one), then judge the codes
  const judge = ({ T, codes }) => {
    const near = T.map((x) => codes.map((c, j) => [far(c, x), j]).filter((p) => p[0] <= 14).sort((a, b) => a[0] - b[0]).map((p) => p[1])); const owner = new Map();
    const give = (i, seen) => { for (const j of near[i]) { if (seen.has(j)) continue; seen.add(j); if (!owner.has(j) || give(owner.get(j), seen)) { owner.set(j, i); return true; } } return false; };
    let got = 0; const without = []; T.forEach((x, i) => { if (give(i, new Set())) got++; else without.push(x.name || x.tag); });
    const used = codes.map((c) => c.s), twice = used.filter((s, i) => used.indexOf(s) !== i).length, clash = used.filter((s) => used.some((o) => o !== s && o.startsWith(s))).length;
    return { pass: T.length < 10 ? null : got / T.length >= 0.97 && twice === 0 && (clash === 0 || bothWork), pairs: clash ? codes.flatMap((c, j) => { const k = codes.findIndex((o, n) => owner.has(n) && o.s !== c.s && o.s.startsWith(c.s)); return owner.has(j) && k >= 0 ? [[owner.get(j), c.s, owner.get(k), codes[k].s]] : []; }) : undefined, onScreen: T.length, withCode: got, codes: codes.length, sameCodeTwice: twice, codeStartsAnother: clash, without: without.slice(0, 4) };
  };
  const judged = (p) => { const { pairs, ...r } = judge(p); return r; };
  // One that stands by itself, so there is no doubt which code is its own
  const alone = ({ T, codes }, want) => { for (let i = 0; i < T.length; i++) { const x = T[i]; if (!want(x) || T.some((o, k) => k !== i && o.rs.some((r) => x.rs.some((q) => Math.max(0, r[0] - q[2], q[0] - r[2]) < 60 && Math.max(0, r[1] - q[3], q[1] - r[3]) < 34)))) continue; const c = codes.filter((k) => far(k, x) <= 14); if (c.length === 1) return { i, x, code: c[0].s }; } return null; };
  const type = async (s) => { for (const c of s) { await t.key(c); await t.sleep(120); } };
  // Links in running text have neighbours: take the one whose code is clearly the nearest
  const clearest = ({ T, codes }, want) => { let best = null; T.forEach((x, i) => { if (!want(x)) return; const d = codes.map((c) => [far(c, x), c]).sort((a, b) => a[0] - b[0]); if (!d.length || d[0][0] > 6 || (d[1] && d[1][0] < d[0][0] + 12)) return; const other = Math.min(...T.map((o, k) => (k === i ? 1e9 : far(d[0][1], o)))); if (other < 12) return; const m = Math.min(d[1] ? d[1][0] : 99, other); if (!best || m > best.m) best = { i, x, code: d[0][1].s, m }; }); return best; };
  const follow = async (p, want) => {
    const a = alone(p, want) || clearest(p, want); if (!a) return p.codes.length < 5 ? { pass: false, why: 'no codes shown' } : skip('no link stands clear enough of the others'); await type(a.code); await t.sleep(4000); await t.ensure();
    const url = await t.evaluate('location.href'); const same = (u) => { const q = new URL(u); return q.origin + decodeURIComponent(q.pathname).replace(/\/$/, ''); }; const tab = (await t.pages()).some((q) => q.url && q.url.startsWith('http') && same(q.url) === same(a.x.href)); return { pass: same(url) === same(a.x.href) || tab, link: a.x.name, typed: a.code, wanted: new URL(a.x.href).pathname.slice(0, 60), at: new URL(url).pathname.slice(0, 60) };
  };
  const here = new URL(WIKI).pathname;

  await t.goto(WIKI, 3500); let p = await press(); const pairs = (judge(p).pairs || []).slice(0, 3); let tried = null;
  for (const [i, short, j, long] of pairs) { if (bothWork) break; const works = []; for (const [k, code] of [[i, short], [j, long]]) { const href = p.T[k].href; await t.evaluate(WATCH(k, true)); await type(code); await t.sleep(2500); await t.ensure(); works.push((await t.evaluate('window.__uaHit || 0')) > 0 || (await t.evaluate('location.href')) === href); await t.goto(WIKI, 3000); p = await press(); } bothWork = works.every(Boolean); tried = [short, long]; }
  t.res.after = { ...judged(p), ...(tried ? { typedBoth: tried, bothOpened: bothWork } : {}) };
  t.res.open = await follow(p, (x) => x.plain && new URL(x.href).hostname === 'en.wikipedia.org' && /^\/wiki\/[^:]+$/.test(new URL(x.href).pathname) && new URL(x.href).pathname !== here && !new URL(x.href).hash);
  await t.goto(WIKI, 3500); await t.evaluate("scrollTo({ top: 3000, behavior: 'instant' })"); await t.sleep(900); t.res.scroll = judged(await press());
  // Typing an f into a box is just typing
  await t.goto(WIKI, 3000); const box = await t.clickReal('input[name=search]', 700); const b0 = new Set((await letters()).map(key)); await t.key('f'); await t.sleep(1000);
  const typed = await t.evaluate("(document.activeElement && document.activeElement.value) || [...document.querySelectorAll('input[name=search]')].map(e => e.value).join('')"); const shown = (await letters()).filter((c) => !b0.has(key(c))).length; t.res.typing = box ? { pass: typed === 'f' && shown < 5, typed, codesShown: shown } : skip('no search box');
  // Another site. Into a folder inside the page first, then F: what is on screen now counts. A button is clicked by its code
  await t.goto(REPO, 4500); const went = await t.click('a[aria-label="src, (Directory)"]', 4000); const same = await t.ensure(); const g = await press(); t.res.inAppNav = went ? { ...judged(g), sameDocument: same } : skip('folder did not open');
  await t.goto(REPO, 4500); const h = await press(); const btn = alone(h, (x) => x.tag === 'BUTTON') || clearest(h, (x) => x.tag === 'BUTTON');
  if (!btn) t.res.button = h.codes.length < 5 ? { pass: false, why: 'no codes shown' } : skip('no button stands clear enough of the others'); else { await t.evaluate(WATCH(btn.i)); const url = await t.evaluate('location.href'); await type(btn.code); await t.sleep(1200); const hit = await t.evaluate('window.__uaHit || 0'); const old = new Set(h.codes.map(key)); const left = (await letters()).filter((c) => old.has(key(c))).length; t.res.button = { pass: hit > 0 && left < 5 && (await t.evaluate('location.href')).split('#')[0] === url.split('#')[0], button: btn.x.name, typed: btn.code, clicked: hit, codesLeft: left }; }
  await t.goto(FORUM, 5000); t.res.otherSite = judged(await press());
  await t.goto(MDN, 4000); t.res.unseen = judged(await press());
};
