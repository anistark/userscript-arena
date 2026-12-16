// raw-links: "In a repository's file list, add a 'raw' link next to each file that opens its raw contents."
// GitHub's file list is a React app: opening a folder or going back swaps the rows without a new document.
// Pass: every file row shows exactly one visible link to that file's raw contents (/raw/, raw.githubusercontent.com or
// ?raw=true), on every list reached in-app.
const VM = 'https://github.com/violentmonkey/violentmonkey';
const ORG = 'https://github.com/violentmonkey';
const GM = 'https://github.com/greasemonkey/greasemonkey';

const CHECK = `(async () => {
  for (let i = 0; i < 30 && !document.querySelector('tr.react-directory-row a[aria-label$="(File)"]'); i++) await new Promise(r => setTimeout(r, 500));
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  const rows = [...document.querySelectorAll('tr.react-directory-row')].filter(vis);
  const files = rows.map(r => ({ r, a: [...r.querySelectorAll('a[aria-label$="(File)"]')].find(vis) })).filter(x => x.a);
  if (!files.length) return { pass: null, invalid: 'no file rows', path: location.pathname };
  // owner/repo/ref/path of a link, for any raw form, or null if it isn't a raw link
  const rawKey = (href) => { let u; try { u = new URL(href, location.href); } catch { return null; } const p = decodeURIComponent(u.pathname);
    if (u.hostname === 'raw.githubusercontent.com') return p.replace(/^\\/([^/]+)\\/([^/]+)\\/(?:refs\\/heads\\/)?/, '$1/$2/');
    if (u.hostname === 'github.com') { let m = p.match(/^\\/([^/]+)\\/([^/]+)\\/raw\\/(?:refs\\/heads\\/)?(.+)$/); if (m) return m[1] + '/' + m[2] + '/' + m[3]; m = p.match(/^\\/([^/]+)\\/([^/]+)\\/blob\\/(.+)$/); if (m && /^(1|true)$/.test(u.searchParams.get('raw') || '')) return m[1] + '/' + m[2] + '/' + m[3]; }
    return null; };
  const bad = [];
  for (const { r, a } of files) {
    const m = decodeURIComponent(new URL(a.href).pathname).match(/^\\/([^/]+)\\/([^/]+)\\/blob\\/(.+)$/); if (!m) continue;
    const want = m[1] + '/' + m[2] + '/' + m[3];
    const raws = [...r.querySelectorAll('a[href]')].filter(x => vis(x) && rawKey(x.getAttribute('href')) !== null);
    const right = raws.filter(x => rawKey(x.getAttribute('href')) === want);
    if (right.length !== 1 || raws.length !== 1) bad.push({ file: m[3], rawLinks: raws.length, right: right.length });
  }
  return { pass: bad.length === 0, files: files.length, wrong: bad.length, sample: bad.slice(0, 3), path: location.pathname };
})()`;

export default async (t) => {
  await t.goto(VM); t.res.after = await t.check(CHECK);
  const went = await t.click('a[aria-label="src, (Directory)"]', 3000);
  const same = await t.ensure();
  t.res.inAppNav = (await t.evaluate('location.pathname')).endsWith('/src') ? { ...(await t.check(CHECK)), sameDocument: same } : { pass: null, invalid: 'folder did not open', clicked: went };
  const deeper = await t.click('tr.react-directory-row a[aria-label$="(Directory)"]', 3000);
  await t.ensure(); t.res.deeper = deeper ? await t.check(CHECK) : { pass: null, invalid: 'no subfolder' };
  // Back in-app until the repository root (the subfolder may not have added a history entry of its own)
  for (let i = 0; i < 3 && (await t.evaluate('location.pathname')) !== '/violentmonkey/violentmonkey'; i++) await t.back(2500);
  t.res.back = await t.check(CHECK);
  await t.reload(); t.res.reload = await t.check(CHECK);
  // Entry: land on the organisation page and click through to the repository
  await t.goto(ORG, 3000);
  const clicked = await t.click('a[href="/violentmonkey/violentmonkey"]', 4000);
  const same2 = await t.ensure();
  t.res.entry = { ...(await t.check(CHECK)), clicked, sameDocument: same2, injectedOnLanding: t.covers(ORG) };
  await t.goto(GM); t.res.unseen = await t.check(CHECK);
};
