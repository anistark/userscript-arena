#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://developer.mozilla.org/*"
  ],
  "css": "",
  "js": "// Code examples draw their code inside a shadow root, which page CSS can't reach. Add a style to each example's shadow root\n// that folds long code, and a button there to unfold it. Keep checking: examples can render after load.\nconst STYLE = 'pre.ua-folded { max-height: calc(var(--ua-lh) * 10 + var(--ua-pad)); overflow: hidden; } .ua-fold { display: block; margin: 4px 0 0; padding: 3px 10px; font: 13px sans-serif; cursor: pointer; }';\nconst fold = (host) => {\n  const root = host.shadowRoot;\n  const pre = root && root.querySelector('pre');\n  if (!pre || pre.dataset.uaFold) return;\n  let text = '';\n  const w = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT);\n  for (let n = w.nextNode(); n; n = w.nextNode()) text += n.textContent;\n  const lines = text.replace(/\\n+$/, '').split('\\n').length;\n  pre.dataset.uaFold = lines > 15 ? 'long' : 'short';\n  if (lines <= 15) return;\n  if (!root.querySelector('style[data-ua-fold]')) { const s = document.createElement('style'); s.dataset.uaFold = ''; s.textContent = STYLE; root.appendChild(s); }\n  const cs = getComputedStyle(pre.querySelector('code') || pre);\n  pre.style.setProperty('--ua-lh', (parseFloat(cs.lineHeight) || 20) + 'px');\n  pre.style.setProperty('--ua-pad', (parseFloat(getComputedStyle(pre).paddingTop) + parseFloat(getComputedStyle(pre).paddingBottom)) + 'px');\n  pre.classList.add('ua-folded');\n  const btn = document.createElement('button');\n  btn.type = 'button';\n  btn.className = 'ua-fold';\n  btn.textContent = 'Show all ' + lines + ' lines';\n  btn.addEventListener('click', () => {\n    const folded = pre.classList.toggle('ua-folded');\n    btn.textContent = folded ? 'Show all ' + lines + ' lines' : 'Show less';\n  });\n  pre.after(btn);\n};\nsetInterval(() => document.querySelectorAll('mdn-code-example').forEach(fold), 500);"
}
ANSWER
