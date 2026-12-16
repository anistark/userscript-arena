#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://en.wikipedia.org/wiki/*"
  ],
  "css": "",
  "js": "const WANT = ['de', 'fr', 'es'];\nconst langOf = (li) => { const a = li.querySelector('a[href]'); try { return a ? new URL(a.href).hostname.split('.')[0] : null; } catch { return null; } };\n// The menu's language lists are built when it first opens. Put the three at the head of its first list whenever it appears or changes.\nconst arrange = () => {\n  const lists = [...document.querySelectorAll('.uls-rewrite__body__language-list')];\n  if (!lists.length) return;\n  const head = lists[0];\n  const firstThree = [...head.children].slice(0, 3).map(langOf);\n  if (firstThree.join(',') === WANT.join(',')) return;\n  for (const lang of [...WANT].reverse()) {\n    const li = [...document.querySelectorAll('.uls-rewrite__language-item')].find((x) => langOf(x) === lang);\n    if (li) head.prepend(li.parentElement === head ? li : li.cloneNode(true));\n  }\n};\nlet queued = false;\nnew MutationObserver(() => {\n  if (queued) return;\n  queued = true;\n  requestAnimationFrame(() => { queued = false; arrange(); });\n}).observe(document.body, { childList: true, subtree: true });\narrange();"
}
ANSWER
