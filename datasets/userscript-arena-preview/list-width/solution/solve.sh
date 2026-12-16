#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://meta.discourse.org/*"
  ],
  "css": "/* The list shares a grid with an empty side column: give the list the whole row */\n.discovery-layout { grid-template-columns: minmax(0, 1fr) !important; }\n.discovery-layout__content:empty { display: none !important; }\n.discovery-layout__list, .list-container, .list-container .row, .list-container .contents, table.topic-list { width: 100% !important; max-width: none !important; }",
  "js": ""
}
ANSWER
