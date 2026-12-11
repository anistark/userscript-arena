#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://en.wikipedia.org/wiki/*"
  ],
  "css": ".mw-parser-output div:has(> table.wikitable) { overflow: visible !important; }\n.mw-parser-output table.wikitable > thead { position: sticky; top: 0; z-index: 3; }\n.mw-parser-output table.wikitable:not(:has(> thead)) > tbody > tr:first-child:not(:has(> td)) > th { position: sticky; top: 0; z-index: 3; }",
  "js": ""
}
ANSWER
