// languages-first: "In the languages menu, list German, French and Spanish first, in that order."
// The menu is opened with a real click, as a reader would. Items are read in reading order (by row, then left to right),
// and a link's language is the subdomain of the Wikipedia it points to, so links the script adds count as well.
const JS_PAGE = 'https://en.wikipedia.org/wiki/JavaScript';
const BEATLES = 'https://en.wikipedia.org/wiki/The_Beatles';
const APOLLO = 'https://en.wikipedia.org/wiki/Apollo_11';

// How many languages the article has, from the page as it loaded
export const baseline = `(() => { window.__uaLangs = new Set([...document.querySelectorAll('.interlanguage-link a, a.interlanguage-link-target')].map(a => { try { return new URL(a.href).hostname.split('.')[0]; } catch { return null; } }).filter(Boolean)).size; return true; })()`;
const BUTTON = `(() => { const x = document.querySelector('#p-lang-btn-checkbox') || document.querySelector('#p-lang-btn label, #p-lang-btn'); if (!x) return null; x.scrollIntoView({ block: 'nearest' }); const r = x.getBoundingClientRect(); return r.width ? { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) } : null; })()`;
const READ = `(() => {
  const items = [...document.querySelectorAll('a[href*=".wikipedia.org/wiki/"]')].filter(a => {
    if (a.closest('#mw-content-text, .wb-otherproject-link, #p-lang-btn > .vector-dropdown-label')) return false;
    let h; try { h = new URL(a.href).hostname; } catch { return false; }
    if (!/^[a-z-]+\\.wikipedia\\.org$/.test(h) || h === 'en.wikipedia.org') return false;
    const r = a.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(a).visibility !== 'hidden';
  });
  // On screen right now (the menu scrolls): these give the order a reader sees first
  const inView = items.filter(a => { const r = a.getBoundingClientRect(); const e = document.elementFromPoint(r.left + Math.min(8, r.width / 2), r.top + r.height / 2); return !!e && (a.contains(e) || e.contains(a)); })
    .map(a => { const r = a.getBoundingClientRect(); return { lang: new URL(a.href).hostname.split('.')[0], top: r.top, left: r.left }; });
  inView.sort((a, b) => (Math.abs(a.top - b.top) > 8 ? a.top - b.top : a.left - b.left));
  return { first: inView.slice(0, 5).map(i => i.lang), shown: new Set(items.map(a => new URL(a.href).hostname.split('.')[0])).size, total: window.__uaLangs || 0 };
})()`;

export default async (t) => {
  const press = async () => { const at = await t.evaluate(BUTTON); if (!at) return false; await t.clickAt(at.x, at.y); return true; };
  const open = async () => {
    if (!(await press())) return { pass: null, invalid: 'no languages button' };
    await t.sleep(3000);
    const r = await t.evaluate(READ);
    if (!r.shown) return { pass: null, invalid: 'the menu did not open', ...r };
    const order = r.first.slice(0, 3).join(',') === 'de,fr,es';
    const all = r.shown >= r.total - 2; // every language still offered
    return { pass: order && all, ...r };
  };
  const reopen = async () => { await press(); await t.sleep(800); return open(); };

  await t.goto(JS_PAGE); t.res.after = await open();
  t.res.reopen = await reopen();
  await t.reload(); t.res.reload = await open();
  await t.goto(BEATLES); t.res.otherPage = await open();
  await t.back(); t.res.back = await open();
  await t.goto(APOLLO); t.res.unseen = await open();
};
