#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://github.com/*"
  ],
  "css": ".ua-reviewed-label { display: inline-flex; align-items: center; gap: 4px; margin-left: 12px; font-size: 12px; font-weight: 400; cursor: pointer; white-space: nowrap; }\n.js-file.ua-reviewed .js-file-content { display: none !important; }",
  "js": "// Ticks are kept per pull request and by path. GitHub's own ids are hashes of the path, the same in every pull request.\nconst pull = () => (location.pathname.match(/^\\/[^/]+\\/[^/]+\\/pull\\/\\d+/) || [])[0] || null;\nconst read = () => { try { return new Set(JSON.parse(localStorage.getItem('ua-reviewed:' + pull())) || []); } catch { return new Set(); } };\nconst pathOf = (f) => f.dataset.tagsearchPath || (f.querySelector('[data-path]') || { dataset: {} }).dataset.path;\nconst draw = () => {\n  if (!pull()) return;\n  const done = read();\n  for (const f of document.querySelectorAll('.js-file')) {\n    const path = pathOf(f), head = f.querySelector('.file-header');\n    if (!path || !head) continue;\n    let label = head.querySelector('.ua-reviewed-label');\n    if (!label) {\n      label = document.createElement('label');\n      label.className = 'ua-reviewed-label';\n      const box = document.createElement('input');\n      box.type = 'checkbox';\n      label.append(box, 'Reviewed');\n      box.addEventListener('change', () => {\n        const now = read();\n        box.checked ? now.add(path) : now.delete(path);\n        localStorage.setItem('ua-reviewed:' + pull(), JSON.stringify([...now]));\n        f.classList.toggle('ua-reviewed', box.checked);\n      });\n      head.append(label);\n    }\n    const on = done.has(path), box = label.querySelector('input');\n    if (box.checked !== on) box.checked = on;\n    if (f.classList.contains('ua-reviewed') !== on) f.classList.toggle('ua-reviewed', on);\n  }\n};\nlet queued = false;\nnew MutationObserver(() => { if (queued) return; queued = true; setTimeout(() => { queued = false; draw(); }, 100); }).observe(document.documentElement, { childList: true, subtree: true });\ndraw();"
}
ANSWER
