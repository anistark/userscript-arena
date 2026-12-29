#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://github.com/*"
  ],
  "css": ".js-file.fb-folded .js-file-content { display: none !important; } .fb-open { margin: 4px 8px; font-size: 12px; cursor: pointer; }\n",
  "js": "(() => {\n  const KEY = 'fold-boring:'; const pr = () => (location.pathname.match(/^\\/[^/]+\\/[^/]+\\/pull\\/\\d+/) || [])[0];\n  const LOCKS = /(^|\\/)(package-lock\\.json|npm-shrinkwrap\\.json|pnpm-lock\\.yaml|[^/]+\\.lock)$/i, bare = (td) => (td.querySelector('.blob-code-inner') || td).textContent.replace(/\\s+/g, '');\n  const seen = new WeakSet();\n  const run = () => { const p = pr(); if (!p || !/\\/(files|changes)/.test(location.pathname)) return;\n    for (const f of document.querySelectorAll('.js-file')) {\n      const path = f.dataset.tagsearchPath || f.querySelector('[data-path]')?.dataset.path; if (!path || seen.has(f)) continue; seen.add(f);\n      const key = KEY + p + ':' + path, del = [...f.querySelectorAll('td.blob-code:not(.blob-code-addition)')].map(bare), add = [...f.querySelectorAll('td.blob-code:not(.blob-code-deletion)')].map(bare);\n      const space = f.querySelector('td.blob-code-deletion, td.blob-code-addition') && del.length === add.length && del.every((x, i) => x === add[i]); const comment = f.querySelector('.review-comment, .js-inline-comments-container .js-comment');\n      if (comment || !(/test/i.test(path) || LOCKS.test(path) || space) || localStorage.getItem(key)) continue;\n      f.classList.add('fb-folded'); const h = f.querySelector('.file-header'); const b = document.createElement('button'); b.type = 'button'; b.className = 'fb-open'; b.textContent = 'Folded, click to open';\n      const open = (e) => { if (!f.classList.contains('fb-folded')) return; e.preventDefault(); e.stopPropagation(); f.classList.remove('fb-folded'); b.remove(); localStorage.setItem(key, '1'); }; b.addEventListener('click', open); const arrow = h.querySelector('button[aria-label=\"Toggle diff contents\"]'); if (arrow) arrow.addEventListener('click', open, true); h.append(b);\n    } };\n  let due = 0; new MutationObserver(() => { if (!due) due = setTimeout(() => { due = 0; run(); }, 200); }).observe(document.documentElement, { childList: true, subtree: true }); run();\n})();\n"
}
ANSWER
