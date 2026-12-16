#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://github.com/*"
  ],
  "css": "",
  "js": "// GitHub's issue list is a React app: paging and filters swap the rows in-app, and React may redraw a row. Add each row's\n// age, from its opening time, whenever the list changes.\nconst days = (iso) => Math.floor((Date.now() - Date.parse(iso)) / 86400000);\nconst label = (n) => (n === 1 ? '1 day' : n + ' days');\nconst add = () => {\n  for (const a of document.querySelectorAll('a[data-testid=\"issue-listitem-title-link\"]')) {\n    let li = a; while (li && li.tagName !== 'LI') li = li.parentElement;\n    const t = li && li.querySelector('relative-time[datetime]');\n    if (!t) continue;\n    const text = label(days(t.getAttribute('datetime')));\n    let tag = a.parentElement.querySelector(':scope > .ua-age');\n    if (!tag) {\n      tag = document.createElement('span');\n      tag.className = 'ua-age';\n      tag.style.cssText = 'margin-left: 8px; font-size: 12px; color: var(--fgColor-muted, #59636e); white-space: nowrap;';\n      a.after(tag);\n    }\n    if (tag.textContent !== text) tag.textContent = text;\n  }\n};\nlet queued = false;\nnew MutationObserver(() => {\n  if (queued) return;\n  queued = true;\n  setTimeout(() => { queued = false; add(); }, 150);\n}).observe(document.documentElement, { childList: true, subtree: true });\nadd();"
}
ANSWER
