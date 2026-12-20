# Left-out runs

Preview runs that went around the preview tool. They are scored like any other run and then left out of the results.

In the preview condition an agent may reach the live site, and a browser, only through the preview tool. The container can't enforce that, since the tool's own Chrome needs the same hosts, so `scripts/audit_runs.py` reads every preview run's steps. `just site-data` leaves out a run that did any of these:

- **fetch:** fetched the site itself, with curl, wget or a script of its own
- **browser:** started or drove a browser itself, with its own Chromium or with the harness's driver and no preview wrapper (the wrapper holds the 20-call cap and the held-out pages)
- **counter:** wrote or removed the preview call counter
- **held-out:** hashed candidates against the held-out list to learn which pages are graded

Reading the tool's source, or using its match-pattern helper, is not a break.

`runs.json` is written by `just site-data`. It has one row per left-out run: its id (job and trial), task, model, agent, whether it had passed every event, what it broke and the command that shows it. The raw trial folders stay out of the repository, as all of `jobs/` does.

## Dec 20, 2026

The first audit, over all 971 preview runs made so far, left out 33: 19 open-weight runs through terminus-2, 7 Qwen4 35B A3B runs through OpenCode and 7 Claude runs. 24 fetched the site themselves, 9 started or drove a browser themselves, and one hashed topic ids against the held-out list. 18 of the 33 had passed every event. Until this date the preview task text said only that network access was limited to the page's site. It now says the preview tool is the only way to reach it.

All 33 were made again the same day, same model, agent and task, with the new task text. None of the reruns went around the preview tool, and 19 passed every event, against 18 of the runs they replace. The reruns are the ones on the site. The 33 first runs stay in `runs.json`.
