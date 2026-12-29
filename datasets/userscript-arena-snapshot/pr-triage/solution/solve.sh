#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
 "match": [
  "https://github.com/*"
 ],
 "css": "li[data-triage=\"draft\"] { opacity: 0.45; } li[data-triage=\"approved\"] { box-shadow: inset 4px 0 0 #2da44e; } li[data-triage=\"late\"] { box-shadow: inset 4px 0 0 #cf222e; }\n",
 "js": "(() => {\n  const WEEK = 7 * 24 * 3600 * 1000;\n  const mark = () => {\n    for (const link of document.querySelectorAll('a[data-testid=\"listitem-title-link\"]')) {\n      const row = link.closest('li'); if (!row) continue;\n      const draft = !!row.querySelector('svg[aria-label=\"Draft pull request\"]'); let approved = false, waiting = false;\n      for (const e of row.querySelectorAll('span, a, div')) { if (e.children.length || link.contains(e)) continue; const s = e.textContent.trim(); if (/^\\W*Approved$/.test(s)) approved = true; if (/^\\W*Review required$/.test(s)) waiting = true; }\n      const time = row.querySelector('relative-time'), old = time && Date.now() - Date.parse(time.getAttribute('datetime')) > WEEK;\n      const look = draft ? 'draft' : approved ? 'approved' : waiting && old ? 'late' : '';\n      if ((row.dataset.triage || '') !== look) { if (look) row.dataset.triage = look; else delete row.dataset.triage; }\n    }\n  };\n  let due = 0; const soon = () => { if (!due) due = setTimeout(() => { due = 0; mark(); }, 150); };\n  new MutationObserver(soon).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['datetime', 'aria-label'] }); mark();\n})();\n"
}
ANSWER
