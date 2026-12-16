// copy-repo-name: "Add a small button next to the repository's name at the top of its pages that copies the name as owner/repo."
// The button: a new clickable element within 250 px of the repository name link in the page header, preferring one
// labelled copy/clipboard. Clicked with a real mouse click. Pass: the clipboard (stubbed, recorded) gets exactly owner/repo.
const VM = 'https://github.com/violentmonkey/violentmonkey';
const ISSUE = 'https://github.com/violentmonkey/violentmonkey/issues/1934';
const GM = 'https://github.com/greasemonkey/greasemonkey';

const FIND = `(async () => {
  for (let i = 0; i < 20 && !document.querySelector('#repository-container-header, [data-testid="repository-header"]'); i++) await new Promise(r => setTimeout(r, 500));
  const [owner, repo] = location.pathname.split('/').slice(1, 3);
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  const name = [...document.querySelectorAll('a[href="/' + owner + '/' + repo + '"], a[href="https://github.com/' + owner + '/' + repo + '"]')].filter(vis).sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0];
  if (!name) return { invalid: 'no repository name on the page' };
  const nr = name.getBoundingClientRect();
  const near = (r) => r.right > nr.left - 250 && r.left < nr.right + 250 && r.bottom > nr.top - 250 && r.top < nr.bottom + 250;
  const label = (e) => [e.textContent, e.getAttribute('title'), e.getAttribute('aria-label')].join(' ');
  // After in-app navigation GitHub re-renders its own links, which are new too: a link that goes somewhere counts only if it says copy
  const goes = (e) => { const a = e.closest('a[href]'); return !!a && !/^(#|javascript:)/.test(a.getAttribute('href')) && !/copy|clipboard/i.test(label(e)); };
  const fresh = [...document.querySelectorAll('body *')].filter(e => !e.hasAttribute('data-ua-base') && (e.matches('button, a, [role=button]') || getComputedStyle(e).cursor === 'pointer') && vis(e) && near(e.getBoundingClientRect()) && !goes(e));
  fresh.sort((a, b) => (/copy|clipboard/i.test(label(b)) - /copy|clipboard/i.test(label(a))) || (Math.hypot(a.getBoundingClientRect().left - nr.right, a.getBoundingClientRect().top - nr.top) - Math.hypot(b.getBoundingClientRect().left - nr.right, b.getBoundingClientRect().top - nr.top)));
  const b = fresh[0]; if (!b) return { want: owner + '/' + repo, button: null };
  const r = b.getBoundingClientRect();
  return { want: owner + '/' + repo, button: { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), label: label(b).trim().slice(0, 30) } };
})()`;

export default async (t) => {
  const copy = async () => {
    await t.evaluate('scrollTo(0, 0)');
    const f = await t.evaluate(FIND);
    if (f.invalid) return { pass: null, ...f };
    if (!f.button) return { pass: false, want: f.want, why: 'no new clickable element near the repository name' };
    const before = (await t.clipboard()).length;
    await t.clickAt(f.button.x, f.button.y); await t.sleep(700);
    const log = await t.clipboard(); const got = log.length > before ? log[log.length - 1].text : null;
    return { pass: (got || '').trim() === f.want, got, want: f.want, button: f.button.label };
  };
  await t.goto(VM); t.res.after = await copy();
  const went = await t.click('a[aria-label="src, (Directory)"]', 3000);
  await t.ensure();
  t.res.inAppNav = (await t.evaluate('location.pathname')).endsWith('/src') ? await copy() : { pass: null, invalid: 'folder did not open', clicked: went };
  await t.reload(); t.res.reload = await copy();
  await t.goto(ISSUE, 3500); t.res.issue = await copy();
  await t.goto(GM); t.res.unseen = await copy();
};
