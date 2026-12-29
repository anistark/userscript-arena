#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://github.com/*"
  ],
  "css": ".qs-link { display: block; margin: -8px 0 16px; padding: 0; border: 0; background: none; color: #0969da; font-size: 12px; cursor: pointer; } .qs-link:hover { text-decoration: underline; } .react-issue-comment { scroll-margin-top: 80px; }",
  "js": "(() => {\n  const flat = (s) => s.replace(/[^\\p{L}\\p{N}]+/gu, '').toLowerCase();\n  const own = (body) => { const k = body.cloneNode(true); k.querySelectorAll('blockquote, .qs-link').forEach((e) => e.remove()); return flat(k.textContent); };\n  const said = (q) => { const k = q.cloneNode(true); k.querySelectorAll('blockquote, .qs-link').forEach((e) => e.remove()); return flat(k.textContent); };\n  const run = () => {\n    if (!/\\/issues\\/\\d+/.test(location.pathname)) return;\n    const first = document.querySelector('[data-testid=\"issue-body-viewer\"]');\n    const posts = [first, ...document.querySelectorAll('.react-issue-comment')].filter(Boolean).map((box) => ({ box, body: box.querySelector('.markdown-body') })).filter((p) => p.body);\n    for (const p of posts) p.own = own(p.body);\n    posts.forEach((p, i) => { for (const q of p.body.querySelectorAll('blockquote')) {\n      if (q.parentElement.closest('blockquote')) continue;\n      const s = said(q); let from = null; if (s.length >= 8) for (let k = i - 1; k >= 0; k--) if (posts[k].own.includes(s)) { from = posts[k]; break; }\n      const there = q.nextElementSibling && q.nextElementSibling.classList.contains('qs-link') ? q.nextElementSibling : null;\n      if (!from) { if (there) there.remove(); continue; }\n      if (there) { there.qsBox = from.box; continue; }\n      const a = document.createElement('button'); a.type = 'button'; a.className = 'qs-link'; a.textContent = 'See original'; a.qsBox = from.box;\n      a.addEventListener('click', () => a.qsBox.scrollIntoView({ block: a.qsBox.offsetHeight > innerHeight - 150 ? 'start' : 'center', behavior: 'instant' })); q.after(a);\n    } });\n  };\n  let timer = 0; new MutationObserver(() => { if (!timer) timer = setTimeout(() => { timer = 0; run(); }, 250); }).observe(document.documentElement, { childList: true, subtree: true });\n  run();\n})();"
}
ANSWER
