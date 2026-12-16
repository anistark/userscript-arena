#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://meta.discourse.org/*"
  ],
  "css": "",
  "js": "// Discourse adds posts as you scroll and highlights code after a post renders, replacing the code's contents. Number the\n// lines whenever a code block appears or is rewritten: watch the page, and redo a block whose numbers are gone.\nconst style = document.createElement('style');\nstyle.textContent = '.ua-ln { display: inline-block; min-width: 2em; margin-right: 0.8em; padding-right: 0.4em; text-align: right; color: #999; border-right: 1px solid rgba(128,128,128,.3); user-select: none; }';\ndocument.head.appendChild(style);\nconst make = (n) => { const s = document.createElement('span'); s.className = 'ua-ln'; s.textContent = String(n); return s; };\nconst number = (code) => {\n  if (code.firstChild && code.firstChild.nodeType === 1 && code.firstChild.classList.contains('ua-ln')) return;\n  const texts = [];\n  const w = document.createTreeWalker(code, NodeFilter.SHOW_TEXT);\n  for (let n = w.nextNode(); n; n = w.nextNode()) texts.push(n);\n  let line = 1;\n  code.insertBefore(make(line), code.firstChild);\n  texts.forEach((node, k) => {\n    const parts = node.textContent.split('\\n');\n    if (parts.length === 1) return;\n    const frag = document.createDocumentFragment();\n    parts.forEach((p, i) => {\n      if (i > 0) {\n        frag.appendChild(document.createTextNode('\\n'));\n        const last = i === parts.length - 1 && p === '' && k === texts.length - 1;\n        if (!last) frag.appendChild(make(++line));\n      }\n      if (p) frag.appendChild(document.createTextNode(p));\n    });\n    node.replaceWith(frag);\n  });\n};\n// Quoted file excerpts (oneboxes) already show their own line numbers\nconst all = () => document.querySelectorAll('.cooked pre > code').forEach((c) => { if (!c.closest('.onebox')) number(c); });\nlet queued = false;\nnew MutationObserver(() => {\n  if (queued) return;\n  queued = true;\n  setTimeout(() => { queued = false; all(); }, 150);\n}).observe(document.body, { childList: true, subtree: true });\nall();"
}
ANSWER
