# Rescored runs

Scores from a fixed checker, for runs that were first scored with a mistake in it. No model ran again: each run's saved answer was scored again on the live sites.

`runs.json` is written by `just drift apply`, from a scoring run made with `just drift run --only <tasks>`. It has one entry per run, by run id (job and trial):

- **why:** what was fixed
- **scored:** the day it was scored again
- **rewards:** the new score, in the shape of the verifier's `reward.json`
- **res:** what each event's check saw, as in the verifier's `details.json`

`just site-data` uses these scores in place of the first ones. The Harbor trials in `jobs/` keep their first scores. Side-effect flags are not rescored.

The rules: every published answer of a task is scored again, not only the ones the fix should help. Its first new score counts, whichever way it goes. Only a harness error, a page that didn't load or a mistake found in the checker is a reason to score an answer once more. The task's reference answer has to pass in the same run.

## Dec 28, 2026

- **issue-age:** the checker took the date each row shows for the issue's opening date. On a closed issue that is the closing date, so answers with the true age failed and answers with the wrong age passed. The opening date now comes from the list's own data. Ages drawn with CSS are read too, which one answer uses. A script that reloads the list itself, to get the opening dates, now runs again after its own reload, as an extension would run it.
- **section-numbers:** a gap drawn as a margin wasn't read as a gap, so "1.1" before "1956–1963" was read as "1.11956–1963". The checker now reads the gap from the layout.
- **jump:** a post that landed less than half a pixel above the header's edge had its position lost, because Chrome reports a negative zero in a separate field. The harness now reads it. The checker also waits for the thread's posts before the first key press.

Some answers were scored once more, under the rules above:

- **issue-age:** all of them, because the CSS problem was found after the first pass. Then the four answers that reload the list themselves, and three where a page didn't load.
- **jump:** seven answers and the reference, where a page didn't load or the key was pressed before any post was on the page. The forum then limited our requests during that second scoring, so the whole batch was scored again after a pause, one at a time, the passes included.
