#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://en.wikipedia.org/wiki/*"
  ],
  "css": "",
  "js": "// One button above each table. The CSV is the table as a reader sees it: innerText (sortable tables hide sort keys, and some\n// cells hold <style> elements, which textContent would include), with merged cells repeated in every cell they cover.\nconst csvCell = (s) => (/[\",\\n]/.test(s) ? '\"' + s.replace(/\"/g, '\"\"') + '\"' : s);\nconst toCsv = (table) => {\n  const grid = [];\n  [...table.rows].forEach((row, r) => {\n    grid[r] = grid[r] || [];\n    let c = 0;\n    for (const cell of row.cells) {\n      while (grid[r][c] !== undefined) c++;\n      const v = cell.innerText.replace(/\\s+/g, ' ').trim();\n      for (let i = 0; i < cell.rowSpan; i++) for (let j = 0; j < cell.colSpan; j++) {\n        grid[r + i] = grid[r + i] || [];\n        grid[r + i][c + j] = v;\n      }\n      c += cell.colSpan;\n    }\n  });\n  // A rowspan past the last row would add rows the table doesn't have: browsers clip it, and so does the CSV\n  return grid.slice(0, table.rows.length).map((row) => Array.from(row, (v) => csvCell(v ?? '')).join(',')).join('\\n');\n};\nfor (const table of document.querySelectorAll('#mw-content-text table.wikitable')) {\n  const b = document.createElement('button');\n  b.type = 'button';\n  b.textContent = 'Copy as CSV';\n  // clear: tables clear floated images, and the button should sit right above its table, not beside the image\n  b.style.cssText = 'display: block; clear: both; margin: 8px 0 4px; padding: 2px 8px; font-size: 12px; cursor: pointer;';\n  b.addEventListener('click', async () => {\n    await navigator.clipboard.writeText(toCsv(table));\n    b.textContent = 'Copied';\n    setTimeout(() => { b.textContent = 'Copy as CSV'; }, 1200);\n  });\n  table.before(b);\n}"
}
ANSWER
