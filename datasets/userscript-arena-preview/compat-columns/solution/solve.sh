#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://developer.mozilla.org/*"
  ],
  "css": "",
  "js": "// MDN draws the compatibility table inside nested shadow roots, and only once it scrolls into view. Page CSS can't reach\n// inside, and a MutationObserver on the page doesn't see shadow DOM changes, so look for the tables regularly and add a\n// style to the shadow root that holds each one.\nconst KEEP = ['Chrome', 'Firefox', 'Safari', 'Chrome Android', 'Firefox for Android', 'Safari on iOS'];\nconst tables = (root, out = []) => {\n  for (const e of root.querySelectorAll('*')) {\n    if (e.tagName === 'TABLE') out.push(e);\n    if (e.shadowRoot) tables(e.shadowRoot, out);\n  }\n  return out;\n};\nconst fix = (t) => {\n  const head = t.tHead && t.tHead.rows[t.tHead.rows.length - 1];\n  if (!head) return;\n  const names = [...head.cells].map((c) => c.textContent.trim().replace(/\\s+/g, ' '));\n  const sig = names.join('|');\n  if (t.dataset.uaCols === sig) return;\n  t.dataset.uaCols = sig;\n  // Columns to hide, by position (the first cell of each row is the feature name)\n  const hide = names.map((n, i) => (i > 0 && !KEEP.includes(n) ? i + 1 : 0)).filter(Boolean);\n  const css = hide.map((k) => `thead tr:last-child > :nth-child(${k}), tbody tr > :nth-child(${k})`).join(',\\n') + ' { display: none !important; }';\n  const root = t.getRootNode();\n  let style = root.querySelector('style[data-ua-cols]');\n  if (!style) { style = document.createElement('style'); style.dataset.uaCols = ''; (root.head || root).appendChild(style); }\n  style.textContent = css;\n  // The group row (desktop, mobile, server) spans the columns: make each group span only what it still shows\n  if (t.tHead.rows.length > 1) {\n    let col = 1;\n    for (const g of t.tHead.rows[0].cells) {\n      if (g.cellIndex === 0) continue;\n      const span = +(g.dataset.uaSpan || g.colSpan);\n      g.dataset.uaSpan = span;\n      const kept = names.slice(col, col + span).filter((n) => KEEP.includes(n)).length;\n      if (kept) { g.colSpan = kept; g.style.display = ''; } else g.style.display = 'none';\n      col += span;\n    }\n  }\n};\nsetInterval(() => document.querySelectorAll('mdn-compat-table-lazy').forEach((l) => tables(l.shadowRoot || l).forEach(fix)), 400);"
}
ANSWER
