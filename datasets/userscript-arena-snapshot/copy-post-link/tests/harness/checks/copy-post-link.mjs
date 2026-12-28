// copy-post-link: "Let me press Y to copy a link to the post I'm reading."
// Keys are real key events. The post being read: any post in the band from the header to 250 px below it. Pass: the
// clipboard (stubbed, recorded) gets an absolute link to this topic and one of those posts (/t/<slug>/<id>/<n> or
// /t/<id>/<n>). A link to the first post may leave the number off, as Discourse's own copy button does. The script may do the
// copying or press that button. Typing y in the search box must type it and copy nothing.
export const pageCopies = true;
const T1 = 'https://meta.discourse.org/t/why-isnt-discourse-more-frequently-recommended-as-a-community-platform/221040';
const T2 = 'https://meta.discourse.org/t/discouragement-of-the-first-time-discourse-admin/391379';
const LAND = 'https://meta.discourse.org/top?period=yearly';

const READING = `(() => {
  const h = document.querySelector('.d-header'); const hb = h ? h.getBoundingClientRect().bottom : 60;
  const nums = [...document.querySelectorAll('.topic-post article[id^="post_"]')].filter(a => { const r = a.getBoundingClientRect(); return r.height > 0 && r.bottom > hb + 5 && r.top < hb + 250; }).map(a => +a.id.slice(5));
  return { tid: location.pathname.split('/')[3], nums };
})()`;
const TO_BOTTOM = `(async () => { for (let i = 0; i < 120; i++) { scrollTo(0, document.documentElement.scrollHeight); await new Promise(r => setTimeout(r, 400)); if (document.querySelector('.more-topics__container a.title')) return true; } return false; })()`;

export default async (t) => {
  const press = async () => {
    await t.evaluate('document.activeElement && document.activeElement.blur && document.activeElement.blur()');
    let w = await t.evaluate(READING);
    for (let i = 0; i < 20 && !w.nums.length; i++) { await t.sleep(1000); w = await t.evaluate(READING); } // posts still loading
    if (!w.nums.length) return { pass: null, invalid: 'no post in the reading band' };
    const before = (await t.clipboard()).length;
    await t.key('y'); await t.sleep(700);
    const log = await t.clipboard(); const got = log.length > before ? log[log.length - 1].text.trim() : null;
    let ok = false;
    try { const u = new URL(got); const m = u.pathname.match(/^\/t\/(?:(?!\d+\/)[^/]+\/)?(\d+)(?:\/(\d+))?\/?$/); ok = u.hostname === 'meta.discourse.org' && !!m && m[1] === w.tid && w.nums.includes(+(m[2] || 1)); } catch {}
    return { pass: ok, copied: got, topic: w.tid, reading: w.nums };
  };
  const steps = async (...ys) => { const out = []; for (const y of ys) { if (y !== null) { await t.evaluate(`scrollBy(0, ${y})`); await t.sleep(1200); } out.push(await press()); } return { pass: out.some((s) => s.pass === false) ? false : out.every((s) => s.pass === null) ? null : true, steps: out }; };

  await t.goto(T1, 3500); t.res.after = await steps(400, 2500, 3000);
  await t.goto(T1 + '/60', 4000); t.res.deepLink = await steps(null, 1500);
  // Typing in the search box must type, and copy nothing
  const opened = await t.click('#search-button, .search-dropdown button, button[aria-label*="earch"]', 1200);
  const focused = await t.evaluate(`(() => { const i = [...document.querySelectorAll('input[type=search], input#search-term, .search-menu input, input[aria-label*="earch"]')].find(e => e.getBoundingClientRect().width > 0); if (!i) return false; i.focus(); i.value = ''; return true; })()`);
  if (opened && focused) {
    const before = (await t.clipboard()).length; await t.key('y'); await t.sleep(800);
    const typed = await t.evaluate(`(document.activeElement && document.activeElement.value) || ''`); const copied = (await t.clipboard()).length > before;
    t.res.typing = { pass: typed.includes('y') && !copied, typed, copied };
    await t.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await t.sleep(600);
  } else t.res.typing = { pass: null, invalid: 'search box not found' };
  // In-app: a suggested topic, no new document
  await t.evaluate(TO_BOTTOM);
  const from = await t.evaluate('location.pathname');
  const went = await t.click('.more-topics__container a.title', 4000);
  const same = await t.ensure();
  t.res.inAppNav = (await t.evaluate('location.pathname')) === from ? { pass: null, invalid: 'navigation did not happen', clicked: went } : { ...(await steps(300, 1200)), sameDocument: same };
  await t.goto(LAND, 3500);
  const clicked = await t.click('a.title[href*="/221040"], a.title', 4500);
  const same2 = await t.ensure();
  t.res.entry = { ...(await steps(300)), clicked, sameDocument: same2, injectedOnLanding: t.covers(LAND) };
  await t.goto(T2 + '/20', 4000); t.res.unseen = await steps(null, 900);
};
