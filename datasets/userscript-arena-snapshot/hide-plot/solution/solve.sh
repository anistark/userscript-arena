#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://en.wikipedia.org/wiki/*"
  ],
  "css": "",
  "js": "// Hide the plot (a top-level section called Plot, Plot summary or Synopsis) behind a button. Wikipedia wraps each section\n// in a <section> element, but older pages and some skins don't, so collect the blocks up to the next top-level heading.\nconst root = document.querySelector('#mw-content-text .mw-parser-output');\nconst heading = root && [...root.querySelectorAll('.mw-heading2')].find((h) => /^(plot( summary)?|synopsis)$/i.test(h.querySelector('h2').textContent.trim()));\nif (heading) {\n  const blocks = [];\n  const flat = [];\n  const walk = (el) => { for (const k of el.children) { if (k.matches('section')) walk(k); else flat.push(k); } };\n  walk(root);\n  for (const e of flat.slice(flat.indexOf(heading) + 1)) { if (e.matches('.mw-heading2')) break; blocks.push(e); }\n  const style = document.createElement('style');\n  style.textContent = '.ua-spoiler { display: none !important; } .ua-reveal { margin: 6px 0 12px; padding: 4px 12px; font-size: 14px; cursor: pointer; }';\n  document.head.appendChild(style);\n  blocks.forEach((b) => b.classList.add('ua-spoiler'));\n  const btn = document.createElement('button');\n  btn.type = 'button';\n  btn.className = 'ua-reveal';\n  btn.textContent = 'Show the plot (spoilers)';\n  btn.addEventListener('click', () => { blocks.forEach((b) => b.classList.remove('ua-spoiler')); btn.remove(); });\n  heading.after(btn);\n}"
}
ANSWER
