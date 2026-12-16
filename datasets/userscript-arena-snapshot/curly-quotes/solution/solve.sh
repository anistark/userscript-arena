#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://en.wikipedia.org/wiki/*"
  ],
  "css": "",
  "js": "const CODE = 'code, pre, kbd, samp, tt, var, .mw-highlight, .mwe-math-element, math, style, script, textarea';\nconst BLOCK = 'p, li, dd, dt, blockquote, td, th, figcaption, caption, h1, h2, h3, h4, h5, h6, div, table, ul, ol, dl';\nconst opens = (p) => p === undefined || /[\\s(\\[{—–\\/“‘-]/.test(p);\nconst root = document.querySelector('#mw-content-text .mw-parser-output');\nif (root) {\n  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {\n    acceptNode: (n) => n.nodeType === 1 && n.matches(CODE) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,\n  });\n  let prev, block = null;\n  for (let n = walker.nextNode(); n; n = walker.nextNode()) {\n    if (n.nodeType === 1) {\n      continue;\n    }\n    const b = n.parentElement.closest(BLOCK);\n    if (b !== block) { block = b; prev = undefined; }\n    // code just before this text node counts as a word, so a quote right after it closes\n    const before = n.previousSibling;\n    if (before && before.nodeType === 1 && before.matches(CODE)) prev = 'x';\n    const s = n.textContent;\n    if (!/[\"']/.test(s)) { if (s.length) prev = s[s.length - 1]; continue; }\n    let out = '';\n    for (const c of s) {\n      if (c === '\"') out += opens(prev) ? '“' : '”';\n      else if (c === \"'\") out += opens(prev) ? '‘' : '’';\n      else out += c;\n      prev = c;\n    }\n    n.textContent = out;\n  }\n}"
}
ANSWER
