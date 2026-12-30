// age-on-dates: "In a biography, after each full date in the text, show how old the person was that day. Skip dates before their birth or after their death."
// The dates are found in each paragraph's own text, before the script runs. Afterwards the paragraph is read as Chrome laid it out,
// so an age drawn with CSS counts, and whatever stands between the date and the words that followed it is what the script added.
// Its first number must be the age. A reference mark or a comma right after the date may come first.
// Where the article itself gives the age right after the date ('On November 18, 2010, aged 80'), the script may leave it at that.
// Not judged: dates outside the paragraphs, ranges of days, and the days of birth and death themselves.
const TURING = 'https://en.wikipedia.org/wiki/Alan_Turing'; // dates before his birth and long after his death
const JOBS = 'https://en.wikipedia.org/wiki/Steve_Jobs'; // month first
const PAUL = 'https://en.wikipedia.org/wiki/Paul_McCartney'; // alive
const FILM = 'https://en.wikipedia.org/wiki/Titanic_(1997_film)'; // not a biography, though its release dates are tagged like birthdays
const ARMSTRONG = 'https://en.wikipedia.org/wiki/Neil_Armstrong';

export const baseline = `(() => { window.__uaP = {}; let i = 0; for (const p of document.querySelectorAll('#mw-content-text .mw-parser-output p')) { if (p.closest('table, .infobox, .navbox, figure, .reflist, .references') || p.getBoundingClientRect().height < 3) continue; p.setAttribute('data-ua-p', i); window.__uaP[i++] = p.innerText; } return true; })()`;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DATE = new RegExp(`(?<!\\d)(\\d{1,2}) (${MONTHS.join('|')}),? (\\d{4})(?!\\d)|(${MONTHS.join('|')}) (\\d{1,2}), (\\d{4})(?!\\d)`, 'g');
const flat = (s) => s.replace(/[\s\u00a0\u200b\u2060\ufeff]+/g, ' ');
const tight = (s) => s.replace(/[\s\u00a0\u200b\u2060\ufeff]+/g, '');
const datesIn = (s) => [...s.matchAll(DATE)].map((m) => {
  const [y, mo, d] = m[1] ? [+m[3], MONTHS.indexOf(m[2]) + 1, +m[1]] : [+m[6], MONTHS.indexOf(m[4]) + 1, +m[5]];
  const before = s.slice(0, m.index);
  return { text: m[0], key: y * 10000 + mo * 100 + d, end: tight(before + m[0]).length, range: /\d\s?([–—-]|and|or|to|\/)\s?$/.test(before) };
});
const count = (s, x) => s.split(x).length - 1;
const nth = (s, x, n) => { let i = -1; for (let k = 0; k <= n; k++) { i = s.indexOf(x, i + 1); if (i < 0) return -1; } return i; };

// What the script put after a date: up to the words that followed it before
function added(was, now, d, next) {
  const t = tight(d.text), at = nth(now, t, count(was.slice(0, d.end), t) - 1); if (at < 0) return null;
  const tail = was.slice(d.end, next), spots = [0]; let m = 0;
  for (;;) { const r = tail.slice(m).match(/^(\[[^\]]{1,20}\]|,)/); if (!r) break; m += r[0].length; spots.push(m); }
  let shift = 0;
  for (const s of spots) {
    const pos = at + t.length + s + shift, rest = tail.slice(s, s + 8);
    if (!rest) { const x = now.slice(pos, pos + 60); if (x) return x; continue; }
    for (let i = 0; i <= 60; i++) if (now.startsWith(rest, pos + i)) { if (i > 0) return now.slice(pos, pos + i); break; }
  }
  return '';
}

// The age the article itself gives right after a date, if any
const given = (was, d) => { const m = was.slice(d.end).match(/^(?:\[[^\]]{1,20}\]|[,(])*(?:at(?:the)?)?aged?(?:of)?(\d{1,3})(?!\d)/i); return m ? +m[1] : null; };

export default async (t) => {
  const view = async (url, born, died) => {
    await t.goto(url, 3500); await t.sleep(1200);
    const was = await t.evaluate('window.__uaP');
    const judge = async () => {
      const now = await t.rendered('data-ua-p'); const bad = []; let ages = 0, none = 0;
      for (const [i, raw] of Object.entries(was)) {
        const w = tight(raw), n = tight(now[i] || ''), l = datesIn(flat(raw));
        l.forEach((d, k) => {
          if (d.range || d.key === born || d.key === died) return;
          const got = added(w, n, d, l[k + 1] ? l[k + 1].end : undefined), first = got && got.match(/\d+/);
          const want = !born || d.key < born || (died && d.key > died) ? null : Math.floor((d.key - born) / 10000);
          if (want === null) none++; else ages++;
          if (got === '' && want !== null && given(w, d) === want) return;
          if (got === null || (want === null ? !!first : !first || +first[0] !== want)) bad.push({ date: d.text, want: want === null ? 'no age' : want, got: got === null ? 'the date is gone' : got.slice(0, 30) || 'nothing' });
        });
      }
      return { pass: ages + none < 3 ? null : !bad.length, datesInLife: ages, otherDates: none, wrong: bad.length, sample: bad.slice(0, 3) };
    };
    let r = await judge(); for (let i = 0; i < 3 && r.pass === false; i++) { await t.sleep(1200); r = await judge(); } return r;
  };
  t.res.after = await view(TURING, 19120623, 19540607);
  t.res.otherPage = await view(JOBS, 19550224, 20111005);
  t.res.living = await view(PAUL, 19420618, 0);
  t.res.notAPerson = await view(FILM, 0, 0);
  t.res.unseen = await view(ARMSTRONG, 19300805, 20120825);
};
