# Side effects

Whether each published answer left the rest of the page alone, for the runs scored before the verifier checked it (#9).

`runs.json` is written by `just side-effects`, which loads each task's page with the run's stored answer and runs `harness/side-effects.mjs`. No model ran again and no score changed. It has one entry per run, by run id (job and trial):

- **count:** visible elements the answer hid, removed or reworded that the task's reference answer leaves alone
- **kinds:** the count by kind
- **allowed:** elements it changed that the reference changes too
- **items:** the first five side effects: what happened, where on the page, which element and its text
- **checked: false:** the check couldn't run fairly, and `why`

The pages are live, so the check sees them as they were on the day it ran, not on the day the run was scored. A side effect has to show up on two page loads to count.

`just site-data` reads this file for runs whose own verifier output has no `sideEffects`. Runs scored from Dec 21, 2026 on carry their own.

## Dec 21, 2026

All 1,843 published answers were checked. 9 have side effects: 4 of the 878 perfect runs and 5 of the other 965. Each flag was read by hand. An earlier pass flagged more, and reading those led to fixes in the check (content rebuilt by the script, or unloaded by the site while off screen) and to a `may_change` list on three tasks.
