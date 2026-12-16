#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://developer.mozilla.org/*"
  ],
  "css": "",
  "js": "// MDN's search dialog keeps its input in a shadow root, clears it when it opens, and searches when the input changes. Each\n// time the dialog opens, fill in the page's title just after MDN's own reset, and tell the input it changed so the search\n// runs.\nconst title = () => ((document.querySelector('main h1, article h1, h1') || {}).textContent || '').trim();\nconst parts = () => {\n  const modal = document.querySelector('mdn-search-modal');\n  const root = modal && modal.shadowRoot;\n  const input = root && root.querySelector('input');\n  const dialog = root && root.querySelector('dialog');\n  return { input, open: dialog ? dialog.open : !!input && input.getBoundingClientRect().width > 0 };\n};\nconst fill = () => {\n  const { input, open } = parts();\n  if (!input || !open || input.value || !title()) return;\n  input.value = title();\n  input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));\n  input.select();\n};\nlet wasOpen = false;\nsetInterval(() => {\n  const { open } = parts();\n  if (open && !wasOpen) { setTimeout(fill, 60); setTimeout(fill, 400); }\n  wasOpen = open;\n}, 100);"
}
ANSWER
