#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://meta.discourse.org/*"
  ],
  "css": "",
  "js": "// Discourse's router handles clicks on topic links itself, so a target attribute is ignored. Catch the click first.\ndocument.addEventListener('click', (e) => {\n  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.defaultPrevented) return;\n  const a = e.target.closest('a[href]');\n  if (!a || !a.closest('.topic-list, .topic-list-item, .latest-topic-list-item')) return;\n  const url = new URL(a.href, location.href);\n  if (url.origin !== location.origin || !url.pathname.startsWith('/t/')) return;\n  e.preventDefault();\n  e.stopImmediatePropagation();\n  window.open(url.href, '_blank', 'noopener');\n}, true);"
}
ANSWER
