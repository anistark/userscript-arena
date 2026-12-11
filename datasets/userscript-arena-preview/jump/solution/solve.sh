#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://meta.discourse.org/*"
  ],
  "css": "",
  "js": "const sleep = (ms) => new Promise((r) => setTimeout(r, ms));\nlet busy = false;\nconst headerBottom = () => { const h = document.querySelector('.d-header'); return h ? h.getBoundingClientRect().bottom : 60; };\nconst posts = () => [...document.querySelectorAll('.topic-post article[id^=\"post_\"]')].map((a) => ({ n: +a.id.slice(5), el: a, owner: !!a.closest('.topic-owner') }));\nconst align = (el) => scrollBy(0, el.getBoundingClientRect().top - headerBottom() - 10);\ndocument.addEventListener('keydown', async (e) => {\n  if (e.key !== 'n' && e.key !== 'N') return;\n  if (e.ctrlKey || e.metaKey || e.altKey) return;\n  const t = e.target; if (t && t.closest && t.closest('input, textarea, select, [contenteditable=\"\"], [contenteditable=\"true\"]')) return;\n  if (!/^\\/t\\//.test(location.pathname)) return;\n  e.preventDefault(); e.stopPropagation();\n  if (busy) return; busy = true;\n  try {\n    const hb = headerBottom();\n    const under = posts().filter((p) => { const r = p.el.getBoundingClientRect(); return r.height > 0 && r.top <= hb + 40 && r.bottom > hb + 40; }).sort((a, b) => b.n - a.n);\n    const vis = posts().filter((p) => p.el.getBoundingClientRect().bottom > hb + 5).sort((a, b) => a.n - b.n);\n    const cur = under.length ? under[0].n : vis.length ? vis[0].n : 0;\n    for (let i = 0; i < 300; i++) {\n      const t = posts().filter((p) => p.owner && p.n > cur).sort((a, b) => a.n - b.n)[0];\n      if (t) { align(t.el); await sleep(500); const again = document.getElementById('post_' + t.n); if (again) align(again); break; }\n      const before = scrollY; scrollBy(0, Math.round(innerHeight * 0.8)); await sleep(350);\n      if (Math.abs(scrollY - before) < 2) { await sleep(900); scrollBy(0, 200); if (Math.abs(scrollY - before) < 2) break; }\n    }\n  } finally { busy = false; }\n}, true);"
}
ANSWER
