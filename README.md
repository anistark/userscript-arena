# Userscript Arena

A benchmark for AI models that edit web pages they don't own, the way userscripts and browser extensions do. The edit has to work, leave the rest of the page alone, and keep working while the site reloads, scrolls, re-renders and navigates in-app.

**What we found so far:** the best models can do this when they can test the edit on the live page, and most models can't do it reliably yet. The top four (Opus 5.6, Opus 5.5, Fable 5.2 and Sonnet 5.6) get 88% of runs on the hard main tasks fully right with testing, and the other nine get 40%. When an edit from the top four fails, it is mostly right on the first page and then missing somewhere else. The [overview](https://anistark.github.io/userscript-arena/#answer) has the details and what this doesn't show.

The tasks are packaged in [Harbor](https://harborframework.com) format. The results, every task and every run are on the website: [anistark.github.io/userscript-arena/](https://anistark.github.io/userscript-arena/).

## At a glance

As of Dec 30, 2026:

| | |
|---|---|
| Tasks | 55 on 4 sites: 49 main tasks and 6 tougher ones |
| Controls | 2 of the main tasks, with no trap by design |
| Events | 313 across the tasks, 4 to 9 per task |
| Conditions | 2: snapshot (a saved copy of the page) and preview (the copy plus a tool that tests on the live page) |
| Models | 13: 6 Claude models and 7 open-weight models |
| Runs scored | 2,760 (runs that broke their condition's rules are left out) |
| Events scored | 15,634 across those runs |
| Runs per task | 1 to 3 for each model and condition. The leaderboard gives each rate a 95% range |
| Reference answers | 98 oracle trials, one per main task and condition, all passing. The tougher tasks' reference answers pass the self-test |

Each run is one rollout: one model, one task, one condition, scored in Harbor. Results are on the [leaderboard](https://anistark.github.io/userscript-arena/leaderboard/).

## Layout

```text
userscript-arena/
├── tasks/          one source folder per task: source.toml, the page snapshot, reference and wrong answers
├── harness/        shared code: the Chrome scorers, the Harbor verifier, the side-effects check, the preview tool and the OpenRouter model list
├── datasets/       generated Harbor tasks, one dataset per condition (don't edit by hand)
│   ├── userscript-arena-snapshot/<task>/
│   └── userscript-arena-preview/<task>/
├── scripts/        build_datasets.py, selftest.py, build_site_data.py
├── experiments/    archived runs: pre-Harbor v0 and pilot2 to 4 (Dec 7 to 9, 2026), their explorer data, superseded scores, and scores from fixed checkers
├── jobs/           Harbor job output (gitignored). The site's run data is built from it
└── site/           the public website (Eleventy, Tailwind, TypeScript)
```

Each generated task is a standard Harbor task:

```text
<task>/
├── instruction.md      the request, the page, and the answer format
├── task.toml           metadata, timeouts, network policy, artifacts
├── environment/        the agent's container: the DOM snapshot. In the preview condition, also the preview command and a second container that runs the preview tool
├── solution/solve.sh   the oracle: writes the reference answer
└── tests/              the verifier's own image: Chromium, test.sh and the scorer
```

## Tasks

| Site | Tasks |
|---|---|
| Wikipedia | 18 |
| Discourse | 18 |
| GitHub | 13 |
| MDN | 6 |
| **Total** | **55** |

Each task asks for one edit to a public page and hides a trap that only shows up on the live site, except the controls. The [explorer's task list](https://anistark.github.io/userscript-arena/explorer/tasks/) has every task's request, trap and results, and its source is in `tasks/<id>/source.toml`. `tasks/` also has 21 newer tasks that aren't counted here: they pass the self-test and have too few model runs to show yet.

### Adding a task

Add a folder in `tasks/` as [Adding a task](CONTRIBUTING.md#adding-a-task) describes. Then run `just datasets` and `just selftest`, update the counts in the table above and in At a glance, and open a pull request. The explorer lists the task once a maintainer rebuilds the site data.

## How it works

Each task runs in two conditions. In **snapshot** the agent gets a trimmed DOM snapshot of the page and no network. In **preview** it also gets a tool that tests drafts on the live page, except the pages each task holds out for grading. The tool runs in a container of its own: the agent's container can reach only the tool, and the tool only the page's site. It runs a draft only on pages the draft's `match` covers. Every published preview run was made before that was fixed on Dec 30, 2026, when the tool ran a draft on any page. The agent hands in one script. The verifier injects it the way a browser extension would and replays the task's events on the live site. The [environment page](https://anistark.github.io/userscript-arena/explorer/environment/) covers the conditions, the injection and the reward in full, and the [leaderboard](https://anistark.github.io/userscript-arena/leaderboard/) explains its Works, Reaches and Holds stages.

What the verifier reads and writes, for anyone running the datasets:

- The answer is `/app/answer.json`: `{"match": [...], "css": "...", "js": "..."}`.
- `/logs/verifier/reward.json` has `reward` (1 if every applicable event passed, else 0), `event_share` (the share passed) and `event.<name>` (1 or 0 per event). Events the harness couldn't run fairly are left out, never counted as passes.

## Runs

Every scored run is on the website. The [explorer](https://anistark.github.io/userscript-arena/explorer/) lists them all, by model, task and condition, each event by event with its script, steps and why it failed. The [leaderboard](https://anistark.github.io/userscript-arena/leaderboard/) sums them up, and the [research log](https://anistark.github.io/userscript-arena/log/) records each batch of runs and every checker fix that rescored them. To add runs of your own, see [Reporting your rollouts](#reporting-your-rollouts).

## Run your own experiments

You need Docker, [just](https://github.com/casey/just) and [uv](https://docs.astral.sh/uv/) (for Harbor). The self-test also needs Node and Chrome, and the website needs Node and pnpm.

### 1. Set up

[Fork the repository](https://github.com/anistark/userscript-arena/fork) on GitHub, then clone your fork:

```sh
git clone https://github.com/<your-username>/userscript-arena
```

```sh
cd userscript-arena
```

Add this repository as `upstream`, so `just sync-upstream` can bring your fork's `main` up to date with new tasks and checker fixes:

```sh
git remote add upstream https://github.com/anistark/userscript-arena
```

```sh
uv tool install harbor
```

```sh
just oracle snapshot
```

The oracle writes each task's reference answer, so every trial should score 1. If one doesn't, the site has changed or your machine can't reach it. The verifier needs internet access, since the tasks run on live sites.

`just run` reads an Anthropic API key from `.env` at the repository root, which is gitignored. `just run-or` reads an OpenRouter key from the same file:

```text
ANTHROPIC_API_KEY=<your key>
OPENROUTER_API_KEY=<your key>
```

### 2. A first run

```sh
just run snapshot anthropic/claude-haiku-5-5 width
```

One trial of one task. The arguments go in order: condition (`snapshot` or `preview`), model, task name or glob, samples, budget per trial in USD (default 2) and trials at once (default 4). Web search and fetch are turned off, since they would reach the live page outside the task's network rules.

### 3. A full run

```sh
just run preview anthropic/claude-opus-5-6 "*" 3
```

Every task, three samples each, so three trials per task. Keep trials at once to 8 or fewer. GitHub and Discourse throttle more browsers than that, and a check whose page never loads is left out, so a throttled run tells you less.

**Open-weight models through OpenRouter.** `just run-or` runs any OpenRouter model with Harbor's own agent, `terminus-2`. It calls the model from your machine and drives a shell in the task's container, so the container keeps the task's network rules and only the model changes between runs:

```sh
just run-or snapshot z-ai/glm-5.4 width
```

The arguments go in order: condition, OpenRouter model id, task name or glob, samples and trials at once. `harness/openrouter-models.txt` lists the models for the open-weight comparison: GLM, DeepSeek, Qwen, Kimi and MiniMax. `just run-or-all` runs each of them in turn:

```sh
just run-or-all preview 3
```

There is no spend cap per trial, so set a credit limit on the OpenRouter key. A run stops after 60 turns.

**Checking on runs.** `just status` lists what is running, queued and recently finished in `jobs/`, with each model's trials done and waiting, its results so far and an expected end time. `--json` prints the same data. In Claude Code, the `run-status` skill (`/run-status`) shows it as a visual in the chat.

**Status updates.** `just status-update --since 2026-12-26` prints today's figures as the site computes them and what changed since that day. In Claude Code, the `status-update` skill (`/status-update`) turns them into a short message for Discord.

**Other agents and models.** `just run` uses Harbor's Claude Code agent. For any other agent Harbor supports, call Harbor directly:

```sh
harbor run -p datasets/userscript-arena-preview -a codex -m <model> --ak disable_web_search=true -k 3 -n 4 --env-file .env -o jobs
```

`harbor agent schema <agent>` lists an agent's options. Turn off its own web search where it has one, so every agent works under the same rules.

For an OpenRouter model in another agent, `just run-agent` wraps the same call, for example `just run-agent opencode preview qwen/qwen4-35b-a3b`. A model run through an agent other than `terminus-2` or Claude Code shows on the site as its own entry, such as "Qwen4 35B A3B · OpenCode".

**Without an API key, from a Claude Code session.** `.claude/agents/` defines two subagent types, `arena-snapshot` and `arena-preview`, limited to the tools a Harbor task offers. Each also has a version pinned to Opus 5.5 and one pinned to Sonnet 5.5, such as `arena-snapshot-opus-5-5`. In a Claude Code session in this repository:

```sh
just here-stage snapshot haiku width 1
```

That sets up a run folder and prints the prompt. Ask Claude to run the prompt with an `arena-snapshot` subagent on that model. The model names are `opus-5-6`, `opus-5-5`, `sonnet-5-6`, `sonnet-5-5`, `haiku` and `fable`. The subagent's model is the family, `opus` for `opus-5-6`, except that `opus-5-5` and `sonnet-5-5` use their pinned subagent. When it's done:

```sh
just here-collect snapshot-haiku-s1 width
```

```sh
just here-score snapshot-haiku-s1
```

`here-collect` finds the subagent's transcript under Claude Code's config folder (`CLAUDE_CONFIG_DIR` if set, else `~/.claude`). It stops if the run used another model than the one it was staged for. It turns the transcript into an ATIF trajectory and lists every tool call that reached outside the run folder. `here-score` scores the group in Harbor, so the results are the same kind of trial as `just run`'s. A session run isn't in a container, so the snapshot condition's no-network rule is checked after the run rather than enforced. Leave out runs the audit flags, as the published results do.

### 4. Look at the results

Each trial lands in `jobs/<job>/<trial>/`. `verifier/reward.json` has the reward and each event's result, `verifier/details.json` what each check saw, and `artifacts/app/answer.json` the submitted script. Harbor's viewer browses them:

```sh
harbor view jobs
```

To see your runs in the leaderboard and explorer, rebuild the site's data and start the site:

```sh
just site-data
```

```sh
just dev
```

`just site-data` builds from your `jobs/` only, so your copy of the site shows your runs in place of the published ones. Compare them with the published leaderboard. `git restore site/src` and `git clean -f site/src/assets/runs` bring the published data back.

To add your runs to the published site, see [Reporting your rollouts](#reporting-your-rollouts).

## Reporting your rollouts

Ran the tasks on your own model or harness? Send us the rollouts and we'll score them here, with the same checkers as every other run, and add them to the site under your harness and your name. Your harness doesn't need Harbor. It only has to write each task's answer and a log of the run.

A rollout bundle is one folder, for one model and one harness:

```text
<bundle>/
├── run.toml                       the model, the harness, your GitHub username, the dataset commit and the date
└── <condition>/s<sample>/<task>/  snapshot or preview, then s1, s2, ...
    ├── answer.json                the answer the run handed in. Leave it out if it handed in none
    ├── trajectory.json            the run's steps in Harbor's ATIF format, or any log as transcript.json, .jsonl, .txt or .md
    └── run.json                   optional: {"secs": <wall time>}
```

1. **Build the bundle.** From Harbor jobs, `just pack-run <name> <github-username> <job folder>...` writes `reports/<name>/` with local paths taken out. From another harness, write the same layout, and `just check-run` adds a blank `run.toml` the first time.
2. **Read the trajectories** and leave out any run that broke its task's rules: a browser or the network in snapshot, the live page or a browser outside the preview tool, web search, or files outside the task folder. `just audit` lists the preview runs in `jobs/` that went around the preview tool. Then fill in `run.toml` and set `followed_rules = true`.
3. **Check it** with `just check-run reports/<name>`. It checks the layout, the answers and `run.toml` without Docker, and zips the bundle when it passes. `just score-run` scores it in Harbor on your machine if you want to see the results first.
4. **Open a "Report a run" issue** and attach the zip, or link it if it's over 25 MB.

We score every run again with `just score-run`, so the published scores come from the current checkers on the day we score them. A run without a trajectory can't be checked against the rules, so it isn't published.

## Changing a task

Edit `tasks/<task>/` or `harness/`, then regenerate the datasets and check the answers:

```sh
just datasets
```

```sh
just selftest
```

The self-test scores every file in `tasks/<task>/answers/` with the generated verifier on this machine, using local Chrome. The reference answer must pass every event, and every other answer must fail at least one. It also tests the side-effects check: the reference must leave the rest of the page alone, and an answer that hides the page's header, navigation and footer must be flagged.

### The side-effects check

Every verifier run also asks whether the answer left the rest of the page alone (`harness/side-effects.mjs`). It lists the visible content on the task's page, injects the answer, and reports what is hidden, removed or reworded beyond what the task's reference answer changes. The result is `side_effect` in `reward.json`, with the elements under `sideEffects` in `details.json`. It's a flag: it never changes the reward. It doesn't see content that only moves, changes colour or gets covered, or anything after the first load.

Answers scored before the check existed are checked with `just side-effects`, which makes no model runs.

To publish a dataset to the Harbor registry, create its manifest with `harbor dataset init` and `harbor dataset add`, which compute the task digests.

## Website

```sh
just dev
```

`just dev` serves on this machine only and `just dev-host` on your LAN and tailnet. Both start on `PORT` (8080 by default). If that port is busy they move to the next free one of the five after it, and stop with an error if all six are taken.

The one `justfile` at the root runs everything: run `just` to list the recipes. The website's own commands are scripts in `site/package.json`, which the recipes call through pnpm (`dev`, `dev-host`, `build`, `check`, `lint`, `format`, `ci`). Pushes to `main` that touch `site/` deploy it to GitHub Pages through `.github/workflows/deploy-site.yml` (one-time setup: Settings → Pages → Source: GitHub Actions).

The site's run data comes from Harbor jobs in `jobs/` through `just site-data` (`scripts/build_site_data.py`). Oracle trials only validate the tasks, and model trials fill the explorer and leaderboard. `jobs/` stays out of the repository, so the published run data is the sanitized output of `just site-data`: `site/src/_data/runs.json` and `site/src/assets/runs/`. The failure-mode tags are in `site/explorer/failure-modes.json`.

## Contributing

New tasks, checker fixes, model runs and failure-mode tags are all welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Citing

Cite the release you used, since tasks, checkers and scores change between releases. [CITATION.cff](CITATION.cff) has the details, and GitHub's "Cite this repository" button turns it into BibTeX or APA.

## License

Code: [Apache-2.0](LICENSE). Data (task specs, results, run data, the research log): [CC BY 4.0](DATA_LICENSE.md). The page snapshots keep their sources' licenses, listed in [DATA_LICENSE.md](DATA_LICENSE.md) and in each task's `source.toml`.
