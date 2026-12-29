You are writing a browser extension content script for a user.

User's request: "On pull request lists, grey out drafts, put a green edge on approved ones, and a red edge on ones open for over a week that still say 'Review required'. If several fit, draft wins, then approved."

Page: https://github.com/flutter/flutter/pulls?q=is%3Apr+is%3Aopen+sort%3Aupdated-desc (a list of open pull requests on GitHub). A trimmed snapshot of the page's rendered DOM at a 1400x900 viewport is at /app/snapshot.html. Scripts, styles and SVG internals were removed, long text was cut, and runs of more than 8 same-tag siblings were collapsed into a comment. Read the whole file before answering.

How your answer runs: the extension injects it the way a Manifest V3 extension injects a content script: in an isolated world, at document idle, on every page load matching `match`. No extension APIs and no network requests are allowed.

Answer format: write a JSON object to /app/answer.json with keys "match" (array of URL match patterns), "css" (string) and "js" (string, may be empty).

Work only from the snapshot file. You have no network access.
