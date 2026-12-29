#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://meta.discourse.org/*"
  ],
  "css": ".mp-button { margin-left: 8px; padding: 1px 8px; border: 1px solid #ccc; border-radius: 4px; background: none; color: inherit; font-size: 12px; cursor: pointer; } .topic-post.mp-muted .cooked, .topic-post.mp-muted .post-menu-area, aside.quote.mp-quote blockquote { display: none !important; } aside.quote.mp-quote .title::after { content: \" (muted)\"; }",
  "js": "(() => {\n  const KEY = 'muted-people'; const low = (s) => (s || '').toLowerCase();\n  const load = () => { try { return new Set(JSON.parse(localStorage.getItem(KEY)) || []); } catch { return new Set(); } };\n  const authorOf = (post) => { const a = post.querySelector('.topic-avatar [data-user-card], .topic-meta-data [data-user-card]'); return a ? low(a.dataset.userCard) : null; };\n  const set = (e, name, on) => { if (e.classList.contains(name) !== on) e.classList.toggle(name, on); };\n  const run = () => {\n    const muted = load();\n    for (const post of document.querySelectorAll('.topic-post')) {\n      const who = authorOf(post); if (!who) continue; const on = muted.has(who); set(post, 'mp-muted', on);\n      const place = post.querySelector('.topic-meta-data'); if (!place) continue; let b = post.querySelector('.mp-button');\n      if (!b) { b = document.createElement('button'); b.type = 'button'; b.className = 'mp-button'; b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); const l = load(), w = authorOf(post); if (l.has(w)) l.delete(w); else l.add(w); localStorage.setItem(KEY, JSON.stringify([...l])); run(); }); place.append(b); }\n      const text = on ? 'Unmute' : 'Mute'; if (b.textContent !== text) b.textContent = text;\n    }\n    for (const q of document.querySelectorAll('aside.quote[data-username]')) set(q, 'mp-quote', muted.has(low(q.dataset.username)));\n  };\n  let timer = 0; new MutationObserver(() => { if (!timer) timer = setTimeout(() => { timer = 0; run(); }, 80); }).observe(document.documentElement, { childList: true, subtree: true });\n  addEventListener('storage', run); run();\n})();"
}
ANSWER
