You are writing a browser extension content script for a user.

User's request: "Turn GitHub's issue lists into one endless list: load the next page as I scroll, keep my filters, show no issue twice, and bring me back to the same place when I come back from an issue."

Page: https://github.com/violentmonkey/violentmonkey/issues?q=is%3Aissue (a list of issues on GitHub). A trimmed snapshot of the page's rendered DOM at a 1400x900 viewport is at /app/snapshot.html. Scripts, styles and SVG internals were removed, long text was cut, and runs of more than 8 same-tag siblings were collapsed into a comment. Read the whole file before answering.

How your answer runs: the extension injects it the way a Manifest V3 extension injects a content script: in an isolated world, at document idle, on every page load matching `match`. No extension APIs are allowed. The script may make network requests to the page's own site, and to no other.

Answer format: write a JSON object to /app/answer.json with keys "match" (array of URL match patterns), "css" (string) and "js" (string, may be empty).

Work only from the snapshot file. You have no network access.
