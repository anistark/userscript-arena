# Contributing

Userscript Arena gets better with more tasks, sharper checkers and more models. Contributions of any size are welcome, from a typo to a new task.

## Licensing, in one paragraph

Code is under [Apache-2.0](LICENSE) and data under [CC BY 4.0](DATA_LICENSE.md). What you contribute comes in under the same terms it goes out under: Apache-2.0 for code, CC BY 4.0 for data. You keep your copyright, and there is no agreement to sign.

## Ways to help

| Lane | What it involves | Where |
|---|---|---|
| New tasks | A request a real user would type, the events that break naive scripts, and the trap that makes it hard | `tasks/<id>/` |
| Checker fixes | A checker that passes a broken script or fails a working one | `tasks/<id>/check.mjs`, or `harness/scorers/` for the first 8 tasks |
| Model runs | Runs for a model or agent that isn't covered yet, added to the runs table | [Run your own experiments](README.md#run-your-own-experiments), [Adding your runs](#adding-your-runs) |
| Failure modes | Reading runs and naming why they failed | `site/explorer/failure-modes.json` |
| The website | Anything on the public site | `site/` |

Not sure where to start? Open an issue describing what you want to do, and someone will point you at the right files.

## Adding a task

Use the "New task" issue template to propose it first, so nobody builds the same thing twice. A task is a folder in `tasks/`:

- `source.toml`: the request exactly as the model sees it, the page, the events in order, the trap, the pass rule, and which answers should pass
- `snapshot.html`: a trimmed DOM snapshot of the page at 1400×900, taken with `node scripts/snapshot.mjs <url> tasks/<id>/snapshot.html`
- `check.mjs`: the pages to visit, the events and the checks, run by the shared runner in `harness/lib/runner.mjs` (set `scorer = "module"` in `source.toml`). `tasks/curly-quotes/check.mjs` is a short example to copy
- `answers/`: a reference answer that passes every event, and at least one naive answer that fails one

Try a check on its own while you write it:

```sh
node harness/scorers/module.mjs <id> tasks/<id>/answers/reference.json
```

Then regenerate the datasets and run the self-test:

```sh
just datasets
```

```sh
just selftest
```

The reference answer must pass every event and every other answer must fail at least one. A good task:

- **Reads like a real request.** Plain words, no selectors, no hints about reloads or re-renders.
- **Has a trap.** Something that only shows up after injection: a re-render, a lazy load, a computed-CSS cap. If a one-line CSS rule passes every event, it's a control task, and that's fine as long as it's labelled one.
- **Checks from the user's side.** The checker looks at what a user would see, not at which selector the script used.
- **Uses a page that can be redistributed.** Wikipedia, openly licensed sites, or an app the project hosts. Record the source's license as `snapshot_license` in `source.toml`. Don't snapshot pages behind a login or pages with personal data.

## Fixing a checker

Add the answer that exposed the bug to `tasks/<id>/answers/` with its expected result in `source.toml`, fix the scorer, and run the self-test. Then add an entry to the research log (`site/src/_data/researchLog.json`, kind `checker`) saying what was wrong and what changed. If published results move, say so in the entry.

## Model runs

Runs are scored in Harbor so every result goes through the same verifier. [Run your own experiments](README.md#run-your-own-experiments) in the README walks through setup, a first run, a full run, other agents and viewing the results. A run that used something the task doesn't offer (a browser in the snapshot condition, the web, files outside its folder) is left out of the results, not fixed up.

## Adding your runs

Every run goes in the [Runs so far](README.md#runs-so-far) table in the README, so the table stays a full record of what has been run. A row names the run and links to its results on the website. It doesn't list scores: those live on the site.

1. **Run the current datasets.** Regenerate them first with `just datasets` so you score against the current checkers. Run every task, ideally in both conditions with three samples each (`-k 3`). A smaller run is welcome too, as long as its row says so.
2. **Leave out trials that broke the rules.** Read each trial's steps. A trial that used something its task doesn't offer is left out.
3. **Add one row for the run**, newest first:
   - **Run:** a short name, such as "Codex, GPT models".
   - **Date:** the day the run was scored, as YYYY-MM-DD.
   - **What ran:** the agent, the models, the conditions, and the tasks × samples.
   - **Trials:** trials counted out of trials made.
   - **Results:** leave it as "pending". A maintainer fills in the website links once the run is on the site.
   - **Run by:** your GitHub username.
4. **Open a pull request** with the row. Attach or link the job folders from `jobs/`, which hold every trial's answer, trajectory and verifier output. Remove anything private from them first, such as local paths in the trajectories.

A maintainer checks the job folders, adds the run to the website's leaderboard and explorer, and links it from your row. If a checker fix later changes the scores, the change goes in the research log.

## Pull requests

- Keep each pull request to one change: one task, one fix.
- Run `just check` for website changes and `just selftest` for task or harness changes.
- Write prose without semicolons or em and en dashes, to match the rest of the project.
- Be kind in reviews. Everyone here is volunteering their time.
