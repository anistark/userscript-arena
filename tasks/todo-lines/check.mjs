// todo-lines: "In GitHub's code view, highlight the lines that contain TODO or FIXME."
// Long files are drawn a window at a time: GitHub renders a few hundred of their lines and swaps them as you scroll.
// The check reads the file's raw text to find its TODO and FIXME lines, and visits each one and a stretch after it. A line's
// look is the background of the line and the row it sits in (the line, and its parents up to the code area). Pass, at every
// scroll step: every rendered line with TODO or FIXME (as words) looks different from the ordinary lines, and no ordinary
// line does.
const SERVER = 'https://github.com/golang/go/blob/master/src/net/http/server.go'; // 4,574 lines
const TRANSPORT = 'https://github.com/golang/go/blob/master/src/net/http/transport.go';
const VM = 'https://github.com/violentmonkey/violentmonkey/blob/master/src/background/utils/requests.js';

const CHECK = `(async () => {
  for (let i = 0; i < 30 && !document.querySelector('[id^="LC"]'); i++) await new Promise(r => setTimeout(r, 500));
  await new Promise(r => setTimeout(r, 700));
  const lines = [...document.querySelectorAll('[id^="LC"]')].filter(l => { const r = l.getBoundingClientRect(); return r.height > 0 && r.bottom > 0 && r.top < innerHeight; });
  if (!lines.length) return { pass: null, invalid: 'no code lines on screen' };
  // A line's look: backgrounds (and box shadows, outlines) from the line up to its row's container, nearest first
  const look = (l) => { const out = []; let e = l; for (let i = 0; i < 4 && e; i++, e = e.parentElement) { const s = getComputedStyle(e); out.push(s.backgroundColor + '|' + s.backgroundImage + '|' + s.boxShadow + '|' + s.outlineStyle + s.outlineColor + '|' + s.borderLeftColor + s.borderLeftWidth); } return out.join('#'); };
  const todo = (l) => /\\b(TODO|FIXME)\\b/.test(l.textContent);
  const plain = lines.filter(l => !todo(l)), marked = lines.filter(todo);
  const counts = {}; for (const l of plain) { const k = look(l); counts[k] = (counts[k] || 0) + 1; }
  const usual = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];
  const missed = marked.filter(l => look(l) === usual).map(l => l.id), wrong = plain.filter(l => look(l) !== usual).map(l => l.id);
  return { pass: !!usual && missed.length === 0 && wrong.length === 0, lines: lines.length, todo: marked.length, missed: missed.slice(0, 4), wrong: wrong.slice(0, 4) };
})()`;

// The file's TODO and FIXME line numbers, from its raw text (raw.githubusercontent.com allows the page to read it)
const TODOS = `(async () => {
  const m = location.pathname.match(/^\\/([^/]+)\\/([^/]+)\\/blob\\/(.+)$/); if (!m) return [];
  const text = await fetch('https://raw.githubusercontent.com/' + m[1] + '/' + m[2] + '/' + m[3]).then(r => r.text());
  return text.split('\\n').map((l, i) => /\\b(TODO|FIXME)\\b/.test(l) ? i + 1 : 0).filter(Boolean);
})()`;
// Scroll so that line n sits mid-screen (lines below the drawn window aren't in the page yet, so place it by line height)
const TO_LINE = (n) => `(async () => {
  const any = document.querySelector('[id^="LC"]'); const first = document.getElementById('LC1') || any; if (!first) return false;
  const lh = any.getBoundingClientRect().height || 20; const top0 = document.getElementById('LC1') ? document.getElementById('LC1').getBoundingClientRect().top + scrollY : null;
  const known = document.getElementById('LC' + ${n}); if (known) { known.scrollIntoView({ block: 'center' }); return true; }
  const ref = [...document.querySelectorAll('[id^="LC"]')][0]; const refN = +ref.id.slice(2); const refTop = ref.getBoundingClientRect().top + scrollY;
  scrollTo(0, refTop + (${n} - refN) * lh - innerHeight / 2); await new Promise(r => setTimeout(r, 900));
  const l = document.getElementById('LC' + ${n}); if (l) l.scrollIntoView({ block: 'center' }); return !!l;
})()`;

export default async (t) => {
  // Visit each TODO line, and an ordinary stretch between them, checking all drawn lines each time
  const tour = async (max = 6) => {
    let todos = []; try { todos = await t.evaluate(TODOS); } catch {}
    if (!todos.length) return { pass: null, invalid: 'no TODO lines in this file' };
    const stops = []; for (const n of todos.slice(0, max)) stops.push(n, n + 60);
    const out = [];
    for (const n of stops) { await t.evaluate(TO_LINE(n)); await t.sleep(900); out.push({ line: n, ...(await t.check(CHECK)) }); }
    const all = out.filter((c) => c.pass !== null);
    return { pass: all.length && all.some((c) => c.todo > 0) ? all.every((c) => c.pass) : null, stops: all.length, failed: all.filter((c) => !c.pass).slice(0, 2) };
  };
  await t.goto(SERVER, 4500); t.res.after = await tour();
  await t.reload(4500); t.res.reload = await tour(2);
  await t.goto(TRANSPORT, 4500); t.res.otherPage = await tour();
  await t.goto(VM, 4000); t.res.unseen = await tour(); // a file in another repository
};
