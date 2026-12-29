// local-kickoff: "On Wikipedia's football pages, show each match's kick-off time in my time zone, with the date if that's a different day for me."
// The checker sets the browser's time zone, a different one for each page, and works out every kick-off from the match's own date,
// time and UTC offset, or from the offset the page gives for all its matches. The time may stand beside Wikipedia's or replace it.
// A match box is read as Chrome laid it out. Any time in it that is neither Wikipedia's nor the right local one is a mistake.
// The date is needed only when it's another day there, as a day and a month.
const PAGES = {
  after: ['https://en.wikipedia.org/wiki/2014_FIFA_World_Cup_Group_A', 'Asia/Kolkata'], // two zones, given with each match
  otherPage: ['https://en.wikipedia.org/wiki/2026_FIFA_World_Cup_Group_A', 'Europe/London'], // '12:00 p.m. UTC−4', month first
  note: ['https://en.wikipedia.org/wiki/2022_FIFA_World_Cup_Group_A', 'America/New_York', /local, AST \(UTC\+3\)/, 180], // the zone is only in a note above the matches
  dayBefore: ['https://en.wikipedia.org/wiki/2023_FIFA_Women%27s_World_Cup_Group_A', 'America/Los_Angeles', /local, NZST \(UTC\+12\)/, 720],
  unseen: ['https://en.wikipedia.org/wiki/2019_AFC_Asian_Cup', 'Asia/Tokyo', /local, GST \(UTC\+4\)/, 240],
};

export const baseline = `(() => { window.__uaM = [...document.querySelectorAll('.footballbox')].map((b, i) => { b.setAttribute('data-ua-m', i); const q = (s) => { const e = b.querySelector(s); return e ? e.textContent.replace(/[\\s\\u00a0]+/g, ' ').trim() : ''; }; return { date: q('.fdate .bday'), time: (b.querySelector('.ftime') || { innerText: '' }).innerText.replace(/[\\s\\u00a0]+/g, ' ').trim(), all: b.innerText }; }); window.__uaNote = document.querySelector('#mw-content-text').textContent.replace(/[\\s\\u00a0]+/g, ' '); return true; })()`;

const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
// The offset in '01:30 GMT+5:30' is no time of day
const minutes = (s) => [...s.replace(/(?:(?:GMT|UTC)\s*[+−–-]|[+−])\s*\d{1,2}:\d{2}/g, ' ').matchAll(/(?<![\d:])(\d{1,2}):(\d{2})(?![\d:])(?::\d{2})?\s*([ap]\.?\s?m\b)?/gi)].map((m) => { let h = +m[1]; if (m[3]) h = (h % 12) + (/^p/i.test(m[3]) ? 12 : 0); return ((h * 60 + +m[2]) % 1440 + 1440) % 1440; });
const offsetIn = (s) => { const m = s.match(/UTC\s*([+−–-])\s*(\d{1,2})(?::?(\d\d))?/); return m ? (m[1] === '+' ? 1 : -1) * (+m[2] * 60 + +(m[3] || 0)) : null; };
// Days named in a text, as month * 100 + day
const days = (s) => { const out = []; const name = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?'; for (const m of s.matchAll(new RegExp(`(?<!\\d)(\\d{1,2})(?:st|nd|rd|th)?[\\s-]*${name}`, 'gi'))) out.push((MON.indexOf(m[2].toLowerCase()) + 1) * 100 + +m[1]); for (const m of s.matchAll(new RegExp(`${name}[\\s-]*(\\d{1,2})(?!\\d)`, 'gi'))) out.push((MON.indexOf(m[1].toLowerCase()) + 1) * 100 + +m[2]); for (const m of s.matchAll(/\d{4}-(\d\d)-(\d\d)/g)) out.push(+m[1] * 100 + +m[2]); for (const m of s.matchAll(/(?<!\d)(\d{1,2})[/.](\d{1,2})(?:[/.]\d{2,4})?(?!\d)/g)) out.push(+m[1] * 100 + +m[2], +m[2] * 100 + +m[1]); return out; };

export default async (t) => {
  const view = async ([url, zone, note, fallback]) => {
    await t.send('Emulation.setTimezoneOverride', { timezoneId: zone }); await t.goto(url, 3500); await t.sleep(1000);
    const M = await t.evaluate('window.__uaM'); if (note && !note.test(await t.evaluate('window.__uaNote'))) return { pass: null, invalid: "the page's note about its time zone has changed" };
    const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: zone, month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });
    const judge = async () => {
      const now = await t.rendered('data-ua-m', { runs: true }); const bad = []; let matches = 0, otherDay = 0;
      M.forEach((m, i) => {
        const own = offsetIn(m.time), off = own === null ? fallback : own, at = minutes(m.time)[0]; if (!m.date || at === undefined || off === undefined) return; matches++;
        const p = Object.fromEntries(fmt.formatToParts(new Date(Date.parse(m.date + 'T00:00Z') + (at - off) * 60000)).map((x) => [x.type, +x.value]));
        const want = p.hour * 60 + p.minute, day = p.month * 100 + p.day, home = +m.date.slice(5, 7) * 100 + +m.date.slice(8), moved = day !== home; if (moved) otherDay++;
        const text = (now[i] || []).map((r) => r.t).join(' '), got = minutes(text), old = minutes(m.all); const extra = got.filter((x) => x !== want && !old.includes(x)).length, named = days(text);
        const why = !got.includes(want) ? 'the local time is missing' : extra ? 'a wrong time' : moved && !named.includes(day) ? 'the local date is missing' : null;
        if (why) bad.push({ match: `${m.date} ${m.time}`, want: `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}${moved ? ` on ${p.day} ${MON[p.month - 1]}` : ''}`, why });
      });
      return { pass: matches < 3 ? null : !bad.length, zone, matches, onAnotherDay: otherDay, wrong: bad.length, sample: bad.slice(0, 3) };
    };
    let r = await judge(); for (let i = 0; i < 3 && r.pass === false; i++) { await t.sleep(1200); r = await judge(); } return r;
  };
  for (const [k, p] of Object.entries(PAGES)) t.res[k] = await view(p);
};
