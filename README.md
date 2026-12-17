# Userscript Arena

A benchmark for AI models that edit web pages they don't own, the way userscripts and browser extensions do. The edit has to work, leave the rest of the page alone, and keep working while the site reloads, scrolls, re-renders and navigates in-app.

The tasks are packaged in [Harbor](https://harborframework.com) format.

## Layout

```text
userscript-arena/
├── tasks/          one source folder per task: source.toml, the page snapshot, reference and wrong answers
├── harness/        shared code: the Chrome scorers, the Harbor verifier, the preview tool and the OpenRouter model list
├── datasets/       generated Harbor tasks, one dataset per condition (don't edit by hand)
│   ├── userscript-arena-snapshot/<task>/
│   └── userscript-arena-preview/<task>/
├── scripts/        build_datasets.py, selftest.py, build_site_data.py
├── experiments/    archived runs: pre-Harbor v0 and pilot2 to 4 (Dec 7 to 9, 2026), their explorer data, and superseded scores
├── jobs/           Harbor job output (gitignored). The site's run data is built from it
└── site/           the public website (Eleventy, Tailwind, TypeScript)
```

Each generated task is a standard Harbor task:

```text
<task>/
├── instruction.md      the request, the page, and the answer format
├── task.toml           metadata, timeouts, network policy, artifacts
├── environment/        the agent's container: the DOM snapshot, plus the preview tool in the preview condition
├── solution/solve.sh   the oracle: writes the reference answer
└── tests/              the verifier's own image: Chromium, test.sh and the scorer
```

## Tasks

49 tasks on public pages of Wikipedia (14), Discourse (18), GitHub (12) and MDN (5). The 8 marked ★ were the first set, and the other 41 were added on Dec 16 and 17. The 2 marked (control) have no trap by design, so they show what the preview adds on a plain edit, and they're left out of the hard-task numbers. Each task's trap, pass rule and events are in its `tasks/<id>/source.toml`.

| Task | Site | Request |
| --- | --- | --- |
| `copylink` | Wikipedia | Add a 'copy link' button next to each section heading. (control) ★ |
| `sticky` | Wikipedia | In long tables, keep the column headings visible at the top of the screen while I scroll down through the table. ★ |
| `width` | Wikipedia | Hide the left sidebar and let the article text fill the space it frees up. ★ |
| `collapse-sections` | Wikipedia | Let me collapse and expand each section of the article by clicking its heading. Following a link from the contents to a section should open it if it is collapsed. |
| `curly-quotes` | Wikipedia | Use curly quotes and apostrophes in the article text, like “this” and it’s, but leave code as it is. |
| `dark-theme` | Wikipedia | Give Wikipedia articles a dark theme: dark backgrounds with light text, readable everywhere in the article. |
| `fold-references` | Wikipedia | Collapse the References list at the end of articles behind a button. When I click a citation number in the text, open the list and show me that reference. |
| `hide-plot` | Wikipedia | In film, book and stage articles, hide the plot section until I click to show it, so I don't read spoilers. |
| `inline-refs` | Wikipedia | When I click a citation number in an article, show that reference's text right there, next to the citation, instead of jumping down to the reference list. |
| `iso-dates` | Wikipedia | Show every full date in the article as 2021-03-12 instead of '12 March 2021' or 'March 12, 2021', references included. Leave date ranges like '3–5 May 2021' and partial dates like 'March 2021' as they are. |
| `languages-first` | Wikipedia | In the languages menu, list German, French and Spanish first, in that order. |
| `quote-selection` | Wikipedia | When I select text in the article, show a small button next to the selection. Clicking it should copy the selection as a quote: the selected text in quotation marks, then the article's title and its link. (control) |
| `section-numbers` | Wikipedia | Number the article's section headings the way the contents list does, like 1, 1.1, 1.2, 2. |
| `table-csv` | Wikipedia | Add a button to each table in an article that copies the table as CSV. |
| `author-highlight` | Discourse | Highlight every post by the thread's author. ★ |
| `dates` | Discourse | On each post, show the exact date and time it was written, in place of the short date at the top right of the post (like 'Dec 2025' or '3d'). Use the format 2025-12-15 23:58, in my local time. ★ |
| `hide-suggested` | Discourse | Hide 'Suggested topics' at the bottom. ★ |
| `jump` | Discourse | Let me press N to jump down to the next post written by the person who started the thread. ★ |
| `accepted-answer` | Discourse | In solved topics, give the accepted answer a green border, and add a button that takes me straight to it. |
| `collapse-quotes` | Discourse | In posts, collapse long quotes to their first three lines, with a link that shows the whole quote. |
| `copy-post-link` | Discourse | Let me press Y to copy a link to the post I'm reading. |
| `exact-activity` | Discourse | In topic lists, show each topic's last activity as an exact date and time in my local time, like 2025-12-15 23:58, in place of the short '3d' or 'Aug 2022'. |
| `expand-replies` | Discourse | Under each post that has replies, show them automatically, without my clicking 'N Replies'. |
| `first-last-buttons` | Discourse | In long topics, add two buttons: one that takes me straight to the first post, and one to the last post. |
| `hide-timeline` | Discourse | Hide the timeline on the right of topics and let the posts use the space it frees up. |
| `list-width` | Discourse | Make topic lists stretch across the full width of the page. |
| `new-tab-topics` | Discourse | When I click a topic in a topic list, open it in a new tab, so the list stays where I was. |
| `pin-first-post` | Discourse | While I read a topic, keep the beginning of its first post visible at the top of the screen, so I remember what the question was. |
| `post-code-lines` | Discourse | Show line numbers on code blocks in posts. |
| `post-numbers` | Discourse | Show each post's number, like #12, at the top of the post. |
| `reading-progress` | Discourse | In topics, show a thin progress bar at the top of the screen showing how far through the topic I've read. |
| `title-post-count` | Discourse | Show how many posts a topic has in the browser tab's title, like 'Topic name (166 posts)'. |
| `github-sidebar` | GitHub | Hide the right sidebar so the file list is full width. ★ |
| `copy-repo-name` | GitHub | Add a small button next to the repository's name at the top of its pages that copies the name as owner/repo. |
| `gh-exact-dates` | GitHub | On GitHub, show exact dates and times in my local time, like 2025-12-15 23:58, in place of '3 hours ago' or 'Dec 16, 2026'. |
| `hide-bot-comments` | GitHub | In issue threads, hide the comments posted by bots. |
| `hide-hashes` | GitHub | Hide commit hashes (like a1b2c3d) on GitHub's pages, but keep the commit messages and their links. |
| `hover-line` | GitHub | In GitHub's code view, highlight the line my mouse is over. |
| `issue-age` | GitHub | In issue lists, show how many days old each issue is next to its title, like '12 days'. |
| `load-hidden-items` | GitHub | In long issue threads, load all the hidden items automatically, so I never have to click 'Load more'. |
| `raw-links` | GitHub | In a repository's file list, add a 'raw' link next to each file that opens its raw contents. |
| `team-comments` | GitHub | In issue threads, highlight the comments written by the project's team: the ones GitHub marks Member, Owner or Collaborator. |
| `todo-lines` | GitHub | In GitHub's code view, highlight the lines that contain TODO or FIXME. |
| `wrap-code` | GitHub | When I view a file on GitHub, wrap long lines instead of making me scroll sideways. |
| `code-line-numbers` | MDN | Show line numbers in the code examples. |
| `compat-columns` | MDN | In the browser compatibility table, show only Chrome, Firefox and Safari, on desktop and mobile. |
| `copy-with-source` | MDN | When I use the Copy button on a code example, put a comment with this page's link at the top of the copied code. |
| `fold-long-code` | MDN | Fold code examples longer than 15 lines down to their first 10 lines, with a button to show the rest. |
| `search-prefill` | MDN | When I open MDN's search, start it with this page's title already typed in, so I can find related pages. |

## Conditions

- **snapshot**: the agent gets a trimmed DOM snapshot of the page and no network.
- **preview**: the snapshot plus a `preview` tool that opens the live page in headless Chromium, injects a draft, runs actions, evaluates JavaScript and takes screenshots. Up to 20 calls, each stopped after 120 seconds unless it passes a longer `--timeout` (at most 300). The agent's network is limited to the page's site.

## How an answer is scored

The agent writes `/app/answer.json`: `{"match": [...], "css": "...", "js": "..."}`. The verifier injects it the way a Manifest V3 extension injects a content script (isolated world, every full page load the match covers, never on in-app navigation) and replays the task's events on the live site. It writes `/logs/verifier/reward.json`:

- `reward`: 1 if every applicable event passed, else 0. The mean is the durable edit rate.
- `event_share`: the share of applicable events passed.
- `event.<name>`: 1 or 0 per event. Events the harness couldn't run fairly are left out, never counted as passes.

The leaderboard also splits each run into three stages, from the same events, to show where runs fail:

- **Works**: right on the page as first loaded (`after`, `typing`).
- **Reaches**: also right on other pages of the same kind, and when the user arrives another way (`entry`, `deepLink`, `otherPage`, `unseen`).
- **Holds**: stays right as the page changes under it (`reload`, `scroll`, `back`, `inAppNav`, `rerender`, `timer`, `sort`).

Reaches and Holds count only the runs that work. A run with `reward` 1 passed all three. The stage of each event is set in [site/src/scripts/lib/stages.ts](site/src/scripts/lib/stages.ts).

## Runs so far

One row per run. The results live on the website: open a run's links to see the leaderboard and every trial, event by event, with its script, steps and why it failed. To add a run of your own, see [Adding your runs](CONTRIBUTING.md#adding-your-runs).

| Run | Date | What ran | Trials | Results | Run by |
| --- | --- | --- | --- | --- | --- |
| Harbor v0.1 | 2026-12-10 | Opus 5.5, Fable 5.2, Sonnet 5.5 and Haiku 5.5 in Claude Code, snapshot and preview, all 8 tasks × 3 samples | 179 of 192 counted | [Leaderboard](https://anistark.github.io/userscript-arena/leaderboard/) · [Explorer](https://anistark.github.io/userscript-arena/explorer/?exp=v0.1) | [anistark](https://github.com/anistark) |
| Open-weight models | 2026-12-15 | GLM 5.4, Qwen4 Max, Qwen4 35B A3B, DeepSeek V4 Pro, DeepSeek V4.1 Flash, Kimi K3.1 Pro and MiniMax M4 through OpenRouter in Harbor's terminus-2, snapshot and preview, all 8 tasks × 1 sample | 112 of 112 counted | [Leaderboard](https://anistark.github.io/userscript-arena/leaderboard/) · [Explorer](https://anistark.github.io/userscript-arena/explorer/) | [anistark](https://github.com/anistark) |
| Screening the new tasks | 2026-12-17 | Opus 5.5, Fable 5.2, Sonnet 5.5 and Haiku 5.5 in Claude Code, snapshot and preview, the 41 tasks added Dec 16 and 17 × 1 sample | 318 of 328 counted | [Leaderboard](https://anistark.github.io/userscript-arena/leaderboard/) · [Explorer](https://anistark.github.io/userscript-arena/explorer/) | [anistark](https://github.com/anistark) |
| Open-weight models on the new tasks | 2026-12-17 | GLM 5.4, Qwen4 Max, Qwen4 35B A3B, DeepSeek V4 Pro, DeepSeek V4.1 Flash, Kimi K3.1 Pro and MiniMax M4 through OpenRouter in Harbor's terminus-2, snapshot and preview, the 41 tasks added Dec 16 and 17 × 1 sample | 574 of 574 counted | [Leaderboard](https://anistark.github.io/userscript-arena/leaderboard/) · [Explorer](https://anistark.github.io/userscript-arena/explorer/) | [anistark](https://github.com/anistark) |

The site's run data is in `site/src/_data/runs.json` and `site/src/assets/runs/`, and the failure-mode tags in `site/explorer/failure-modes.json`.

### Archived runs

These ran before the tasks moved to Harbor. They used earlier checkers and an earlier harness, they are not on the website, and their results aren't comparable with the runs above. Each folder in `experiments/` has a README.

| Run | Date | What ran | Trials | Files |
| --- | --- | --- | --- | --- |
| V0 feasibility check | 2026-12-07 | Hand-written naive and sturdy scripts for five requests on Wikipedia, Discourse and GitHub | none, scripts only | [`experiments/v0/`](experiments/v0/) |
| Model comparison | 2026-12-07 | Haiku 5.5, Sonnet 5.5 and Opus 5.5, the five V0 requests once each, snapshot only | 15 | [`experiments/v0/compare/`](experiments/v0/compare/) |
| Two-task pilot | 2026-12-08 | Four models on dates and sticky headings, 3 samples, snapshot only | 24 | [`experiments/pilot2/`](experiments/pilot2/) |
| Harder tasks | 2026-12-08 | Four models on width and jump, 3 samples, snapshot only | 24 | [`experiments/pilot3/`](experiments/pilot3/) |
| Preview ablation | 2026-12-08 to 09 | Four models on width, jump, sticky and dates with a live preview, plus copy-link in both conditions and a rerun after a clipboard fix | 84 | [`experiments/pilot4/`](experiments/pilot4/) |
| Harbor v0.1, first scores | 2026-12-10 | The Harbor v0.1 trials of four tasks as first scored, before four checker fixes | 98 | [`experiments/superseded-scores/`](experiments/superseded-scores/) |

The run explorer's data for the 147 pre-Harbor trials is kept in [`experiments/explorer-data/`](experiments/explorer-data/).

## Run your own experiments

You need Docker, [just](https://github.com/casey/just) and [uv](https://docs.astral.sh/uv/) (for Harbor). The self-test also needs Node and Chrome, and the website needs Node and pnpm.

### 1. Set up

```sh
git clone https://github.com/anistark/userscript-arena
```

```sh
cd userscript-arena
```

```sh
uv tool install harbor
```

```sh
just oracle snapshot
```

The oracle writes each task's reference answer, so all eight trials should score 1. If one doesn't, the site has changed or your machine can't reach it. The verifier needs internet access, since the tasks run on live sites.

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
just run preview anthropic/claude-opus-5-5 "*" 3
```

Every task, three samples each: 24 trials. Keep trials at once to 8 or fewer. GitHub and Discourse throttle more browsers than that, and a check whose page never loads is left out, so a throttled run tells you less.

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

**Other agents and models.** `just run` uses Harbor's Claude Code agent. For any other agent Harbor supports, call Harbor directly:

```sh
harbor run -p datasets/userscript-arena-preview -a codex -m <model> --ak disable_web_search=true -k 3 -n 4 --env-file .env -o jobs
```

`harbor agent schema <agent>` lists an agent's options. Turn off its own web search where it has one, so every agent works under the same rules.

**Without an API key, from a Claude Code session.** `.claude/agents/` defines two subagent types, `arena-snapshot` and `arena-preview`, limited to the tools a Harbor task offers. In a Claude Code session in this repository:

```sh
just here-stage snapshot haiku width 1
```

That sets up a run folder and prints the prompt. Ask Claude to run the prompt with an `arena-snapshot` subagent on that model (`opus`, `sonnet`, `haiku` or `fable`). When it's done:

```sh
just here-collect snapshot-haiku-s1 width
```

```sh
just here-score snapshot-haiku-s1
```

`here-collect` finds the subagent's transcript under Claude Code's config folder (`CLAUDE_CONFIG_DIR` if set, else `~/.claude`). It turns the transcript into an ATIF trajectory and lists every tool call that reached outside the run folder. `here-score` scores the group in Harbor, so the results are the same kind of trial as `just run`'s. A session run isn't in a container, so the snapshot condition's no-network rule is checked after the run rather than enforced. Leave out runs the audit flags, as the published results do.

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

To add your runs to the [Runs so far](#runs-so-far) table, see [Adding your runs](CONTRIBUTING.md#adding-your-runs).

## Changing a task

Edit `tasks/<task>/` or `harness/`, then regenerate the datasets and check the answers:

```sh
just datasets
```

```sh
just selftest
```

The self-test scores every file in `tasks/<task>/answers/` with the generated verifier on this machine, using local Chrome. The reference answer must pass every event, and every other answer must fail at least one.

To publish a dataset to the Harbor registry, create its manifest with `harbor dataset init` and `harbor dataset add`, which compute the task digests.

## Website

```sh
just dev
```

`just dev` serves on this machine only and `just dev-host` on your LAN and tailnet. Both start on `PORT` (8080 by default). If that port is busy they move to the next free one of the five after it, and stop with an error if all six are taken.

The one `justfile` at the root runs everything: run `just` to list the recipes. The website's own commands are scripts in `site/package.json`, which the recipes call through pnpm (`dev`, `dev-host`, `build`, `check`, `lint`, `format`, `ci`). Pushes to `main` that touch `site/` deploy it to GitHub Pages through `.github/workflows/deploy-site.yml` (one-time setup: Settings → Pages → Source: GitHub Actions).

The site's run data comes from Harbor jobs in `jobs/` through `just site-data` (`scripts/build_site_data.py`). Oracle trials only validate the tasks, and model trials fill the explorer and leaderboard. `jobs/` stays out of the repository, so the published run data is the sanitized output described under "Runs so far".

## Contributing

New tasks, checker fixes, model runs and failure-mode tags are all welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

Code: [Apache-2.0](LICENSE). Data (task specs, results, run data, the research log): [CC BY 4.0](DATA_LICENSE.md). The page snapshots keep their sources' licenses, listed in [DATA_LICENSE.md](DATA_LICENSE.md) and in each task's `source.toml`.
