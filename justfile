# Userscript Arena: one justfile for the whole project. Run `just` to list recipes.
# Website commands live in site/package.json and run through pnpm.

port := env("PORT", "8080")

default:
    @just --list

# Website: install its dependencies
install:
    pnpm --dir site install

# Website: dev server with live reload, on this machine only. Starts on PORT (8080) or the next free port of five.
dev:
    PORT={{ port }} pnpm --dir site run dev

# Website: dev server reachable from your LAN and tailnet (it prints those addresses)
dev-host:
    PORT={{ port }} pnpm --dir site run dev:host

# Website: production build into site/dist/
build:
    pnpm --dir site run build

# Website: typecheck, lint and check formatting without writing anything
check:
    pnpm --dir site run check

# Website: lint TypeScript, CSS and JSON
lint:
    pnpm --dir site run lint

# Website: format every source file in place
format:
    pnpm --dir site run format

# Website: what CI runs, a clean install, the checks and a production build
ci:
    pnpm --dir site install --frozen-lockfile
    just check
    just build

# Tasks: generate both Harbor datasets in datasets/ from tasks/ and harness/
datasets:
    python3 -I scripts/build_datasets.py

# Tasks: score every reference and wrong answer with the generated verifiers (local Chrome, live sites)
selftest *args:
    python3 -I scripts/selftest.py {{ args }}

#   just preview-selftest              one task per site
#   just preview-selftest jump width   these tasks
# Tasks: check the preview tool inside Harbor's containers: the agent reaches only the preview service, the service only the site (scripts/preview_selftest.py)
preview-selftest *args:
    python3 -I scripts/preview_selftest.py {{ args }}

#   just drift run --jobs 6        score everything into drift/<today>/ (gitignored), resumable
#   just drift report              sort the changes, write drift/<today>/summary.json
#   just drift recheck             score each change twice more, then report again
#   just drift run --name fix --only issue-age, then just drift apply --name fix --why "..."
#                                  after a checker fix: publish the new scores (experiments/rescored/)
# Tasks: score the published answers again on today's live sites and compare with their first scores (scripts/drift.py)
drift *args:
    python3 -I scripts/drift.py {{ args }}

#   just side-effects                      every published answer not checked yet, resumable
#   just side-effects --perfect --only width
# Tasks: check stored answers for side effects on the rest of the page, for runs scored before the verifier did it (scripts/side_effects.mjs)
side-effects *args:
    node scripts/side_effects.mjs {{ args }}

# Tasks: run Harbor's oracle on a dataset (needs Harbor and Docker), e.g. just oracle preview
oracle condition="snapshot":
    harbor run -p datasets/userscript-arena-{{ condition }} -a oracle

# Tasks: run Claude Code on a dataset in Harbor. Arguments go in order: condition model [tasks] [samples] [budget] [concurrent]
#   just run snapshot anthropic/claude-haiku-5-5 "width*"      one trial on one task
#   just run preview anthropic/claude-opus-5-6 "*" 3           every task, three samples each
# Needs ANTHROPIC_API_KEY in .env (gitignored). Web search and fetch are off: they run on Anthropic's servers,
# outside the task's network rules, and could reach the live page. budget caps each trial's spend in USD.
run condition model tasks="*" samples="1" budget="2" concurrent="4":
    harbor run -p datasets/userscript-arena-{{ condition }} -i "{{ tasks }}" -a claude-code -m {{ model }} \
        --ak disable_web_search=true --ak max_budget_usd={{ budget }} -k {{ samples }} -n {{ concurrent }} \
        --env-file .env -o jobs --job-name "{{ condition }}-$(basename {{ model }})-$(date +%m%d-%H%M)" -y

#   just run-or snapshot z-ai/glm-5.4 "width*"               one trial on one task
#   just run-or preview moonshotai/kimi-k3.1-pro "*" 3       every task, three samples each
#   just run-or preview minimax/minimax-m4 "jump* width*"   several tasks: globs separated by spaces
# Needs OPENROUTER_API_KEY in .env (gitignored). terminus-2 calls the model from this machine and drives a tmux shell in the
# container, so the task's network rules hold for everything the agent runs. There is no per-trial spend cap: set a credit
# limit on the OpenRouter key. max_turns stops a run that loops.
# Runs: run an OpenRouter model on a dataset in Harbor, with Harbor's own terminus-2 agent. Arguments go in order: condition model [tasks] [samples] [concurrent]
run-or condition model tasks="*" samples="1" concurrent="4" *flags="":
    #!/usr/bin/env bash
    set -euo pipefail
    set -f  # the task globs are for Harbor, not the shell
    include=()
    for t in {{ tasks }}; do include+=(-i "$t"); done
    harbor run -p datasets/userscript-arena-{{ condition }} "${include[@]}" -a terminus-2 -m openrouter/{{ model }} \
        --ak record_terminal_session=false --ak max_turns=60 -k {{ samples }} -n {{ concurrent }} \
        --env-file .env -o jobs --job-name "{{ condition }}-$(basename {{ model }})-$(date +%m%d-%H%M)" -y {{ flags }}

# Runs: run every model in harness/openrouter-models.txt on one condition, one model after another, e.g. just run-or-all snapshot 3
run-or-all condition samples="1" concurrent="4":
    grep -v '^\s*#' harness/openrouter-models.txt | awk 'NF {print $1}' | while read -r m; do just run-or {{ condition }} "$m" "*" {{ samples }} {{ concurrent }}; done

