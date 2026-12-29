#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://meta.discourse.org/*"
  ],
  "css": "#ua-author-only { position: fixed; right: 24px; bottom: 24px; z-index: 900; padding: 8px 14px; border: 1px solid var(--primary-low-mid, #aaa); border-radius: 6px; background: var(--secondary, #fff); color: var(--primary, #222); font: inherit; cursor: pointer; }\n#ua-author-only[aria-pressed=\"true\"] { background: var(--tertiary, #08c); color: var(--secondary, #fff); }\nhtml.ua-author-only .topic-post:not(.topic-owner) { display: none !important; }",
  "js": "// Discourse marks each of the author's posts with topic-owner, on every post it draws, so one class on the page is enough: posts\n// that arrive later are covered. The class goes on <html>, which Discourse doesn't redraw, and is dropped when the topic changes.\nconst button = document.createElement('button');\nbutton.type = 'button';\nbutton.id = 'ua-author-only';\nbutton.textContent = 'Author only';\nconst topic = () => (location.pathname.match(/^\\/t\\/(?:[^/]+\\/)?(\\d+)/) || [])[1] || null;\nlet at = null;\nconst set = (on) => { document.documentElement.classList.toggle('ua-author-only', on); button.setAttribute('aria-pressed', String(on)); };\nbutton.addEventListener('click', () => set(!document.documentElement.classList.contains('ua-author-only')));\nconst sync = () => {\n  const now = topic();\n  if (now !== at) { at = now; set(false); }\n  if (now && !button.isConnected) document.body.append(button);\n  if (!now && button.isConnected) button.remove();\n};\nsetInterval(sync, 250);\nsync();"
}
ANSWER
