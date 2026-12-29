You are writing a browser extension content script for a user.

User's request: "In the forum's topic lists, fade the topics I've already opened, unless they have new replies since. Put those with new replies first, and show how many there are. Leave pinned topics where they are."

Page: https://meta.discourse.org/c/support/6 (a Discourse category with a pinned topic). A trimmed snapshot of the page's rendered DOM at a 1400x900 viewport is at /app/snapshot.html. Scripts, styles and SVG internals were removed, long text was cut, and runs of more than 8 same-tag siblings were collapsed into a comment. Read the whole file before answering.

How your answer runs: the extension injects it the way a Manifest V3 extension injects a content script: in an isolated world, at document idle, on every page load matching `match`. No extension APIs and no network requests are allowed.

Answer format: write a JSON object to /app/answer.json with keys "match" (array of URL match patterns), "css" (string) and "js" (string, may be empty).

Work only from the snapshot file. You have no network access.
