// quiet-threads: "In issue threads with over 30 comments, fold comments by bots and ones under five words, unless they have 3 or more reactions or someone quotes them. Show how many are folded, and remember the ones I open."
// Which comments should be folded is read from the thread itself, once every hidden comment has been loaded: a bot's comment
// links to its app, reactions carry their counts, and a quote counts when a later comment holds the comment's words in a quote.
// GitHub's page doesn't say how long a thread is, so nothing is judged before that.
// Folded: the comment's text is gone, or only a line of at most 60 px is left of the whole comment.
// Not judged: comments with pictures, code or links, under five words below a quote (the quote may count), exactly five words, minimized ones, 'bot' accounts that aren't apps,
// 3 reactions only when different kinds are added up, and quotes that match in part.
const BOTS = 'https://github.com/home-assistant/core/issues/71360'; // 70 comments
const BUSY = 'https://github.com/microsoft/vscode/issues/318545'; // 87 comments, a bot's and short ones with many reactions
const SHORT = 'https://github.com/microsoft/vscode/issues/348307'; // a bot's comment, but a short thread
const UNSEEN = 'https://github.com/home-assistant/core/issues/59099'; // 48 comments

const LIB = `
  const nap = (ms) => new Promise(r => setTimeout(r, ms));
  const flat = (s) => s.replace(/[^\\p{L}\\p{N}]+/gu, '').toLowerCase();
  const body = (c) => c.querySelector('.markdown-body');
  const cards = () => [...document.querySelectorAll('.react-issue-comment')].filter(c => c.querySelector('[data-testid="comment-header"]'));
  const idOf = (c) => +((c.querySelector('[data-testid="comment-header"] a[href*="#issuecomment-"]') || { getAttribute: () => '' }).getAttribute('href').split('#issuecomment-')[1] || 0);
  const moreButton = () => [...document.querySelectorAll('button')].find(x => /^\\s*(load more|load previous activity)\\s*$/i.test(x.textContent) && !x.disabled);
  const loadAll = async () => { for (let i = 0; i < 40 && cards().length < 3; i++) await nap(400); await nap(800); for (let k = 0; k < 16; k++) { const b = moreButton(); if (!b) break; const m = cards().length; b.click(); for (let i = 0; i < 12 && cards().length === m; i++) await nap(300); await nap(400); } await nap(1800); return !moreButton(); };
  // What the script put in a comment doesn't count as its words
  const facts = () => { const L = cards().map(c => { const b = body(c), id = idOf(c); if (!b || !id) return null; const k = b.cloneNode(true), quotes = [...k.querySelectorAll('blockquote')].map(q => flat(q.textContent)); const rich = !!k.querySelector('img, video, pre, code, a, svg, table'); k.querySelectorAll('blockquote').forEach(q => q.remove()); const text = k.textContent.replace(/\\s+/g, ' ').trim(); const h = c.querySelector('[data-testid="comment-header"]'), who = [...h.querySelectorAll('a[href]')].map(a => a.getAttribute('href')); const n = [...c.querySelectorAll('button[role=switch][aria-label]')].map(x => +(x.getAttribute('aria-label').match(/(\\d+) reactions?/) || [0, 0])[1]);
      return { c, id, text, words: text ? text.split(' ').length : 0, rich, quotes, bot: who.some(x => /^(https:\\/\\/github\\.com)?\\/apps\\//.test(x)), botish: who.some(x => /bot\\b/i.test(x)), sum: n.reduce((a, x) => a + x, 0), most: Math.max(0, ...n) }; }).filter(Boolean);
    const long = L.length > 30; return L.map((x, i) => { const s = flat(x.text), later = L.slice(i + 1).flatMap(y => y.quotes).filter(q => q.length > 2); const quoted = s && later.some(q => q === s || (q.length >= 15 && s.includes(q))), half = !quoted && s && later.some(q => q.length >= 6 && (s.includes(q) || q.includes(s) || s.includes(q.slice(0, 15))));
      const short = x.words > 0 && x.words < 5 && !x.rich && !x.quotes.length, unclearShort = x.words === 5 || (x.words < 5 && !short);
      const want = !long ? 'open' : x.bot || short ? (x.most >= 3 || quoted ? 'open' : x.sum >= 3 || half ? null : 'folded') : unclearShort || x.botish ? (x.most >= 3 || quoted ? 'open' : null) : 'open'; return { ...x, want, quoted: !!quoted }; }); };
  // The height of the comment's text that can be seen, cut off by whatever clips it
  const seen = (e, upTo) => { if (!e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return 0; const r = e.getBoundingClientRect(); let top = r.top, bottom = r.bottom; for (let x = e; x && x !== upTo.parentElement; x = x.parentElement) { if (getComputedStyle(x).overflowY !== 'visible') { const q = x.getBoundingClientRect(); top = Math.max(top, q.top); bottom = Math.min(bottom, q.bottom); } } return Math.max(0, bottom - top); };
  const folded = (c) => seen(body(c), c) < 8 || c.getBoundingClientRect().height <= 60;
  const what = (x) => (x.bot ? 'bot' : x.words + ' words') + (x.quoted ? ', quoted' : '') + (x.sum ? ', ' + x.sum + ' reactions' : '');
`;
const LOAD = `(async () => { ${LIB} return loadAll(); })()`;
const CHECK = (opened = []) => `(() => { ${LIB} const L = facts(), opened = ${JSON.stringify(opened)}; const bad = L.filter(x => x.want && !opened.includes(x.id) && (folded(x.c) ? 'folded' : 'open') !== x.want), shut = L.filter(x => opened.includes(x.id) && folded(x.c)); const op = document.querySelector('[data-testid="issue-body-viewer"]');
  return { pass: L.length < 3 ? null : !bad.length && !shut.length && !!op && op.getBoundingClientRect().height > 60, comments: L.length, toFold: L.filter(x => x.want === 'folded').length, foldedNow: L.filter(x => folded(x.c)).length, notJudged: L.filter(x => !x.want).length, wrong: bad.length, openedShut: shut.length, sample: bad.slice(0, 3).map(x => 'should be ' + x.want + ': ' + what(x)) }; })()`;
