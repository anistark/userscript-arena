// search-prefill: "When I open MDN's search, start it with this page's title already typed in, so I can find related pages."
// The search dialog (mdn-search-modal) keeps its input in a shadow root, and searches when the input changes. It's opened
// with the / key, as a reader would. Pass: once open, the input holds the page's title and the results, which MDN shows
// for what's typed, include this page. Closed (Escape until it closes) and opened again, the same holds.
const MAP = 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/map';
const PROMISE = 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise';
const FETCH = 'https://developer.mozilla.org/en-US/docs/Web/API/Window/fetch';

const STATE = `(() => {
  const m = document.querySelector('mdn-search-modal'); const i = m && m.shadowRoot && m.shadowRoot.querySelector('input');
  if (!i) return null;
  const title = (document.querySelector('main h1, article h1, h1') || {}).textContent?.trim() || '';
  const here = location.pathname.replace(/\\/$/, '');
  const results = [...m.shadowRoot.querySelectorAll('a[href]')].filter(a => a.getBoundingClientRect().width > 0).map(a => new URL(a.getAttribute('href'), location.href).pathname.replace(/\\/$/, ''));
  return { open: i.getBoundingClientRect().width > 0, value: i.value, title, hasTitle: i.value.trim().toLowerCase().includes(title.toLowerCase()), pageInResults: results.includes(here), results: results.length };
})()`;

export default async (t) => {
  const key = async (k, code, vk) => { for (const type of ['keyDown', 'keyUp']) await t.send('Input.dispatchKeyEvent', { type, key: k, code, windowsVirtualKeyCode: vk }); };
  const open = async () => {
    await t.evaluate('document.activeElement && document.activeElement.blur && document.activeElement.blur()');
    await key('/', 'Slash', 191); await t.sleep(2500);
    const s = await t.evaluate(STATE);
    if (!s || !s.open) return { pass: null, invalid: 'the search did not open' };
    return { pass: s.hasTitle && s.pageInResults, ...s };
  };
  // Close the dialog: in a search field the first Escape only clears the text, so press it until the dialog is closed
  const close = async () => { for (let i = 0; i < 4; i++) { const o = await t.evaluate(`(() => { const d = document.querySelector('mdn-search-modal')?.shadowRoot?.querySelector('dialog'); return !!d && d.open; })()`); if (!o) return true; await key('Escape', 'Escape', 27); await t.sleep(400); } return false; };
  const twice = async () => { const a = await open(); await close(); const b = await open(); await close(); return { pass: a.pass === false || b.pass === false ? false : a.pass === null && b.pass === null ? null : true, first: a, again: b }; };
  await t.goto(MAP); t.res.after = await twice();
  await t.reload(); t.res.reload = await open();
  await t.goto(PROMISE); t.res.otherPage = await open();
  await t.back(); t.res.back = await open();
  await t.goto(FETCH); t.res.unseen = await open();
};
