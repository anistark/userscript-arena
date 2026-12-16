#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://developer.mozilla.org/*"
  ],
  "css": "",
  "js": "// The Copy buttons sit inside each example's shadow root. A click there reaches page listeners retargeted to the example's\n// host element, so look at the event's composed path to tell it was the Copy button, and copy our own version after the\n// page's copy has run.\nconst COMMENT = { js: (u) => '// ' + u, javascript: (u) => '// ' + u, css: (u) => '/* ' + u + ' */', html: (u) => '<!-- ' + u + ' -->', xml: (u) => '<!-- ' + u + ' -->', svg: (u) => '<!-- ' + u + ' -->', sh: (u) => '# ' + u, bash: (u) => '# ' + u, py: (u) => '# ' + u, python: (u) => '# ' + u };\ndocument.addEventListener('click', (e) => {\n  const path = e.composedPath();\n  if (!path.some((n) => n.tagName === 'MDN-COPY-BUTTON')) return;\n  const host = path.find((n) => n.tagName === 'MDN-CODE-EXAMPLE');\n  const pre = host && host.shadowRoot && host.shadowRoot.querySelector('pre');\n  if (!pre) return;\n  const lang = ((host.shadowRoot.querySelector('.language-name') || {}).textContent || '').trim().toLowerCase();\n  const url = location.origin + location.pathname;\n  const line = (COMMENT[lang] || COMMENT.js)(url);\n  const text = line + '\\n' + pre.textContent.replace(/\\n+$/, '');\n  setTimeout(() => navigator.clipboard.writeText(text), 50);\n}, true);"
}
ANSWER
