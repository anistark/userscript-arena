# V0 and the first model comparison (Dec 7, 2026, archived)

Whether the idea works at all. Five requests on Wikipedia, Discourse and GitHub (t1 to t5), each with a hand-written naive script and a sturdy one, replayed through reloads, scrolling, re-renders and in-app navigation. The naive scripts broke and the sturdy ones held, and short JavaScript checks agreed with the screenshots.

Then Haiku 5.5, Sonnet 5.5 and Opus 5.5 each solved the five requests once from a DOM snapshot, with no preview: 15 runs.

- `scripts/` the hand-written naive and sturdy scripts
- `screenshots/` before and after captures used to check the JavaScript checks
- `compare/` the model comparison: snapshots, the models' answers (`subs/`), the scorer (`score.mjs`, `cdp.mjs`, `match.mjs`, `entry.mjs`), the clipboard stub and the results

Scored outside Harbor with an earlier scorer, so the numbers aren't comparable with the current runs.
