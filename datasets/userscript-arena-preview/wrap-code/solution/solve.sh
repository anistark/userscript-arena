#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://github.com/*"
  ],
  "css": "",
  "js": "// GitHub's code view keeps line numbers, code and a selection layer in separate layers, so CSS that wraps the code alone\n// puts the numbers beside the wrong lines. GitHub has its own 'Wrap lines' option in the file's menu: switch it on whenever\n// a code view appears unwrapped, including files opened in-app.\nconst sleep = (ms) => new Promise((r) => setTimeout(r, ms));\nlet busy = false;\nconst wrap = async () => {\n  if (busy || !document.querySelector('.react-line-number[data-line-number]')) return;\n  const btn = [...document.querySelectorAll('button[data-testid^=\"more-file-actions-button\"]')].find((b) => b.getBoundingClientRect().width > 0);\n  if (!btn) return;\n  busy = true;\n  try {\n    btn.click();\n    let item = null;\n    for (let i = 0; i < 20 && !item; i++) { await sleep(100); item = [...document.querySelectorAll('[role=menuitemcheckbox]')].find((x) => /wrap lines/i.test(x.textContent)); }\n    if (item && item.getAttribute('aria-checked') !== 'true') item.click();\n    else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));\n    await sleep(300);\n    if (document.querySelector('[role=menuitemcheckbox]')) btn.click(); // close the menu if it stayed open\n  } finally { busy = false; }\n};\n// The option is kept in localStorage, so later visits start wrapped. Check after each change of address as well.\nlet last = '';\nsetInterval(() => {\n  const wrapped = (() => { try { return JSON.parse(localStorage.getItem('codeView.codeWrapping')) === true; } catch { return false; } })();\n  if (location.href !== last || !wrapped) { last = location.href; if (!wrapped) wrap(); }\n}, 700);"
}
ANSWER
