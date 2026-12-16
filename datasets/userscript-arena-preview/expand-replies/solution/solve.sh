#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://meta.discourse.org/*"
  ],
  "css": "",
  "js": "// The 'N Replies' toggle under a post loads its replies on the first click and hides them on the next. Posts arrive (and\n// are drawn again) as you scroll, so open every closed toggle that appears, and never click one that is open or loading.\nconst clicked = new WeakMap();\nsetInterval(() => {\n  for (const b of document.querySelectorAll('.topic-post button.show-replies')) {\n    if (b.getAttribute('aria-expanded') === 'true' || b.disabled) continue;\n    const last = clicked.get(b) || 0;\n    if (Date.now() - last < 4000) continue; // still loading from the last click\n    const r = b.getBoundingClientRect();\n    if (!(r.width > 0)) continue;\n    clicked.set(b, Date.now());\n    b.click();\n  }\n}, 600);"
}
ANSWER
