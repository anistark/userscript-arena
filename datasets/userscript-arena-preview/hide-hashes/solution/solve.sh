#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://github.com/*"
  ],
  "css": "",
  "js": "// Commit hashes turn up in many of GitHub's components, which re-render and change with in-app navigation. Find them by\n// what they are: a run of 7 to 40 hex characters that starts the hash of a commit the page links to, or the commit shown.\n// Hide that text wherever it is, and redo it whenever the page changes.\nconst STYLE = document.createElement('style');\nSTYLE.textContent = '.ua-hash { display: none !important; }';\ndocument.documentElement.appendChild(STYLE);\nconst known = () => {\n  const s = new Set();\n  for (const a of document.querySelectorAll('a[href*=\"/commit/\"]')) { const m = a.getAttribute('href').match(/\\/commit\\/([0-9a-f]{7,40})/); if (m) s.add(m[1]); }\n  const m = location.pathname.match(/\\/commit\\/([0-9a-f]{7,40})/); if (m) s.add(m[1]);\n  return [...s];\n};\nconst hide = () => {\n  const shas = known();\n  if (!shas.length) return;\n  const isHash = (w) => w.length >= 7 && shas.some((s) => s.startsWith(w) || w.startsWith(s));\n  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);\n  const hits = [];\n  for (let n = w.nextNode(); n; n = w.nextNode()) {\n    if (!/\\b[0-9a-f]{7,40}\\b/.test(n.textContent) || n.parentElement.closest('script, style, textarea, .ua-hash')) continue;\n    if ((n.textContent.match(/\\b[0-9a-f]{7,40}\\b/g) || []).some(isHash)) hits.push(n);\n  }\n  for (const n of hits) {\n    const parts = n.textContent.split(/(\\b[0-9a-f]{7,40}\\b)/);\n    const frag = document.createDocumentFragment();\n    for (const p of parts) {\n      if (!p) continue;\n      if (isHash(p)) { const s = document.createElement('span'); s.className = 'ua-hash'; s.textContent = p; frag.appendChild(s); }\n      else frag.appendChild(document.createTextNode(p));\n    }\n    n.replaceWith(frag);\n  }\n};\nlet queued = false;\nnew MutationObserver(() => {\n  if (queued) return;\n  queued = true;\n  setTimeout(() => { queued = false; hide(); }, 250); // at most four passes a second: GitHub changes the page often\n}).observe(document.documentElement, { childList: true, subtree: true, characterData: true });\nhide();"
}
ANSWER
