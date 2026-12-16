#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://en.wikipedia.org/wiki/*"
  ],
  "css": "",
  "js": "// A citation's link points at its entry in the reference list. Show that entry's text in a box under the citation, and keep\n// the page where it is. Some ids (O'Reilly, :0, brackets) are not valid CSS selectors, so look them up by id.\nconst style = document.createElement('style');\nstyle.textContent = '.ua-ref { display: block; margin: 4px 0 6px; padding: 6px 10px; border-left: 3px solid #72777d; background: rgba(127,127,127,.1); font-size: 0.9em; line-height: 1.5; text-indent: 0; }';\ndocument.head.appendChild(style);\ndocument.addEventListener('click', (e) => {\n  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;\n  const a = e.target.closest('sup.reference a[href^=\"#\"]');\n  if (!a) return;\n  let id = a.getAttribute('href').slice(1);\n  try { id = decodeURIComponent(id); } catch {}\n  const entry = document.getElementById(id);\n  if (!entry) return;\n  e.preventDefault();\n  e.stopPropagation();\n  const sup = a.closest('sup');\n  const open = sup.nextElementSibling;\n  if (open && open.classList.contains('ua-ref') && open.dataset.for === id) { open.remove(); return; }\n  const box = document.createElement('span');\n  box.className = 'ua-ref';\n  box.dataset.for = id;\n  box.append(...[...(entry.querySelector('.reference-text') || entry).childNodes].map((n) => n.cloneNode(true)));\n  sup.after(box);\n}, true);"
}
ANSWER
