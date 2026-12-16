#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://meta.discourse.org/*"
  ],
  "css": "",
  "js": "// Clamp every quote that runs past three lines, with a toggle under it. Discourse adds posts as you scroll and re-renders\n// them, so check whenever the page changes.\nconst style = document.createElement('style');\nstyle.textContent = 'aside.quote blockquote.ua-clamped { max-height: calc(var(--ua-lh) * 3); overflow: hidden; } .ua-quote-toggle { display: inline-block; margin: 2px 0 8px 12px; font-size: 0.9em; cursor: pointer; color: var(--tertiary, #0a84ff); background: none; border: 0; padding: 0; }';\ndocument.head.appendChild(style);\nconst fit = (bq) => {\n  if (bq.dataset.uaDone) return;\n  const lh = parseFloat(getComputedStyle(bq).lineHeight) || 24;\n  const pad = parseFloat(getComputedStyle(bq).paddingTop) + parseFloat(getComputedStyle(bq).paddingBottom);\n  if (bq.scrollHeight - pad <= lh * 3.5) { bq.dataset.uaDone = 'short'; return; }\n  bq.dataset.uaDone = 'long';\n  bq.style.setProperty('--ua-lh', lh + 'px');\n  bq.classList.add('ua-clamped');\n  const t = document.createElement('button');\n  t.type = 'button';\n  t.className = 'ua-quote-toggle';\n  t.textContent = 'Show the whole quote';\n  t.addEventListener('click', () => {\n    const open = bq.classList.toggle('ua-clamped');\n    t.textContent = open ? 'Show the whole quote' : 'Show less';\n  });\n  bq.after(t);\n};\nconst all = () => document.querySelectorAll('.cooked aside.quote:not(.onebox) > blockquote').forEach((bq) => { if (bq.getBoundingClientRect().width > 0) fit(bq); });\nlet queued = false;\nnew MutationObserver(() => {\n  if (queued) return;\n  queued = true;\n  setTimeout(() => { queued = false; all(); }, 150);\n}).observe(document.body, { childList: true, subtree: true });\nall();"
}
ANSWER
