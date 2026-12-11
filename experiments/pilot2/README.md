# Two-task pilot (Dec 8, 2026, archived)

Two harder tasks, four models (Opus 5.5, Fable 5.2, Sonnet 5.5, Haiku 5.5), three runs each, DOM snapshot only: 24 runs.

- **dates** on Discourse: show each post's exact date and time in place of the short date.
- **sticky** on Wikipedia: keep table headings visible while scrolling through long tables.

- `prompts.md` the prompts, identical across models and runs
- `snapshots/` and `snapshot2.mjs` the page snapshots and the script that took them
- `subs/` the models' answers
- `refs/` the reference answer and the wrong answers the checker must fail
- `score2.mjs` the scorer, and `results/` its output

Scored outside Harbor with an earlier scorer, so the numbers aren't comparable with the current runs.