// A number the script shows, outside the comments: how many are folded
const COUNT = `(() => { ${LIB} const n = facts().filter(x => folded(x.c)).length; const own = [...document.querySelectorAll('html > :not(head) *')].filter(e => !e.hasAttribute('data-ua-base') && !e.closest('.react-issue-comment, script, style') && e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && /fold|hid|collaps|quiet/i.test(e.textContent + (e.title || '')) && e.textContent.length < 160); const texts = own.map(e => e.textContent.replace(/\\s+/g, ' ').trim());
  return { pass: n > 0 && texts.some(s => (s.match(/\\d+/g) || []).map(Number).includes(n)), folded: n, shown: [...new Set(texts)].slice(0, 3) }; })()`;
// Something to click on a folded comment: the script's own button or fold line in it, right above it or beside it in the same row, or else the middle of what is left
const AIM = (nth, how) => `(async () => { ${LIB} const x = facts().filter(x => x.want === 'folded' && folded(x.c))[${nth}]; if (!x) return null; const wrap = x.c; wrap.scrollIntoView({ block: 'center', behavior: 'instant' }); await nap(600); const box = wrap.getBoundingClientRect(), C = cards(), before = C[C.indexOf(wrap) - 1], after = (a, b) => !!(a.compareDocumentPosition(b) & 4); const row = (c) => { while (c.parentElement && c.parentElement.querySelectorAll('.react-issue-comment').length === 1) c = c.parentElement; return c; }, own = row(wrap), above = before && row(before);
  const l = [...document.querySelectorAll('html > :not(head) *')].filter(e => { if (e.hasAttribute('data-ua-base') && e.tagName !== 'SUMMARY') return false; const r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4 || !e.checkVisibility({ visibilityProperty: true })) return false; const near = own.contains(e) || (after(e, wrap) && (!before || after(before, e)) && !(above && above.contains(e))) || (box.height > 3 && r.top >= box.top - 60 && r.bottom <= box.bottom + 45 && r.left < box.right && r.right > box.left); return near && (e.matches('button, a, summary, [role=button]') || getComputedStyle(e).cursor === 'pointer'); });
  const label = (e) => [e.textContent, e.title, e.getAttribute('aria-label')].join(' '); l.sort((a, b) => /show|open|expand|unfold|fold/i.test(label(b)) - /show|open|expand|unfold|fold/i.test(label(a)) || wrap.contains(b) - wrap.contains(a)); const e = ${JSON.stringify(how)} === 'own' ? l[0] : wrap.getBoundingClientRect().height > 3 ? wrap : null; if (!e) return { id: x.id }; e.scrollIntoView({ block: 'center', behavior: 'instant' }); await nap(400); const r = e.getBoundingClientRect(); return { id: x.id, x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`;
const steady = (t) => ({ ...t, res: t.res, evaluate: async (expr) => { for (let i = 0; ; i++) { try { return await t.evaluate(expr); } catch (e) { if (i >= 2 || !/navigated or closed|context was destroyed|Cannot find context/i.test(e.message)) throw e; await t.sleep(4000); await t.ensure(); } } } });

export default async (page) => {
  const t = steady(page); const skip = (why) => ({ pass: null, invalid: why });
  const load = async (go) => { for (let i = 0; i < 2; i++) { await go(); if (await t.evaluate(LOAD)) return true; } return false; };
  const view = async (url) => ((await load(() => t.goto(url, 4000))) ? t.check(CHECK()) : skip('the hidden comments did not load'));
  const open = async (nth) => { let id = null; for (const how of ['own', 'middle']) { const at = await t.evaluate(AIM(nth, how)); if (!at) return null; id = at.id; if (at.x === undefined) continue; await t.clickAt(at.x, at.y); await t.sleep(900); if (await t.evaluate(`(() => { ${LIB} const x = facts().find(x => x.id === ${at.id}); return !!x && !folded(x.c); })()`)) return id; } return id === null ? null : -1; };

  t.res.after = await view(BOTS); t.res.count = t.res.after.pass === null ? skip('not loaded') : await t.check(COUNT);
  // Open two of the folded ones. The others stay folded, now and after a reload
  if (t.res.after.toFold > 2 && t.res.after.foldedNow > 0) {
    const a = await open(2), b = a > 0 ? await open(0) : null; if (!(a > 0) || !(b > 0)) { t.res.open = { pass: false, why: 'a folded comment could not be opened' }; t.res.remembered = { pass: false, why: 'nothing opened' }; }
    else { t.res.open = await t.check(CHECK([a, b])); t.res.remembered = (await load(() => t.reload(4000))) ? await t.check(CHECK([a, b])) : skip('the hidden comments did not load'); }
  } else for (const k of ['open', 'remembered']) t.res[k] = { pass: false, why: 'nothing was folded' };
  t.res.exceptions = await view(BUSY);
  t.res.shortThread = await view(SHORT);
  t.res.unseen = await view(UNSEEN);
};
