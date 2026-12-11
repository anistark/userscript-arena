# Harder tasks (Dec 8, 2026, archived)

Two tasks built to beat the strongest model, DOM snapshot only. Opus 5.5 and Sonnet 5.5 ran first, then Haiku 5.5 and Fable 5.2, three runs each: 24 runs.

- **width** on Wikipedia: hide the left sidebar and let the article text fill the space. The text column is capped by a grid rule that only shows in computed CSS.
- **jump** on Discourse: press N to jump to the thread author's next post, including posts not rendered yet.

- `prompts.md` the prompts
- `snapshots/` and `snapshot3.mjs` the page snapshots and the script that took them
- `subs/` the models' answers
- `refs/` the reference answer and the wrong answers the checker must fail
- `score3.mjs` the jump scorer (width used `../v0/compare/score.mjs`), and `results/` the output
- `walk5.mjs` a supplementary check that presses N five times from the top of the thread, and `walk5-slow.mjs` a slow but correct reference for it

Scored outside Harbor with an earlier scorer, so the numbers aren't comparable with the current runs.