#   just run-agent opencode snapshot qwen/qwen4-35b-a3b "width*"                    one trial on one task
#   just run-agent opencode preview qwen/qwen4-35b-a3b "copylink* width*" 1 4 experiments/agent-pilot/jobs
# Needs OPENROUTER_API_KEY in .env (gitignored). The agent is installed in the task's container and calls the model from
# there, so Harbor adds the model's host, and nothing else, to the task's network rules. Its own web search and fetch are
# off. There is no per-trial spend cap or turn limit: set a credit limit on the OpenRouter key. The task's 30-minute
# agent timeout stops a run that loops. tasks takes one or more globs, separated by spaces. Keep runs that shouldn't be
# published out of jobs/ with out: `just site-data` reads every job there.
# Runs: run an OpenRouter model through another of Harbor's agents (opencode, goose, ...). Arguments go in order: agent condition model [tasks] [samples] [concurrent] [out]
run-agent agent condition model tasks="*" samples="1" concurrent="4" out="jobs" *flags="":
    #!/usr/bin/env bash
    set -euo pipefail
    set -f  # the task globs are for Harbor, not the shell
    include=()
    for t in {{ tasks }}; do include+=(-i "$t"); done
    harbor run -p datasets/userscript-arena-{{ condition }} "${include[@]}" -a {{ agent }} -m openrouter/{{ model }} \
        --ak disable_web_search=true -k {{ samples }} -n {{ concurrent }} \
        --env-file .env -o {{ out }} --job-name "{{ condition }}-{{ agent }}-$(basename {{ model }})-$(date +%m%d-%H%M)" -y {{ flags }}

# Runs: list the preview runs in jobs/ that went around the preview tool (scripts/audit_runs.py). `just site-data` leaves them out
audit *args:
    python3 -I scripts/audit_runs.py {{ args }}

# Runs: what is running, queued and finished in jobs/, with an expected end time. Add --json or --html for other formats
status *args:
    @python3 -I scripts/run_status.py {{ args }}

# Runs: the facts for a status update, today's figures and what changed since a date (default: 7 days), e.g. just status-update --since 2026-12-26
status-update *args:
    @node scripts/status_update.mjs {{ args }}

# Runs from a Claude Code session, scored in Harbor (scripts/arena_here.py): stage, a subagent does it, collect, score.

# Runs: set up a run folder and print the subagent's prompt, e.g. just here-stage snapshot haiku width 1
here-stage condition model task sample="1":
    python3 -I scripts/arena_here.py stage {{ condition }} {{ model }} {{ task }} {{ sample }}

# Runs: save a finished subagent's answer and trajectory, found by its prompt or by agent id, e.g. just here-collect snapshot-haiku-s1 width
here-collect group task agent="":
    python3 -I scripts/arena_here.py collect {{ group }} {{ task }} {{ agent }}

# Runs: score a group's collected runs in Harbor, e.g. just here-score snapshot-haiku-s1 (optional tasks: jump,dates)
here-score group tasks="":
    python3 -I scripts/arena_here.py score {{ group }} {{ tasks }}

# Reported runs, from any harness, scored here (scripts/rollouts.py). See "Reporting your rollouts" in the README.

# Reports: bundle Harbor job folders to report, e.g. just pack-run my-agent-glm my-github-name jobs/2026-12-18__10-00-00
pack-run name github_user +jobs:
    python3 -I scripts/rollouts.py pack {{ name }} {{ github_user }} {{ jobs }}

# Reports: check a bundle's layout, answers and run.toml, without Docker (a folder or a .zip)
check-run bundle:
    python3 -I scripts/rollouts.py check {{ bundle }}

# Reports: check a bundle, then score every run in it in Harbor with this repo's checkers. Results land in jobs/
score-run bundle:
    python3 -I scripts/rollouts.py score {{ bundle }}

# Tasks: lint the generated tasks with Harbor
lint-tasks:
    harbor lint datasets/userscript-arena-snapshot/*
    # One rule is off for the preview tasks: the preview service's network gate asks for NET_ADMIN and NET_RAW to set its
    # firewall, as Harbor's own egress sidecar does. Only the gate's container gets them, not the agent's
    harbor lint --ignore compose-additional-capabilities datasets/userscript-arena-preview/*

# Data: rebuild the site's run data from Harbor jobs in jobs/ (model trials; oracle trials only validate)
site-data:
    python3 -I scripts/build_site_data.py

# Internal: build the private spec page in internal/
spec:
    python3 -I internal/build.py

# Internal: build the spec and serve it on this machine
spec-preview spec_port="8766": spec
    python3 -I -m http.server {{ spec_port }} --bind 127.0.0.1 --directory internal/spec

# Fast-forward only, so it stops rather than merge if your main has its own commits.
# Repo: bring your fork's main up to date with upstream (this repository) and push it to your fork. Needs an upstream remote.
sync-upstream:
    #!/usr/bin/env bash
    set -euo pipefail
    if ! git remote get-url upstream >/dev/null 2>&1; then
        echo "No upstream remote. Add it with:"
        echo "  git remote add upstream https://github.com/anistark/userscript-arena"
        exit 1
    fi
    git fetch upstream
    if [ "$(git branch --show-current)" = main ]; then
        git merge --ff-only upstream/main
    else
        git fetch upstream main:main
    fi
    if [ "$(git remote get-url origin 2>/dev/null)" != "$(git remote get-url upstream)" ]; then
        git push origin main
    fi
    branch="$(git branch --show-current)"
    if [ -n "$branch" ] && [ "$branch" != main ]; then
        echo "main is up to date. To bring $branch onto it: git rebase main"
    fi
