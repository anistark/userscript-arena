#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://en.wikipedia.org/wiki/*"
  ],
  "css": ".ua-copy-link { margin-left: .5em; font-size: .8rem; font-weight: normal; padding: 0 .4em; cursor: pointer; border: 1px solid #a2a9b1; border-radius: 2px; background: #f8f9fa; color: #202122; vertical-align: middle; }",
  "js": "(() => {\n  const label = 'copy link';\n  const add = (root) => {\n    root.querySelectorAll('#mw-content-text .mw-heading').forEach((wrap) => {\n      if (wrap.querySelector('.ua-copy-link')) return;\n      const h = wrap.querySelector('h2, h3, h4, h5, h6');\n      if (!h || !h.id) return;\n      const btn = document.createElement('button');\n      btn.type = 'button';\n      btn.className = 'ua-copy-link';\n      btn.textContent = label;\n      btn.addEventListener('click', async () => {\n        const url = location.origin + location.pathname + '#' + encodeURIComponent(h.id);\n        try { await navigator.clipboard.writeText(url); btn.textContent = 'copied'; }\n        catch (e) { btn.textContent = 'copy failed'; }\n        setTimeout(() => { btn.textContent = label; }, 1500);\n      });\n      h.after(btn);\n    });\n  };\n  add(document);\n  new MutationObserver(() => add(document)).observe(document.getElementById('mw-content-text') || document.body, { childList: true, subtree: true });\n})();"
}
ANSWER
