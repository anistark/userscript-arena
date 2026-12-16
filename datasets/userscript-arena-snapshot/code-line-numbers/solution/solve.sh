#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://developer.mozilla.org/*"
  ],
  "css": "",
  "js": "// MDN draws each code example inside the shadow root of an <mdn-code-example>: the page has no <pre> of its own and page CSS\n// can't reach inside. Number the lines in each shadow root, and keep checking, since examples can render after load.\nconst STYLE = '.ua-ln { display: inline-block; min-width: 2.2em; margin-right: 0.8em; padding-right: 0.4em; text-align: right; color: #888; border-right: 1px solid rgba(128,128,128,.35); user-select: none; }';\nconst number = (host) => {\n  const root = host.shadowRoot;\n  const code = root && (root.querySelector('pre code') || root.querySelector('pre'));\n  if (!code || code.querySelector('.ua-ln')) return;\n  if (!root.querySelector('style[data-ua-ln]')) { const s = document.createElement('style'); s.dataset.uaLn = ''; s.textContent = STYLE; root.appendChild(s); }\n  // Put a number at the start of every line: walk the text, and after each newline insert the next one\n  const make = (n) => { const s = document.createElement('span'); s.className = 'ua-ln'; s.textContent = String(n); return s; };\n  const texts = [];\n  const w = document.createTreeWalker(code, NodeFilter.SHOW_TEXT);\n  for (let n = w.nextNode(); n; n = w.nextNode()) texts.push(n);\n  let line = 1;\n  code.insertBefore(make(line), code.firstChild);\n  for (const node of texts) {\n    const parts = node.textContent.split('\\n');\n    if (parts.length === 1) continue;\n    const frag = document.createDocumentFragment();\n    parts.forEach((p, i) => {\n      if (i > 0) {\n        frag.appendChild(document.createTextNode('\\n'));\n        // no number after the final newline of the block\n        const last = i === parts.length - 1 && p === '' && node === texts[texts.length - 1];\n        if (!last) frag.appendChild(make(++line));\n      }\n      if (p) frag.appendChild(document.createTextNode(p));\n    });\n    node.replaceWith(frag);\n  }\n};\nsetInterval(() => document.querySelectorAll('mdn-code-example').forEach(number), 500);"
}
ANSWER
