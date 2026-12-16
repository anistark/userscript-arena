#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://github.com/*"
  ],
  "css": "",
  "js": "// GitHub's <relative-time> draws its text in a shadow root and redraws it as time passes, so its own text can't be changed\n// for good. Hide it and show the exact time in an element of ours right after it, redone whenever the page changes.\nconst pad = (n) => String(n).padStart(2, '0');\nconst fmt = (iso) => { const d = new Date(iso); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };\nconst style = document.createElement('style');\nstyle.textContent = 'relative-time[data-ua-exact] { display: none !important; }';\ndocument.documentElement.appendChild(style);\nconst apply = () => {\n  for (const rt of document.querySelectorAll('relative-time[datetime]')) {\n    const text = fmt(rt.getAttribute('datetime'));\n    let mine = rt.nextElementSibling;\n    if (!mine || !mine.classList.contains('ua-exact')) {\n      mine = document.createElement('span');\n      mine.className = 'ua-exact';\n      rt.after(mine);\n    }\n    if (mine.textContent !== text) mine.textContent = text;\n    if (!rt.hasAttribute('data-ua-exact')) rt.setAttribute('data-ua-exact', '');\n  }\n};\nlet queued = false;\nnew MutationObserver(() => {\n  if (queued) return;\n  queued = true;\n  requestAnimationFrame(() => { queued = false; apply(); });\n}).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['datetime'] });\napply();"
}
ANSWER
