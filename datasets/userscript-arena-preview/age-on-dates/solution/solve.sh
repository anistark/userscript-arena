#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
 "match": [
  "https://en.wikipedia.org/wiki/*"
 ],
 "css": ".age-then { color: #72777d; font-size: 0.85em; }\n",
 "js": "\n(() => {\n  const M = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];\n  const row = (name) => [...document.querySelectorAll('.infobox tr')].find((r) => { const h = r.querySelector('th'); return h && h.textContent.trim() === name; });\n  const NAMES = '(January|February|March|April|May|June|July|August|September|October|November|December)', RE = new RegExp('(?<!\\\\d)(\\\\d{1,2})\\\\s+' + NAMES + ',?\\\\s+(\\\\d{4})(?!\\\\d)|' + NAMES + '\\\\s+(\\\\d{1,2}),\\\\s+(\\\\d{4})(?!\\\\d)', 'g');\n  const num = (m) => m[1] ? +m[3] * 1e4 + (M.indexOf(m[2].toLowerCase()) + 1) * 100 + +m[1] : +m[6] * 1e4 + (M.indexOf(m[4].toLowerCase()) + 1) * 100 + +m[5];\n  const day = (r) => { if (!r) return 0; const iso = r.textContent.match(/(\\d{4})-(\\d\\d)-(\\d\\d)/); if (iso) return +(iso[1] + iso[2] + iso[3]); const m = [...r.textContent.matchAll(RE)][0]; return m ? num(m) : 0; };\n  const born = day(row('Born')), diedRow = row('Died'), died = day(diedRow); if (!born || (diedRow && !died)) return;\n  for (const p of document.querySelectorAll('#mw-content-text p')) {\n    if (p.closest('table, .reflist, .navbox')) continue; const nodes = []; const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT, (n) => n.parentElement.closest('style, script, .reference') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT); let text = '';\n    while (w.nextNode()) { nodes.push([text.length, w.currentNode]); text += w.currentNode.data; }\n    for (const m of [...text.matchAll(RE)].reverse()) { const d = num(m); if (d < born || (died && d > died)) continue; const end = m.index + m[0].length; const [at, node] = nodes.filter((x) => x[0] < end).pop();\n      const s = document.createElement('span'); s.className = 'age-then'; s.textContent = ' (age ' + Math.floor((d - born) / 1e4) + ')'; const rest = node.splitText(end - at); rest.parentNode.insertBefore(s, rest); }\n  }\n})();\n"
}
ANSWER
