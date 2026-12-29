#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://github.com/*"
  ],
  "css": ".js-file.ua-filtered-out { display: none !important; }",
  "js": "// Follow the box's text, and look again whenever diffs arrive: a long pull request loads them in batches.\nconst draw = () => {\n  const box = document.querySelector('#file-tree-filter-field');\n  const q = box ? box.value.trim().toLowerCase() : '';\n  for (const f of document.querySelectorAll('.js-file')) {\n    const path = (f.dataset.tagsearchPath || (f.querySelector('[data-path]') || { dataset: {} }).dataset.path || '').toLowerCase();\n    const out = !!q && !path.includes(q);\n    if (f.classList.contains('ua-filtered-out') !== out) f.classList.toggle('ua-filtered-out', out);\n  }\n};\nfor (const e of ['input', 'change', 'search', 'keyup', 'click']) document.addEventListener(e, () => setTimeout(draw, 0), true);\nlet queued = false;\nnew MutationObserver(() => { if (queued) return; queued = true; setTimeout(() => { queued = false; draw(); }, 100); }).observe(document.documentElement, { childList: true, subtree: true });\ndraw();"
}
ANSWER
