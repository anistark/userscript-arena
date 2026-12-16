#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://github.com/*"
  ],
  "css": "",
  "js": "// The repository name link in the header is re-rendered on some in-app navigations, so put the button back when it goes.\nconst add = () => {\n  const [owner, repo] = location.pathname.split('/').slice(1, 3);\n  if (!owner || !repo) return;\n  const header = document.querySelector('#repository-container-header, [data-testid=\"repository-header\"]') || document;\n  const name = header.querySelector('strong[itemprop=\"name\"] a, a[href=\"/' + owner + '/' + repo + '\"]');\n  if (!name || name.parentElement.querySelector('.ua-copy-repo')) return;\n  const b = document.createElement('button');\n  b.type = 'button';\n  b.className = 'ua-copy-repo';\n  b.textContent = 'Copy';\n  b.title = 'Copy ' + owner + '/' + repo;\n  b.style.cssText = 'margin-left: 6px; padding: 0 6px; font-size: 12px; line-height: 20px; border: 1px solid var(--borderColor-default, #d1d9e0); border-radius: 6px; background: var(--bgColor-default, #fff); cursor: pointer; vertical-align: middle;';\n  b.addEventListener('click', (e) => {\n    e.preventDefault();\n    const [o, r] = location.pathname.split('/').slice(1, 3);\n    navigator.clipboard.writeText(o + '/' + r);\n    b.textContent = 'Copied';\n    setTimeout(() => { b.textContent = 'Copy'; }, 1200);\n  });\n  name.after(b);\n};\nnew MutationObserver(add).observe(document.documentElement, { childList: true, subtree: true });\nadd();"
}
ANSWER
