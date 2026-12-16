#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://meta.discourse.org/*"
  ],
  "css": "",
  "js": "// Keep a short bar under the header with the opening of the topic's first post. The first post isn't loaded when a topic\n// opens partway down, so remember it whenever it is rendered. On a full page load the description tag holds the same\n// opening, but in-app navigation leaves that tag describing the first topic, so trust it only for the topic it loaded with.\nconst loadedTopic = (location.pathname.match(/^\\/t\\/[^/]+\\/(\\d+)/) || [])[1];\nconst metaText = (document.querySelector('meta[name=\"description\"]') || {}).content || '';\nconst firstOf = {};\nif (loadedTopic && metaText) firstOf[loadedTopic] = metaText;\nconst bar = document.createElement('div');\nbar.style.cssText = 'position: fixed; left: 50%; transform: translateX(-50%); top: 64px; z-index: 900; max-width: 720px; width: calc(100% - 40px); padding: 6px 12px; font-size: 13px; line-height: 1.4; background: var(--secondary, #fff); color: var(--primary, #222); border: 1px solid rgba(128,128,128,.35); border-radius: 6px; box-shadow: 0 2px 6px rgba(0,0,0,.12); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: none;';\ndocument.body.appendChild(bar);\nconst update = () => {\n  const tid = (location.pathname.match(/^\\/t\\/[^/]+\\/(\\d+)/) || [])[1];\n  if (!tid) { bar.style.display = 'none'; return; }\n  const p1 = document.querySelector('#post_1 .cooked');\n  if (p1) {\n    const c = p1.cloneNode(true);\n    c.querySelectorAll('aside.onebox, .lightbox-wrapper, img').forEach((e) => e.remove());\n    firstOf[tid] = c.textContent.replace(/\\s+/g, ' ').trim();\n  }\n  const text = firstOf[tid];\n  if (!text) { bar.style.display = 'none'; return; }\n  bar.textContent = text.slice(0, 200);\n  bar.style.display = 'block';\n};\nsetInterval(update, 400);"
}
ANSWER
