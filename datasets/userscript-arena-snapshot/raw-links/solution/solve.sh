#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://github.com/*"
  ],
  "css": "",
  "js": "// GitHub's file list is rendered by React and replaced on in-app navigation, so add the links whenever rows appear.\nconst add = () => {\n  for (const a of document.querySelectorAll('tr.react-directory-row a[aria-label$=\"(File)\"]')) {\n    const cell = a.parentElement;\n    if (cell.querySelector(':scope > a.ua-raw')) continue;\n    const m = new URL(a.href).pathname.match(/^\\/([^/]+)\\/([^/]+)\\/blob\\/(.+)$/);\n    if (!m) continue;\n    const raw = document.createElement('a');\n    raw.className = 'ua-raw';\n    raw.href = '/' + m[1] + '/' + m[2] + '/raw/' + m[3];\n    raw.textContent = 'raw';\n    raw.title = 'Open the raw file';\n    raw.style.cssText = 'margin-left: 8px; font-size: 12px; color: var(--fgColor-muted, #59636e);';\n    cell.appendChild(raw);\n  }\n};\nlet queued = false;\nnew MutationObserver(() => {\n  if (queued) return;\n  queued = true;\n  requestAnimationFrame(() => { queued = false; add(); });\n}).observe(document.documentElement, { childList: true, subtree: true });\nadd();"
}
ANSWER
