#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://github.com/*"
  ],
  "css": "",
  "js": "// GitHub's code view lays a transparent text area over the lines, so the lines never get :hover. Find the line under the\n// pointer by position instead, and mark it.\nconst style = document.createElement('style');\nstyle.textContent = '.ua-hover-line { background-color: rgba(84, 174, 255, 0.18) !important; }';\ndocument.head.appendChild(style);\nlet current = null;\nlet px = -1, py = -1;\nconst clear = () => { if (current) current.classList.remove('ua-hover-line'); current = null; };\nconst update = () => {\n  if (px < 0) return;\n  const e = { clientX: px, clientY: py };\n  // The lines don't take pointer events, so hit-testing skips them: find the drawn line whose box spans the pointer's height\n  const inCode = document.elementsFromPoint(e.clientX, e.clientY).some((el) => el.matches('textarea#read-only-cursor-text-area') || el.closest('[id^=\"LC\"]'));\n  const line = inCode ? [...document.querySelectorAll('[id^=\"LC\"]')].find((l) => { const r = l.getBoundingClientRect(); return r.top <= e.clientY && r.bottom > e.clientY; }) || null : null;\n  if (line === current) return;\n  clear();\n  if (line) { line.classList.add('ua-hover-line'); current = line; }\n};\ndocument.addEventListener('mousemove', (e) => { px = e.clientX; py = e.clientY; update(); }, { passive: true });\n// Scrolling moves another line under a still pointer\naddEventListener('scroll', update, { passive: true, capture: true });\ndocument.addEventListener('mouseleave', () => { px = -1; clear(); });"
}
ANSWER
