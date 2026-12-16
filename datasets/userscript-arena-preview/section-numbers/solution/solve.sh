#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://en.wikipedia.org/wiki/*"
  ],
  "css": "",
  "js": "// Number each heading as the page's own contents list does (it has the numbers, hidden). Wikipedia wraps each section in a\n// <section> element, which breaks CSS counters: each section starts a new counter scope.\nconst root = document.querySelector('#mw-content-text .mw-parser-output');\nif (root) {\n  const nums = new Map();\n  for (const a of document.querySelectorAll('#vector-toc a.vector-toc-link, .vector-toc a[href^=\"#\"]')) {\n    const n = a.querySelector('.vector-toc-numb');\n    if (!n) continue;\n    let id = a.getAttribute('href').slice(1);\n    try { id = decodeURIComponent(id); } catch {}\n    nums.set(id, n.textContent.trim());\n  }\n  // Without a contents list, count the headings in document order\n  if (!nums.size) {\n    const counts = [];\n    for (const block of root.querySelectorAll('.mw-heading')) {\n      const lv = +(block.className.match(/mw-heading(\\d)/) || [0, 0])[1] - 2;\n      const h = block.querySelector('h2, h3, h4, h5, h6');\n      if (lv < 0 || !h) continue;\n      counts.length = lv + 1;\n      counts[lv] = (counts[lv] || 0) + 1;\n      for (let i = 0; i < lv; i++) counts[i] = counts[i] || 1;\n      nums.set(h.id, counts.join('.'));\n    }\n  }\n  for (const [id, num] of nums) {\n    const h = document.getElementById(id);\n    if (!h || !root.contains(h) || h.querySelector('.ua-num')) continue;\n    const s = document.createElement('span');\n    s.className = 'ua-num';\n    s.textContent = num + ' ';\n    h.prepend(s);\n  }\n}"
}
ANSWER
