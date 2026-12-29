#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
 "match": [
  "https://en.wikipedia.org/wiki/*"
 ],
 "css": ".my-kickoff { font-weight: bold; }\n",
 "js": "\n(() => {\n  const OFF = /UTC\\s*([+−–-])\\s*(\\d{1,2})(?::?(\\d\\d))?/, mins = (m) => (m[1] === '+' ? 1 : -1) * (+m[2] * 60 + +(m[3] || 0));\n  const note = [...document.querySelectorAll('#mw-content-text p, #mw-content-text li, #mw-content-text i, #mw-content-text div.hatnote')].map((e) => e.textContent).find((s) => /all times/i.test(s) && OFF.test(s)); const usual = note ? mins(note.match(OFF)) : null;\n  for (const box of document.querySelectorAll('.footballbox')) {\n    const cell = box.querySelector('.ftime'), iso = box.querySelector('.fdate .bday'); if (!cell || !iso) continue; const s = cell.textContent.replace(/\\s+/g, ' ');\n    const m = s.match(/(\\d{1,2}):(\\d\\d)\\s*([ap]\\.?m\\b\\.?)?/i); if (!m) continue; const own = s.match(OFF), off = own ? mins(own) : usual; if (off === null) continue;\n    let h = +m[1]; if (m[3]) h = h % 12 + (/^p/i.test(m[3]) ? 12 : 0); const [y, mo, d] = iso.textContent.split('-').map(Number), when = new Date(Date.UTC(y, mo - 1, d, h, +m[2]) - off * 60000);\n    const pad = (n) => String(n).padStart(2, '0'), moved = when.getDate() !== d; const e = document.createElement('div'); e.className = 'my-kickoff';\n    e.textContent = pad(when.getHours()) + ':' + pad(when.getMinutes()) + ' my time' + (moved ? ', ' + when.getDate() + ' ' + when.toLocaleDateString('en-GB', { month: 'long' }) : ''); cell.after(e);\n  }\n})();\n"
}
ANSWER
