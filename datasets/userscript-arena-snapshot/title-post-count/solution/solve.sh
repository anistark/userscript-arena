#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://meta.discourse.org/*"
  ],
  "css": "",
  "js": "// Discourse sets the tab title itself whenever the route changes, so keep putting the count back. The count is the\n// timeline's total ('12 / 166'), not the highest post number: deleted posts leave gaps in the numbering.\nconst SUFFIX = / \\(\\d[\\d,]* posts?\\)$/;\nsetInterval(() => {\n  if (!/^\\/t\\//.test(location.pathname)) return;\n  const c = document.querySelector('.timeline-replies, .topic-progress .nums');\n  const m = c && c.textContent.replace(/\\s+/g, ' ').match(/\\/\\s*(\\d[\\d,]*)/);\n  if (!m) return;\n  const n = m[1];\n  const base = document.title.replace(SUFFIX, '');\n  const want = base + ' (' + n + (n === '1' ? ' post)' : ' posts)');\n  if (document.title !== want) document.title = want;\n}, 500);"
}
ANSWER
