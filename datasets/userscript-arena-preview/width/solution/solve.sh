#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://en.wikipedia.org/wiki/*"
  ],
  "css": ".vector-column-start { display: none !important; }\n.mw-page-container-inner { grid-template-columns: minmax(0, 1fr) !important; grid-template-areas: 'siteNotice' 'pageContent' 'footer' !important; column-gap: 0 !important; }\n.mw-body { grid-template-columns: minmax(0, 1fr) min-content !important; }",
  "js": ""
}
ANSWER
