You are writing a browser extension content script for a user.

User's request: "When a comment quotes an earlier one, add a 'See original' link to the quote that takes me to the comment it's from. No link if that isn't in the thread."

Page: https://github.com/Tampermonkey/tampermonkey/issues/644 (a GitHub issue thread with 67 comments). A trimmed snapshot of the page's rendered DOM at a 1400x900 viewport is at /app/snapshot.html. Scripts, styles and SVG internals were removed, long text was cut, and runs of more than 8 same-tag siblings were collapsed into a comment. Read the whole file before answering.

How your answer runs: the extension injects it the way a Manifest V3 extension injects a content script: in an isolated world, at document idle, on every page load matching `match`. No extension APIs and no network requests are allowed.

Answer format: write a JSON object to /app/answer.json with keys "match" (array of URL match patterns), "css" (string) and "js" (string, may be empty).

Work only from the snapshot file. You have no network access.
