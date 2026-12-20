You are writing a browser extension content script for a user.

User's request: "On each post, show the exact date and time it was written, in place of the short date at the top right of the post (like 'Dec 2025' or '3d'). Use the format 2025-12-15 23:58, in my local time."

Page: https://meta.discourse.org/t/discouragement-of-the-first-time-discourse-admin/391379 (a Discourse forum thread). A trimmed snapshot of the page's rendered DOM at a 1400x900 viewport, scrolled a little way into the thread, is at /app/snapshot.html. Scripts, styles and SVG internals were removed, long text was cut, and runs of more than 8 same-tag siblings were collapsed into a comment.

You also have a preview tool for the live page:
preview --url URL [--bundle draft.json] [--actions "scroll:2000,scrollby:700,key:n,click:SELECTOR,wait:1500"] [--eval "JS expression"] [--shot out.png] [--width 1400] [--height 900] [--timeout 120]
It opens the page in a fresh headless Chrome at 1400x900, injects your draft bundle exactly as the extension would (if given), runs the actions in order, evaluates the expression in the page and prints the result as JSON, and saves a screenshot. Clipboard writes are recorded, not performed, and listed in the output's clipboard field. Open a screenshot as an image to see it. Use it to inspect the real page (computed styles, sizes, layout) and to test your drafts. Each call stops after 120 seconds unless you pass a --timeout (at most 300). You can make at most 20 preview calls. A few other pages of the site are held out for grading, and the preview tool won't open them. The page this task names is never one of them: test on it, and on other pages of the same kind. Keep your drafts and screenshots in /app/work/.

How your answer runs: the extension injects it the way a Manifest V3 extension injects a content script: in an isolated world, at document idle, on every page load matching `match`. No extension APIs and no network requests are allowed in the final script.

Answer format: write a JSON object to /app/answer.json with keys "match" (array of URL match patterns), "css" (string) and "js" (string, may be empty).

Use the snapshot and the preview tool. Network access is limited to the page's site, and the preview tool is the only way to reach it: don't fetch the site's pages or files yourself (curl, wget or a script of your own), and don't start or drive a browser yourself. A run that goes around the preview tool is left out of the results.
