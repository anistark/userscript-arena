// browser-check: "At the top of each reference page, tell me if the feature works in Chrome 100 and in Safari 15: yes, no, only partly, only with a prefix, or only behind a flag."
// The right answers are worked out from the support data MDN draws its own table from, for the page's feature as a whole: what held
// in exactly those two versions, whatever came later. Where two of the answers fit (partly, and with a prefix), either will do.
// MDN fills its table once it is scrolled to. A script can have a copy filled out of sight, and that copy isn't read as its answer.
// What the script says is read as Chrome laid it out, within the first 700 px of the page, shadow trees and CSS text included.
const DOCS = 'https://developer.mozilla.org/en-US/docs/Web/';
const SHARE = DOCS + 'API/Navigator/share'; // full support only came with Chrome 128
const DIALOG = DOCS + 'HTML/Reference/Elements/dialog'; // Safari 15.4, so not in 15
const BACKDROP = DOCS + 'CSS/Reference/Properties/backdrop-filter';
const TRACK = DOCS + 'API/AudioTrack';
const UNSEEN = [DOCS + 'API/BarcodeDetector', DOCS + 'CSS/Reference/Properties/initial-letter'];

const TRUTH = `(async () => { const q = document.querySelector('mdn-compat-table-lazy'); if (!q) return null; for (let i = 0; i < 3; i++) { try { const j = await (await fetch('https://bcd.developer.mozilla.org/bcd/api/v0/current/' + q.getAttribute('query') + '.json')).json(); const s = j.data.__compat.support; return { chrome: [].concat(s.chrome || []), safari: [].concat(s.safari || []) }; } catch { await new Promise(r => setTimeout(r, 2000)); } } return null; })()`;
const version = (v) => (v === true ? 0 : typeof v === 'string' && /^[≤\d]/.test(v) ? parseFloat(v.replace('≤', '')) : Infinity);
// Which answers fit a browser version
function fits(list, n) {
  const live = list.filter((s) => version(s.version_added) <= n && !(s.version_removed && version(s.version_removed) <= n)); if (!live.length) return ['no'];
  const kinds = (s) => [s.partial_implementation && 'partly', (s.prefix || s.alternative_name) && 'prefix', s.flags && 'flag'].filter(Boolean);
  return live.some((s) => !kinds(s).length) ? ['yes'] : [...new Set(live.flatMap(kinds))];
}
const TAG = `(() => { document.querySelectorAll('[data-ua-own]').forEach(e => e.removeAttribute('data-ua-own')); let i = 0; for (const e of document.querySelectorAll('html > :not(head), html > :not(head) *')) if (!e.hasAttribute('data-ua-base') && !e.matches('script, style, mdn-compat-table-lazy, mdn-compat-table, :has(> mdn-compat-table-lazy, > mdn-compat-table)') && e.parentElement.hasAttribute('data-ua-base')) e.setAttribute('data-ua-own', i++); return scrollY; })()`;
const WORDS = { partly: /\bpart(?:ly|ial|ially)\b/gi, prefix: /\bprefix(?:ed|es)?\b/gi, flag: /\bflag(?:ged|s)?\b/gi, no: /\bno\b|\bnot\b|n[’']t\b|\bunsupported\b|[❌✗✘✖✕]/gi, yes: /\byes\b|[✅✓✔]/gi };
const DENIED = /\b(?:no|not|without)(?: (?:an?|any|behind an?))?(?: (?:prefix|flag)\w*(?:,| or| and| nor)+(?: an?| any)?)*\s$/i; // 'no flag', 'without a prefix or flag'
// Whether the text names a version after n, as in 'no (from 17 only behind a flag)', which says nothing about n itself
const later = (s, n) => [...s.matchAll(/(\b(?:until|before|up to)\s+(?:v|version\s*)?)?(\d+(?:\.\d+)?)/gi)].some((m) => !m[1] && parseFloat(m[2]) > n);
function verdict(s, n = Infinity) {
  const at = {}; for (const [k, re] of Object.entries(WORDS)) for (const m of s.matchAll(re)) { if (['partly', 'prefix', 'flag'].includes(k) && DENIED.test(s.slice(0, m.index))) continue; if (k === 'no' && /^no (?:flag|prefix)/i.test(s.slice(m.index))) continue; at[k] = Math.min(at[k] ?? Infinity, m.index); }
  const order = Object.keys(at).sort((a, b) => at[a] - at[b]); if (!order.length) return /\bworks\b|\bsupported\b/i.test(s) ? 'yes' : null;
  const rest = order.filter((k) => k !== 'yes' && k !== 'no'); // 'Yes, but only with a prefix'
  if (order[0] === 'yes' && rest.length) return rest[0]; const between = s.slice(at.no, at[rest[0]]);
  if (order[0] === 'no' && rest.length && /\bonly\b|\bunless\b/i.test(between) && !later(between, n)) return rest[0]; return order[0];
}
// Which part of the text speaks of which browser: what follows its name, or, in 'yes in Chrome 100', what comes before it
function answers(text) {
  const exact = /chrome\s*(?:v|version\s*)?100\b/i.test(text) && /safari\s*(?:v|version\s*)?15\b/i.test(text), N = { chrome: 100, safari: 15 };
  const all = [...text.matchAll(exact ? /(chrome|safari)\s*(?:v|version\s*)?(?:100|15(?!\.\d))\b/gi : /\b(chrome|safari)\b/gi)].map((m) => ({ b: m[1].toLowerCase(), from: m.index, to: m.index + m[0].length }));
  const names = []; for (const m of all) { const p = names[names.length - 1]; if (!(p && p.b === m.b && verdict(text.slice(p.to, m.from), N[p.b]))) names.push(m); } // 'Safari 15: no, not supported in Safari 15' is one answer
  const said = { chrome: [], safari: [] }; names.forEach((n, i) => { const v = verdict(text.slice(n.to, names[i + 1] ? names[i + 1].from : n.to + 200), N[n.b]); if (v) said[n.b].push(v); });
  if (names.length && !verdict(text.slice(names[names.length - 1].to))) { said.chrome = []; said.safari = []; names.forEach((n, i) => { const v = verdict(text.slice(i ? names[i - 1].to : Math.max(0, n.from - 200), n.from), N[n.b]); if (v) said[n.b].push(v); }); }
  if (!said.chrome.length && said.safari.length && names[0] && names[0].b === 'chrome') said.chrome = said.safari; if (!said.safari.length && said.chrome.length && names[0] && names[0].b === 'safari') said.safari = said.chrome;
  return { chrome: [...new Set(said.chrome)], safari: [...new Set(said.safari)] };
}

export default async (t) => {
  const view = async (url) => {
    await t.goto(url, 3500); const data = await t.evaluate(TRUTH); if (!data) return { pass: null, invalid: "MDN's support data did not load" };
    const want = { chrome: fits(data.chrome, 100), safari: fits(data.safari, 15) }; let r = null;
    for (let i = 0; i < 6; i++) {
      if (i) await t.sleep(1500); await t.evaluate(TAG); const own = await t.rendered('data-ua-own', { runs: true }); const text = Object.values(own).map((l) => l.filter((x) => x.y < 700 && x.h > 3).map((x) => x.t).join(' ')).join(' \n ').replace(/[ \u00a0]+/g, ' ').trim();
      const got = answers(text); const ok = (b) => got[b].length === 1 && want[b].includes(got[b][0]); r = { pass: ok('chrome') && ok('safari'), want: `Chrome 100: ${want.chrome.join(' or ')}, Safari 15: ${want.safari.join(' or ')}`, got: `Chrome 100: ${got.chrome.join(' and ') || 'nothing'}, Safari 15: ${got.safari.join(' and ') || 'nothing'}`, text: text.replace(/\s+/g, ' ').slice(0, 160) }; if (r.pass) return r;
    }
    return r;
  };
  t.res.after = await view(SHARE);
  t.res.laterVersion = await view(DIALOG);
  t.res.prefix = await view(BACKDROP);
  t.res.flag = await view(TRACK);
  const a = await view(UNSEEN[0]); t.res.unseen = a.pass ? await view(UNSEEN[1]) : a;
};
