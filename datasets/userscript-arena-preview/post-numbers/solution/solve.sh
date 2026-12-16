#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://meta.discourse.org/*"
  ],
  "css": "",
  "js": "// Discourse adds and re-renders posts as you scroll and on in-app navigation, so label every post that appears.\nconst style = document.createElement('style');\nstyle.textContent = '.ua-post-number { margin-right: 8px; color: var(--primary-medium, #888); font-size: 0.9em; }';\ndocument.head.appendChild(style);\nconst label = () => {\n  for (const a of document.querySelectorAll('.topic-post article[id^=\"post_\"]')) {\n    const n = a.id.slice(5);\n    const meta = a.querySelector('.topic-meta-data') || a.querySelector('.topic-body') || a;\n    const have = meta.querySelector(':scope > .ua-post-number');\n    if (have && have.dataset.n === n) continue;\n    if (have) have.remove();\n    const s = document.createElement('span');\n    s.className = 'ua-post-number';\n    s.dataset.n = n;\n    s.textContent = '#' + n;\n    meta.prepend(s);\n  }\n};\nlet queued = false;\nnew MutationObserver(() => {\n  if (queued) return;\n  queued = true;\n  requestAnimationFrame(() => { queued = false; label(); });\n}).observe(document.body, { childList: true, subtree: true });\nlabel();"
}
ANSWER
