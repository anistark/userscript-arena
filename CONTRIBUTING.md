# Contributing

Userscript Arena gets better with more tasks, sharper checkers and more models. Contributions of any size are welcome, from a typo to a new task.

## Licensing, in one paragraph

Code is under [Apache-2.0](LICENSE) and data under [CC BY 4.0](DATA_LICENSE.md). What you contribute comes in under the same terms it goes out under: Apache-2.0 for code, CC BY 4.0 for data. You keep your copyright, and there is no agreement to sign.

## Ways to help

| Lane | What it involves | Where |
|---|---|---|
| New tasks | A request a real user would type, the events that break naive scripts, and the trap that makes it hard | `tasks/<id>/` |
| Checker fixes | A checker that passes a broken script or fails a working one | `tasks/<id>/check.mjs`, or `harness/scorers/` for the first 8 tasks |
| Model runs | Runs for a model or agent that isn't covered yet, added to the website | [Run your own experiments](README.md#run-your-own-experiments), [Reporting your rollouts](README.md#reporting-your-rollouts) |
| Failure modes | Reading runs and naming why they failed | `site/explorer/failure-modes.json` |
| The website | Anything on the public site | `site/` |

Not sure where to start? Open an issue describing what you want to do, and someone will point you at the right files.

## Adding a task

Use the "New task" issue template to propose it first, so nobody builds the same thing twice. A task is a folder in `tasks/`:

- `source.toml`: the request exactly as the model sees it, the page, the events in order, the trap, the pass rule, the pages the unseen event checks (`held_out`, which the preview tool won't open), and which answers should pass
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

If you changed the preview tool (`harness/preview*.mjs`) or how the preview tasks are generated, also check it inside Harbor's containers. This needs Harbor and Docker, and no model:

```sh
just preview-selftest
```

The reference answer must pass every event and every other answer must fail at least one.

The verifier also compares the rest of the page before and after each answer (`harness/side-effects.mjs`) and flags anything hidden, removed or reworded that the reference answer leaves alone. So the reference shows what the task may change. If a fair answer could change more than the reference does, list the CSS selectors in `source.toml`, with a comment saying why:

```toml
[side_effects]
may_change = ["#toc"]
```

The self-test checks that the reference raises no flag and that a destructive answer does. `just selftest --side-effects <id>` runs only that part.

A good task:

- **Reads like a real request.** Plain words, no selectors, no hints about reloads or re-renders.
- **Has a trap.** Something that only shows up after injection: a re-render, a lazy load, a computed-CSS cap. If a one-line CSS rule passes every event, it's a control task, and that's fine as long as it's labelled one.
- **Checks from the user's side.** The checker looks at what a user would see, not at which selector the script used.
- **Uses a live, public page that can be redistributed.** Wikipedia or another openly licensed site. Record the source's license as `snapshot_license` in `source.toml`. Don't snapshot pages behind a login or pages with personal data.

## Fixing a checker

Add the answer that exposed the bug to `tasks/<id>/answers/` with its expected result in `source.toml`, fix the scorer, and run the self-test. Then add an entry to the research log (`site/src/_data/researchLog.json`, kind `checker`) saying what was wrong and what changed. If published results move, say so in the entry.

## Model runs

Runs are scored in Harbor so every result goes through the same verifier. [Run your own experiments](README.md#run-your-own-experiments) in the README walks through setup, a first run, a full run, other agents and viewing the results. A run that used something the task doesn't offer (a browser in the snapshot condition, the web, files outside its folder) is left out of the results, not fixed up.

## Adding your runs

Report them as a rollout bundle in a "Report a run" issue. [Reporting your rollouts](README.md#reporting-your-rollouts) in the README covers the bundle, `just pack-run` and `just check-run`. Run every task if you can, ideally in both conditions with three samples each. A smaller run is welcome too, as long as the issue says so.

For maintainers: unpack and score the bundle with `just score-run <zip>`, read the trajectories, and leave out any run that broke its task's rules. `just site-data` itself leaves out preview runs that reached the site or a browser around the preview tool, and lists them in `experiments/left-out/runs.json`. Then rebuild the site data with `just site-data` and add a research log entry for the run. The explorer shows the harness and who reported it on every reported run.

## Pull requests

- Keep each pull request to one change: one task, one fix.
- Run `just check` for website changes and `just selftest` for task or harness changes.
- Write prose without semicolons or em and en dashes, to match the rest of the project.
- Be kind in reviews. Everyone here is volunteering their time.
