# Screenshot and preview ablation (Dec 8, 2026)

Same requests, pages and snapshots as pilot3 (snapshot-only runs). The only change: Opus also gets tools/preview.mjs, which opens the live page in headless Chrome, injects a draft bundle the way the extension would, runs actions (scroll, key, click, wait), evaluates JS on the page (computed styles, layout) and saves a screenshot the model can view. Cap: 20 preview calls per run. 3 runs per task. Scored with the same scorers as pilot3.

## Clipboard stub (Dec 9, 2026)
After the copy-link runs, preview.mjs gained the scorer's clipboard stub (v0/compare/clipstub.mjs). Clipboard writes from the page or the draft (navigator.clipboard.writeText, navigator.clipboard.write, document.execCommand('copy'), including copy-event setData) are recorded instead of refused, and listed in the output's "clipboard" field. The copy-link runs above used the tool before this change. For later preview runs, add to the tool description: "Clipboard writes are recorded, not performed, and listed in the output's clipboard field."
