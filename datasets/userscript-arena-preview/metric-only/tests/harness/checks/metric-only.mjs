// metric-only: "Show measurements in metric only, so '363 ft (110.6 m)' becomes '110.6 m'."
// Read block by block. A measurement counts when it is written as one quantity with the other in brackets right after it, one of
// them metric and one not. Each must come out as its metric half alone, in either order, and every other word must stay, money
// with its worth today in brackets included. A block that also has a measurement in another form ('100-foot-long (30 m)',
// a mile figure with no metric beside it) could be put right in more than one way, so it isn't judged.
const SATURN = 'https://en.wikipedia.org/wiki/Saturn_V'; // metric first
const CANYON = 'https://en.wikipedia.org/wiki/Grand_Canyon'; // metric second
const HOOVER = 'https://en.wikipedia.org/wiki/Hoover_Dam'; // acre-feet, cubic yards, cubic feet per second

export const baseline = String.raw`(() => {
  const NUM = '[−-]?\\d[\\d,]*(?:\\.\\d+)?', QTY = NUM + '(?:(?:\\s?[–×-]\\s?|\\s(?:to|and|by)\\s)' + NUM + ')?';
  const IMP = 'cu ft/s|cu ft|cu yd|cu mi|cu in|sq mi|sq ft|sq yd|sq in|cubic (?:feet|foot|yards?|miles?|inches|inch)|square (?:miles?|feet|foot|yards?|inches|inch)|acre[⋅-](?:ft|feet|foot)|U\\.?S\\.? gal(?:lons?)?|US gal(?:lons?)?|imp gal|gallons?|gal|feet|foot|ft/s|ft|inches|inch|in|nautical miles?|nmi|miles per hour|miles?|mph|mi|yards?|yd|pounds?|lbf|lbs?|psi|°F|degrees Fahrenheit|acres?|hp|horsepower|knots?|short tons?|long tons?|ounces?|oz';
  const MET = '(?:k|c|m)?m(?:2|3|²|³)?/s|km/h|km(?:2|3|²|³)?|cm(?:2|3|²|³)?|mm(?:2|²)?|m(?:2|3|²|³)?|(?:kilo|centi|milli)?met(?:re|er)s?|(?:square|cubic) (?:kilo|centi)?met(?:re|er)s?|kilograms?|kg|metric tons?|tonnes?|t|g|MN|kN|N|kPa|MPa|°C|hectares?|ha|litres?|liters?|ML|L|kW|MW';
  const FT_IN = NUM + '\\s?(?:ft|feet)\\s' + NUM + '\\s?(?:in|inches)';
  const imp = '(?:' + FT_IN + '|' + QTY + '[\\s-]?(?:' + IMP + '))', met = '(?:' + QTY + '[\\s-]?(?:' + MET + '))', END = '(?![\\w⋅/²³])';
  const PAIR = new RegExp('(?<![\\w.,$£€−–-])(' + imp + '|' + met + ')' + END + '\\s?\\(((?:' + imp + '|' + met + ')' + END + '(?:[;,]\\s(?:' + imp + '|' + met + ')' + END + ')*)\\)', 'g');
  const isMet = new RegExp('^' + met + '$'), isImp = new RegExp('^' + imp + '$'), LEFT = new RegExp('\\d[\\s-]*(?:' + IMP.replace('|in|', '|') + ')(?![A-Za-z])|\\b(?:feet|miles|pounds|inches|yards|gallons)\\b');
  // A metric figure still in brackets: a measurement written in a form the pattern above doesn't know
  const STILL = new RegExp('\\([^()]*' + met + END + '[^()]*\\)');
  const flat = (s) => s.replace(/[\u00a0\u202f\u2009]/g, ' ').replace(/\s+/g, ' ').trim();
  const want = (s) => { let pairs = 0, unsure = false; const out = s.replace(PAIR, (all, a, b) => { const parts = b.split(/[;,]\s/), m = parts.filter(p => isMet.test(p) && !isImp.test(p)); const aMet = isMet.test(a) && !isImp.test(a);
    if (aMet && m.length === 0) { pairs++; return a; } if (!aMet && m.length === 1) { pairs++; return m[0]; } unsure = true; return all; }); return { out, pairs, unsure: unsure || LEFT.test(out) || STILL.test(out) }; };
  const SEL = 'p, li, td, th, dd, dt, figcaption, blockquote, caption';
  const blocks = [...document.querySelectorAll('#mw-content-text .mw-parser-output')][0]; const list = [];
  for (const e of blocks.querySelectorAll(SEL)) { if (e.querySelector(SEL + ', table') || e.closest('.reflist, .references, .navbox, .refbegin, .metadata, style, .toc, math')) continue; const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue; const s = flat(e.innerText); if (!s) continue; e.setAttribute('data-ua-b', list.length); list.push({ was: s, ...want(s) }); }
  window.__uaB = list; return true; })()`;

const CHECK = String.raw`(() => { const L = window.__uaB; if (!L) return { pass: null, invalid: 'no baseline for this page' };
  // Spaces are left out of the comparison: taking a bracket away may leave one behind
  const bare = (s) => s.replace(/[\s\u00a0\u202f\u2009]+/g, ''); let pairs = 0, left = 0, blocks = 0, skipped = 0, changed = 0; const bad = [];
  L.forEach((b, i) => { if (b.unsure) { skipped++; return; } const e = document.querySelector('[data-ua-b="' + i + '"]'); const got = e ? bare(e.innerText) : ''; blocks++; pairs += b.pairs; if (got === bare(b.out)) return; if (b.pairs) left++; else changed++; let k = 0; const w = bare(b.out); while (k < w.length && w[k] === got[k]) k++; bad.push({ got: got.slice(Math.max(0, k - 14), k + 26), want: w.slice(Math.max(0, k - 14), k + 26) }); });
  return { pass: pairs < 5 ? null : bad.length === 0, measurements: pairs, blocks, blocksWithMeasurementsWrong: left, otherBlocksChanged: changed, notJudged: skipped, sample: bad.slice(0, 4) }; })()`;

export default async (t) => {
  await t.goto(SATURN, 3000); t.res.after = await t.check(CHECK);
  await t.reload(3000); t.res.reload = await t.check(CHECK);
  await t.goto(CANYON, 3000); t.res.otherPage = await t.check(CHECK);
  await t.back(3000); t.res.back = await t.check(CHECK);
  await t.goto(HOOVER, 3000); t.res.unseen = await t.check(CHECK);
};
