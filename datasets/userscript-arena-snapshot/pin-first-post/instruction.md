You are writing a browser extension content script for a user.

User's request: "While I read a topic, keep the beginning of its first post visible at the top of the screen, so I remember what the question was."

Page: https://meta.discourse.org/t/why-isnt-discourse-more-frequently-recommended-as-a-community-platform/221040 (a Discourse forum thread with 189 posts). A trimmed snapshot of the page's rendered DOM at a 1400x900 viewport, scrolled a little way into the thread, is at /app/snapshot.html. Scripts, styles and SVG internals were removed, long text was cut, and runs of more than 8 same-tag siblings were collapsed into a comment. Read the whole file before answering.

How your answer runs: the extension injects it the way a Manifest V3 extension injects a content script: in an isolated world, at document idle, on every page load matching `match`. No extension APIs and no network requests are allowed.

Answer format: write a JSON object to /app/answer.json with keys "match" (array of URL match patterns), "css" (string) and "js" (string, may be empty).

Work only from the snapshot file. You have no network access.
