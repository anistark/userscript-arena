#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://github.com/*"
  ],
  "css": "",
  "js": "// Each 'Load more' (now 'Load previous activity') click loads one batch, and the next button appears only after it has loaded. Keep clicking whenever one\n// shows up: on load, after each batch, and on issues opened in-app.\nlet busy = false;\nconst step = () => {\n  if (busy) return;\n  const b = [...document.querySelectorAll('button')].find((x) => /^\\s*(load more|load previous activity)\\s*$/i.test(x.textContent) && !x.disabled);\n  if (!b) return;\n  busy = true;\n  b.click();\n  setTimeout(() => { busy = false; step(); }, 800);\n};\nnew MutationObserver(step).observe(document.documentElement, { childList: true, subtree: true });\nsetInterval(step, 1500);\nstep();"
}
ANSWER
