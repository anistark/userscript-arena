#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://meta.discourse.org/*"
  ],
  "css": "",
  "js": "// Discourse rewrites the short date in each .relative-date on a timer and re-renders list rows, so keep the exact time in an\n// element of our own next to it, hide the original, and redo it whenever the page changes.\nconst pad = (n) => String(n).padStart(2, '0');\nconst fmt = (ms) => { const d = new Date(ms); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };\nconst apply = () => {\n  for (const span of document.querySelectorAll('.topic-list td.activity .relative-date[data-time]')) {\n    const text = fmt(+span.dataset.time);\n    let mine = span.nextElementSibling;\n    if (!mine || !mine.classList.contains('ua-exact')) {\n      mine = document.createElement('span');\n      mine.className = 'ua-exact';\n      span.after(mine);\n    }\n    if (mine.textContent !== text) mine.textContent = text;\n    if (span.style.display !== 'none') span.style.display = 'none';\n  }\n};\nlet queued = false;\nnew MutationObserver(() => {\n  if (queued) return;\n  queued = true;\n  requestAnimationFrame(() => { queued = false; apply(); });\n}).observe(document.body, { childList: true, subtree: true, characterData: true });\napply();"
}
ANSWER
