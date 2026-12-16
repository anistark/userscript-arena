#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://meta.discourse.org/*"
  ],
  "css": "",
  "js": "// Y copies a link to the post at the top of the reading area. The topic comes from the address at the moment of the key\n// press: in-app navigation changes the topic without running this script again.\ndocument.addEventListener('keydown', (e) => {\n  if (e.key !== 'y' || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;\n  const t = e.target;\n  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;\n  const m = location.pathname.match(/^\\/t\\/([^/]+)\\/(\\d+)/);\n  if (!m) return;\n  const h = document.querySelector('.d-header');\n  const line = (h ? h.getBoundingClientRect().bottom : 60) + 40;\n  const posts = [...document.querySelectorAll('.topic-post article[id^=\"post_\"]')];\n  const at = posts.find((a) => { const r = a.getBoundingClientRect(); return r.top <= line && r.bottom > line; })\n    || posts.find((a) => a.getBoundingClientRect().top > line);\n  if (!at) return;\n  const url = location.origin + '/t/' + m[1] + '/' + m[2] + '/' + at.id.slice(5);\n  navigator.clipboard.writeText(url);\n  e.preventDefault();\n}, true);"
}
ANSWER
