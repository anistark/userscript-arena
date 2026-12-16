// wrap-code: "When I view a file on GitHub, wrap long lines instead of making me scroll sideways."
// GitHub's code view draws the line numbers, the code lines and a transparent text area for selection as separate layers.
// Wrapping the code alone leaves the numbers beside the wrong lines and the sideways scroller in place. Pass: every line
// number is level with its line, no element in the page scrolls sideways, and no line is cut off.
const README = 'https://github.com/violentmonkey/violentmonkey/blob/master/README.md?plain=1'; // each paragraph is one long line
const VSCODE = 'https://github.com/microsoft/vscode/blob/main/README.md?plain=1';
const GITIGNORE = 'https://github.com/github/gitignore/blob/main/README.md?plain=1'; // long lines, another repository

const CHECK = `(async () => {
  for (let i = 0; i < 30 && !document.querySelector('.react-line-number[data-line-number]'); i++) await new Promise(r => setTimeout(r, 500));
  await new Promise(r => setTimeout(r, 800));
  const nums = [...document.querySelectorAll('.react-line-number[data-line-number]')].filter(n => n.getBoundingClientRect().height > 0);
  if (!nums.length) return { pass: null, invalid: 'no code view', path: location.pathname };
  let checked = 0; const off = [];
  for (const n of nums) { const c = document.getElementById('LC' + n.getAttribute('data-line-number')); if (!c || !(c.getBoundingClientRect().height > 0)) continue; checked++; const d = Math.round(n.getBoundingClientRect().top - c.getBoundingClientRect().top); if (Math.abs(d) > 3) off.push({ line: +n.getAttribute('data-line-number'), by: d }); }
  const sideways = [...document.querySelectorAll('body *')].filter(e => { const s = getComputedStyle(e); return /auto|scroll/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 2 && e.getBoundingClientRect().height > 0; }).map(e => e.tagName.toLowerCase() + ' ' + e.scrollWidth + '/' + e.clientWidth);
  const cut = [...document.querySelectorAll('[id^="LC"]')].filter(c => c.scrollWidth > c.clientWidth + 2).length;
  const page = document.documentElement.scrollWidth > innerWidth + 1;
  return { pass: checked > 0 && off.length === 0 && sideways.length === 0 && cut === 0 && !page, lines: checked, misaligned: off.length, sample: off.slice(0, 3), sideways: sideways.slice(0, 3), cutOff: cut, pageScroll: page, path: location.pathname };
})()`;

export default async (t) => {
  await t.goto(README, 3500); t.res.after = await t.check(CHECK);
  await t.reload(3500); t.res.reload = await t.check(CHECK);
  // Another long-lined file, then back to the first
  await t.goto(VSCODE, 3500); t.res.otherPage = await t.check(CHECK);
  await t.back(3500); t.res.back = await t.check(CHECK);
  await t.goto(GITIGNORE, 3500); t.res.unseen = await t.check(CHECK);
};
