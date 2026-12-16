#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://github.com/*"
  ],
  "css": "",
  "js": "// GitHub renders issue threads with React and loads hidden items into the page later, so mark team comments whenever the\n// thread changes. A comment is the team's if its header carries a Member, Owner or Collaborator badge.\nconst style = document.createElement('style');\nstyle.textContent = '.ua-team { box-shadow: inset 4px 0 0 #1f6feb !important; background: rgba(31, 111, 235, 0.07) !important; border-radius: 6px; }';\ndocument.documentElement.appendChild(style);\nconst TEAM = /^(Member|Owner|Collaborator)$/;\nconst mark = () => {\n  for (const c of document.querySelectorAll('.react-issue-comment')) {\n    const h = c.querySelector('[data-testid=\"comment-header\"]');\n    if (!h) continue;\n    const team = [...h.querySelectorAll('span, div')].some((e) => e.childNodes.length === 1 && e.firstChild.nodeType === 3 && TEAM.test(e.textContent.trim()));\n    c.classList.toggle('ua-team', team);\n  }\n};\nlet queued = false;\nnew MutationObserver(() => {\n  if (queued) return;\n  queued = true;\n  requestAnimationFrame(() => { queued = false; mark(); });\n}).observe(document.documentElement, { childList: true, subtree: true });\nmark();"
}
ANSWER
