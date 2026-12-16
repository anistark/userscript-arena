#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://meta.discourse.org/*"
  ],
  "css": "",
  "js": "// Discourse loads a long topic a slice at a time, so scrolling the document can't reach either end. Its router does: a link to\n// /t/<slug>/<id>/1 or /t/<slug>/<id>/last, clicked in the page, moves there in-app and loads the posts around it.\nconst box = document.createElement('div');\nbox.style.cssText = 'position: fixed; right: 16px; bottom: 16px; z-index: 1500; display: none; flex-direction: column; gap: 6px;';\nconst make = (label, where) => {\n  const b = document.createElement('button');\n  b.type = 'button';\n  b.textContent = label;\n  b.title = label;\n  b.style.cssText = 'padding: 6px 10px; font: 13px sans-serif; border: 1px solid #ccc; border-radius: 4px; background: #fff; cursor: pointer;';\n  b.addEventListener('click', () => {\n    const m = location.pathname.match(/^\\/t\\/([^/]+)\\/(\\d+)/);\n    if (!m) return;\n    const a = document.createElement('a');\n    a.href = '/t/' + m[1] + '/' + m[2] + '/' + where;\n    a.style.display = 'none';\n    document.body.appendChild(a);\n    a.click(); // handled by the app's router, in-app\n    a.remove();\n  });\n  return b;\n};\nbox.append(make('First post', '1'), make('Last post', 'last'));\ndocument.body.appendChild(box);\nsetInterval(() => { box.style.display = /^\\/t\\/[^/]+\\/\\d+/.test(location.pathname) ? 'flex' : 'none'; }, 300);"
}
ANSWER
