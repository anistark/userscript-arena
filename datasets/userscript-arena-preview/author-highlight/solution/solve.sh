#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://meta.discourse.org/*"
  ],
  "css": ".topic-post.topic-owner > article { background: rgba(255, 191, 0, 0.15) !important; box-shadow: inset 4px 0 0 #f0a020 !important; }",
  "js": ""
}
ANSWER
