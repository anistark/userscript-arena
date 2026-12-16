#!/bin/bash
# Oracle: write the task's reference answer.
set -euo pipefail
cat > /app/answer.json <<'ANSWER'
{
  "match": [
    "https://meta.discourse.org/*"
  ],
  "css": "/* The posts and the timeline share a grid: give the posts the whole row and drop the timeline */\n.container.posts { grid-template-columns: minmax(0, 1fr) !important; }\n.topic-navigation, .timeline-container { display: none !important; }\n.container.posts > .posts, .posts-wrapper, .topic-area, .topic-post, .topic-post article, .topic-body { max-width: none !important; }\n.topic-body { width: auto !important; flex: 1 1 auto; }",
  "js": ""
}
ANSWER
