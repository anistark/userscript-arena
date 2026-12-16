#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://en.wikipedia.org/wiki/*"
  ],
  "css": "",
  "js": "// Fold each reference list behind a button. A citation link points at an entry inside the folded list, and the browser can't\n// scroll to something hidden, so open the list first and then bring the entry into view. Some ids (O'Reilly, :2, brackets)\n// aren't valid CSS selectors: look them up by id.\nconst style = document.createElement('style');\nstyle.textContent = '.ua-folded-refs { display: none !important; } .ua-refs-toggle { margin: 6px 0; padding: 3px 10px; font-size: 13px; cursor: pointer; }';\ndocument.head.appendChild(style);\nconst lists = [...document.querySelectorAll('#mw-content-text .mw-references-wrap, #mw-content-text ol.references')].filter((l) => !l.parentElement.closest('.mw-references-wrap'));\nconst buttons = [];\nconst setOpen = (open) => {\n  lists.forEach((l) => l.classList.toggle('ua-folded-refs', !open));\n  buttons.forEach((b) => { b.textContent = open ? 'Hide references' : 'Show references'; });\n};\nfor (const l of lists) {\n  const b = document.createElement('button');\n  b.type = 'button';\n  b.className = 'ua-refs-toggle';\n  b.addEventListener('click', () => setOpen(l.classList.contains('ua-folded-refs')));\n  l.before(b);\n  buttons.push(b);\n}\nif (lists.length) setOpen(false);\nconst reveal = (hash) => {\n  let id = hash.slice(1);\n  try { id = decodeURIComponent(id); } catch {}\n  const target = document.getElementById(id);\n  if (!target || !lists.some((l) => l.contains(target))) return false;\n  setOpen(true);\n  target.scrollIntoView({ block: 'center' });\n  return true;\n};\ndocument.addEventListener('click', (e) => {\n  const a = e.target.closest('a[href^=\"#\"]');\n  if (!a) return;\n  if (reveal(a.getAttribute('href'))) e.preventDefault();\n}, true);\naddEventListener('hashchange', () => reveal(location.hash));\nif (location.hash) reveal(location.hash);"
}
ANSWER
