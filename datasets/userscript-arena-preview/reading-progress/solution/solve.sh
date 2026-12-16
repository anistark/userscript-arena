#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://meta.discourse.org/*"
  ],
  "css": "",
  "js": "// The share of the topic read: the post at the reading line out of all posts. Discourse loads a long topic a slice at a time,\n// so the scroll height can't tell. Its own post counter (\"60 / 166\") can: read it, or fall back to post numbers.\nconst bar = document.createElement('div');\nbar.style.cssText = 'position: fixed; top: 0; left: 0; right: 0; height: 4px; z-index: 2000; background: rgba(0,0,0,.08); pointer-events: none; display: none;';\nconst fill = document.createElement('div');\nfill.style.cssText = 'height: 100%; width: 0; background: #0a84ff; transition: width .15s linear;';\nbar.appendChild(fill);\ndocument.body.appendChild(bar);\nconst share = () => {\n  if (!/^\\/t\\//.test(location.pathname)) return null;\n  const c = document.querySelector('.timeline-replies, .topic-progress .nums');\n  const m = c && c.textContent.replace(/\\s+/g, ' ').match(/(\\d+)\\s*\\/\\s*(\\d+)/);\n  if (m && +m[2] > 0) return Math.min(1, +m[1] / +m[2]);\n  const h = document.querySelector('.d-header'), line = (h ? h.getBoundingClientRect().bottom : 60) + 40;\n  const posts = [...document.querySelectorAll('.topic-post article[id^=\"post_\"]')];\n  const at = posts.find((a) => { const r = a.getBoundingClientRect(); return r.top <= line && r.bottom > line; });\n  const last = document.querySelector('.timeline-last-read, [data-highest-post-number]');\n  const total = last && +last.dataset.highestPostNumber;\n  return at && total ? Math.min(1, +at.id.slice(5) / total) : null;\n};\nsetInterval(() => {\n  const s = share();\n  bar.style.display = s === null ? 'none' : 'block';\n  if (s !== null) fill.style.width = (s * 100).toFixed(2) + '%';\n}, 250);"
}
ANSWER
