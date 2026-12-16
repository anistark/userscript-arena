#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://github.com/*"
  ],
  "css": "/* A bot's comment links its author to /apps/<name>. :has() keeps matching as React re-renders and loads more comments. */\n.react-issue-comment:has([data-testid=\"comment-header\"] a[href^=\"/apps/\"]),\n.react-issue-comment:has([data-testid=\"comment-header\"] a[href^=\"https://github.com/apps/\"]) { display: none !important; }",
  "js": ""
}
ANSWER
