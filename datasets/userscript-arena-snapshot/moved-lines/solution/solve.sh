#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://github.com/*"
  ],
  "css": "td.blob-code.moved-line, td.blob-code.moved-line .blob-code-inner { background-color: rgba(130, 80, 223, 0.22) !important; }",
  "js": "(() => {\n  const MIN = 20;\n  const textOf = (td) => (td.querySelector('.blob-code-inner') || td).textContent.replace(/\\n$/, '');\n  const mark = () => {\n    if (!/\\/pull\\/\\d+\\/(files|changes)/.test(location.pathname)) return;\n    const removed = [...document.querySelectorAll('td.blob-code-deletion')], added = [...document.querySelectorAll('td.blob-code-addition')];\n    const from = new Set(removed.map(textOf)), to = new Set(added.map(textOf));\n    const paint = (cells, others) => { for (const td of cells) { const s = textOf(td); const moved = s.trim().length >= MIN && others.has(s); if (td.classList.contains('moved-line') !== moved) td.classList.toggle('moved-line', moved); } };\n    paint(removed, to); paint(added, from);\n  };\n  let timer = 0; const later = () => { if (!timer) timer = setTimeout(() => { timer = 0; mark(); }, 200); };\n  // Files come in while the page is read, and a moved line's other half can be in any of them\n  new MutationObserver(later).observe(document.documentElement, { childList: true, subtree: true });\n  mark();\n})();"
}
ANSWER
