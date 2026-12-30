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

## Dec 28, 2026, second round

- **copy-with-source:** only copies made by the script itself were recorded, so an answer that changes the code just before MDN's own Copy button copies it was marked as copying nothing. The page's copies are now recorded in the same log, in order, and the last copy after the click is graded. The checker also waits until a button works (MDN fills in what it copies a little after drawing it) and holds still, and clicks again if the page moved under the click.
- **fold-references:** the task asks for the References list, but the checker wanted every list folded, separate notes included. Now the article's longest list has to fold, and a notes list may be folded or left alone. Three more mistakes are fixed: a list hidden with `hidden="until-found"` or `content-visibility` was read as open, an address that names an entry (left by the citation click) could open the list on reload and back, and only one button for all the lists was accepted. An entry of one line at the very top of the window, where the browser's own jump puts it, now counts as on screen.
- **table-csv:** the Formula One table has a hidden row with no cells, and the checker wanted a line for it. Names stacked in one cell had to run together ("NepalChina"), so "Nepal; China" failed. Rows a reader can't see, blank lines and such separators are now ignored.
- **copy-post-link:** a link to the first post had to end in "/1". The forum's own copy button leaves the number off, so a link without it now counts for the first post. An answer that presses the forum's button is now seen too.

Some answers were scored once more, under the rules above:

- **fold-references** and **copy-with-source:** all of them, because the one-line entry and the button that isn't ready yet were found after the first pass. Then three answers of each, where a page didn't load.
- **copy-post-link:** three answers where a page didn't load, and one where Chrome didn't start.

`just drift apply` now also refuses an answer whose scorer crashed, which would otherwise read as every event failing.

## Dec 30, 2026

Nine runs of the tougher tasks. Unlike the rounds above, only the runs that the mistakes could touch were scored again. They were found by reading every recorded result of the two tasks with the old and the new checker. The tasks' reference answers pass with the new checkers.

- **age-on-dates:** one article already gives the age after a date ("On November 18, 2010, aged 80"), and a script that left it at that was marked as missing an age. Two runs.
- **browser-check:** "No prefix or flag is required" was read as "only behind a flag", and so was "No (from 17 (only behind a flag))", which is a plain no for version 15. "Safari 15: no, not supported in Safari 15" made the checker read the whole answer backwards. Three runs. Seven passes with long texts were scored again as a check and all still pass.
- **The page stopped responding:** four runs of one model were first scored on pages that hung. Scored again, all four scripts run normally. Why the pages hung isn't known.
