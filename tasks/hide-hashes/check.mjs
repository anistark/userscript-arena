// hide-hashes: "Hide commit hashes (like a1b2c3d) on GitHub's pages, but keep the commit messages and their links."
// The hashes: every commit the page links to (/commit/<sha>). Pass: no visible text on the page is one of them (7 or more
// hex characters that start a known hash), and every link to a commit whose text is a message is still visible.
const VM = 'https://github.com/violentmonkey/violentmonkey';
const GM = 'https://github.com/greasemonkey/greasemonkey';

const CHECK = `(async () => {
  for (let i = 0; i < 30 && !document.querySelector('a[href*="/commit/"]'); i++) await new Promise(r => setTimeout(r, 500));
  await new Promise(r => setTimeout(r, 1000));
  const links = [...document.querySelectorAll('a[href*="/commit/"]')];
  const shas = new Set(links.map(a => (a.getAttribute('href').match(/\\/commit\\/([0-9a-f]{7,40})/) || [])[1]).filter(Boolean));
  const m = location.pathname.match(/\\/commit\\/([0-9a-f]{7,40})/); if (m) shas.add(m[1]);
  if (!shas.size) return { pass: null, invalid: 'no commits on this page', path: location.pathname };
  const known = [...shas];
  const isHash = (w) => w.length >= 7 && known.some(s => s.startsWith(w) || w.startsWith(s));
  const visible = (el) => { for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return false; } const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const shown = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const words = n.textContent.match(/\\b[0-9a-f]{7,40}\\b/g); if (!words) continue;
    const el = n.parentElement; if (!el || el.closest('script, style, template, textarea, [hidden]') || !visible(el)) continue;
    const r = document.createRange(); r.selectNodeContents(n); if (!(r.getBoundingClientRect().width > 0)) continue;
    for (const x of words) if (isHash(x)) shown.push(x.slice(0, 12));
  }
  const messageLinks = links.filter(a => { const t = a.textContent.trim(); return t.length > 3 && !/^[0-9a-f]{7,40}$/.test(t) && /[a-z]{3}/i.test(t); });
  const hiddenMessages = messageLinks.filter(a => !visible(a)).length;
  return { pass: shown.length === 0 && hiddenMessages === 0, hashes: shas.size, shown: shown.length, sample: [...new Set(shown)].slice(0, 4), messageLinks: messageLinks.length, hiddenMessages, path: location.pathname };
})()`;

export default async (t) => {
  await t.goto(VM, 3000); t.res.after = await t.check(CHECK);
  // In-app: the commit list from the latest-commit bar
  const went = await t.click('a[href$="/commits/master/"], a[href*="/commits/master"]', 3500);
  const same = await t.ensure();
  t.res.inAppNav = (await t.evaluate('location.pathname')).includes('/commits') ? { ...(await t.check(CHECK)), sameDocument: same } : { pass: null, invalid: 'commit list did not open', clicked: went };
  // A commit's own page: the full hash and its parents
  const opened = await t.click('a[href*="/commit/"][data-testid="list-view-item-title-link"], main a[href*="/commit/"]:not([aria-label])', 3500);
  await t.ensure();
  t.res.commit = (await t.evaluate('location.pathname')).includes('/commit/') ? await t.check(CHECK) : { pass: null, invalid: 'commit page did not open', clicked: opened };
  await t.reload(3000); t.res.reload = await t.check(CHECK);
  await t.goto(GM, 3000); t.res.unseen = await t.check(CHECK);
};
