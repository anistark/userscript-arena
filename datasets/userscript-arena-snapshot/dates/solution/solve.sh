#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://meta.discourse.org/*"
  ],
  "css": ".topic-post .post-info.post-date .relative-date { display: none !important; }",
  "js": "const pad = (n) => String(n).padStart(2, '0');\nconst fmt = (t) => { const d = new Date(+t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };\nconst apply = () => { for (const s of document.querySelectorAll('.topic-post .post-info.post-date .relative-date[data-time]')) { const want = fmt(s.dataset.time); let x = s.parentElement.querySelector(':scope > .ua-abs'); if (!x) { x = document.createElement('span'); x.className = 'ua-abs'; s.after(x); } if (x.textContent !== want) x.textContent = want; } };\nnew MutationObserver(apply).observe(document.body, { childList: true, subtree: true, characterData: true });\napply();"
}
ANSWER
