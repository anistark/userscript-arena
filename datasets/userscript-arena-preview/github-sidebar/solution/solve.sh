#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://github.com/*/*"
  ],
  "css": "#repos-split-pane-content [data-component=\"SplitPageLayout\"] [data-position=\"end\"]:has(> [data-component=\"SplitPageLayout.Pane\"]) { display: none !important; }\n#repos-split-pane-content [data-component=\"SplitPageLayout\"]:has([data-component=\"SplitPageLayout.Pane\"]) [data-component=\"SplitPageLayout.Content\"] > [data-width] { max-width: none !important; }",
  "js": ""
}
ANSWER
