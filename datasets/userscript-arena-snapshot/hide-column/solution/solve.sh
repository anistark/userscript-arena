#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://en.wikipedia.org/wiki/*"
  ],
  "css": ".hc-x { margin-left: 4px; padding: 0 5px; border: 1px solid #a2a9b1; border-radius: 3px; background: #fff; color: #202122; font: 12px/16px sans-serif; cursor: pointer; }",
  "js": "(() => {\n  // Each cell remembers which columns it covers. Wikipedia copies cells when it sorts, and the copies keep these attributes.\n  const setUp = (table) => {\n    const rows = [...table.rows], taken = rows.map(() => []); let headRows = 0;\n    while (headRows < rows.length && [...rows[headRows].cells].every((c) => c.tagName === 'TH')) headRows++;\n    rows.forEach((row, r) => { let c = 0; for (const cell of [...row.cells]) { while (taken[r][c]) c++; cell.dataset.hcFrom = c; cell.dataset.hcSpan = cell.colSpan;\n      for (let i = 0; i < cell.rowSpan && r + i < rows.length; i++) for (let j = 0; j < cell.colSpan; j++) taken[r + i][c + j] = true; c += cell.colSpan; } });\n    if (!headRows) return;\n    const hidden = new Set();\n    const apply = () => { for (const cell of table.querySelectorAll('[data-hc-from]')) { let n = 0; for (let k = 0; k < +cell.dataset.hcSpan; k++) if (!hidden.has(+cell.dataset.hcFrom + k)) n++; cell.style.display = n ? '' : 'none'; if (n) cell.colSpan = n; } };\n    for (const row of rows.slice(0, headRows)) for (const th of row.cells) {\n      if (+th.dataset.hcSpan !== 1) continue;\n      const b = document.createElement('button'); b.type = 'button'; b.className = 'hc-x'; b.textContent = '×'; b.title = 'Hide this column';\n      for (const type of ['mousedown', 'keydown', 'keypress']) b.addEventListener(type, (e) => e.stopPropagation());\n      b.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); hidden.add(+th.dataset.hcFrom); apply(); });\n      th.append(b);\n    }\n  };\n  document.querySelectorAll('#mw-content-text table.wikitable').forEach(setUp);\n})();"
}
ANSWER
