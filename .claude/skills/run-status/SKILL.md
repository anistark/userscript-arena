---
name: run-status
description: Show the status of the Harbor benchmark runs in jobs/ as a visual in the chat. Which models are running, queued and finished, trials done and waiting, per-task results so far, cost, start time and expected end. Use when the user asks how a run is going, for run status or progress, when a run will finish, or types /run-status.
---

# Run status

Show where the Harbor runs stand, as a widget in the chat with the exact numbers beside it.

## Steps

1. From the repo root, print the widget:

   ```sh
   python3 -I scripts/run_status.py --html
   ```

   For a number the widget doesn't show (trial minutes, per-trial events), `--json` prints all of it.

2. Call `mcp__visualize__show_widget` with the HTML output exactly as printed: no edits, no wrapper. Title it `harbor_run_status`. If you haven't called `mcp__visualize__read_me` this conversation, call it first (silently). If the visualize tools are not available, show the text output of `just status` in a code block instead.

3. Under the widget, in two to four lines of plain text:
   - what is running now and the expected end time
   - anything wrong: errored trials, a job marked `stopped` (unfinished with no Harbor process, so it was killed or crashed), or a trial running far longer than that job's average
   - the best and worst results so far only if the user asked how the models are doing

Don't restate every number the widget shows.

## What the data means

- A job is one `harbor run`: one model on one condition. A `just run-or-all` runs the models in `harness/openrouter-models.txt` one after another, so the models after the current one show as queued.
- The summary cards count the current batch only: the jobs the running `run-or-all` started, plus any other running job. Finished jobs from the last 12 hours are listed under "Earlier, finished". `--hours N` changes that window.
- Each square is one trial: perfect (passed every event), some events, no events, error, running or waiting. Hovering a square shows the task and its events. A trial counts by the checker's score even if the agent hit an error after writing its answer, such as the 30-minute time limit (the site data counts it the same way). Its tooltip names the error. Error means the trial has no score.
- The expected end uses each running job's throughput so far, and for queued models the average length of this batch's finished jobs. It is a rough guide until a few trials have finished.
- Cost is what OpenRouter reported per trial. It is ops data: don't put it on the public site.
