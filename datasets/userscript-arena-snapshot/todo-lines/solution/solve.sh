#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://github.com/*"
  ],
  "css": "",
  "js": "// GitHub draws long files a window of lines at a time and reuses line elements as you scroll, so a mark has to follow the\n// text: recheck every drawn line whenever lines change, adding the mark to TODO and FIXME lines and taking it off others.\nconst style = document.createElement('style');\nstyle.textContent = '.ua-todo { background-color: rgba(255, 200, 0, 0.28) !important; box-shadow: inset 3px 0 0 #d4a72c; }';\ndocument.head.appendChild(style);\nconst mark = () => {\n  for (const line of document.querySelectorAll('[id^=\"LC\"]')) line.classList.toggle('ua-todo', /\\b(TODO|FIXME)\\b/.test(line.textContent));\n};\nlet queued = false;\nnew MutationObserver(() => {\n  if (queued) return;\n  queued = true;\n  requestAnimationFrame(() => { queued = false; mark(); });\n}).observe(document.documentElement, { childList: true, subtree: true, characterData: true });\nmark();"
}
ANSWER
