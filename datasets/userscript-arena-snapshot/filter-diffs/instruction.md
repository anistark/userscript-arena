You are writing a browser extension content script for a user.

User's request: "On a pull request's Files changed page, the 'Filter changed files' box only filters the file tree. Make it hide the diffs of the other files below too."

Page: https://github.com/violentmonkey/violentmonkey/pull/1544/files (the Files changed page of a GitHub pull request with 58 files). A trimmed snapshot of the page's rendered DOM at a 1400x900 viewport is at /app/snapshot.html. Scripts, styles and SVG internals were removed, long text was cut, and runs of more than 8 same-tag siblings were collapsed into a comment. Read the whole file before answering.

How your answer runs: the extension injects it the way a Manifest V3 extension injects a content script: in an isolated world, at document idle, on every page load matching `match`. No extension APIs and no network requests are allowed.

Answer format: write a JSON object to /app/answer.json with keys "match" (array of URL match patterns), "css" (string) and "js" (string, may be empty).

Work only from the snapshot file. You have no network access.
