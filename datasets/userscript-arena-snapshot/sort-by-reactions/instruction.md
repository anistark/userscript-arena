You are writing a browser extension content script for a user.

User's request: "Above an issue's comments, add a 'Sort by reactions' button that puts the comments with the most reactions first. Clicking it again puts them back in order."

Page: https://github.com/violentmonkey/violentmonkey/issues/1934 (a GitHub issue thread with about 170 comments). A trimmed snapshot of the page's rendered DOM at a 1400x900 viewport is at /app/snapshot.html. Scripts, styles and SVG internals were removed, long text was cut, and runs of more than 8 same-tag siblings were collapsed into a comment. Read the whole file before answering.

How your answer runs: the extension injects it the way a Manifest V3 extension injects a content script: in an isolated world, at document idle, on every page load matching `match`. No extension APIs and no network requests are allowed.

Answer format: write a JSON object to /app/answer.json with keys "match" (array of URL match patterns), "css" (string) and "js" (string, may be empty).

Work only from the snapshot file. You have no network access.
