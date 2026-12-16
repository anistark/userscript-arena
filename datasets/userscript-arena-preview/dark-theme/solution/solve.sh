#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://en.wikipedia.org/wiki/*"
  ],
  "css": "html { filter: invert(1) hue-rotate(180deg); background: #fff; }\nimg, video, picture, .mw-file-element { filter: invert(1) hue-rotate(180deg); }",
  "js": ""
}
ANSWER
