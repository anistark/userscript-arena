"""Generate the Harbor datasets from the task sources.

  tasks/<id>/source.toml, snapshot.html, answers/   hand-written, one folder per task (plus check.mjs for scorer "module")
  harness/                                         shared scorer, verifier and preview tool
  ->
  datasets/userscript-arena-snapshot/<id>/          the agent sees only the DOM snapshot, no network
  datasets/userscript-arena-preview/<id>/           adds the preview tool, which runs as a service in its own container:
                                                    the agent reaches only that service, and the service only the page's site

Each generated task is self-contained Harbor format: instruction.md, task.toml, environment/, solution/solve.sh,
tests/ (its own verifier image with Chromium, test.sh and a copy of the harness). Don't edit datasets/ by hand.

Run: python3 -I scripts/build_datasets.py
"""
import hashlib
import json
import pathlib
import re
import shutil
import tomllib
from urllib.parse import unquote, urlsplit

ROOT = pathlib.Path(__file__).resolve().parent.parent
TASKS = ROOT / "tasks"
HARNESS = ROOT / "harness"
OUT = ROOT / "datasets"
ORG = "userscript-arena"
VERSION = "0.1.0"
CONDITIONS = ("snapshot", "preview")
# Pinned to a digest so every build gets the same Node and Debian (harbor lint unpinned-image). Bump deliberately.
BASE_IMAGE = "node:26-bookworm-slim@sha256:4a5807762790d6e489c993634938788d597859e636be4c5219f4f3690119ba2f"
# The base image's non-root user; the agent runs as it (harbor lint root-agent)
AGENT_USER = "node"
CHROMIUM = (
    "RUN apt-get update \\\n"
    "  && apt-get install -y --no-install-recommends chromium fonts-liberation fonts-noto-color-emoji ca-certificates \\\n"
    "  && rm -rf /var/lib/apt/lists/*\n"
    "ENV CHROME_PATH=/usr/bin/chromium\n"
    # Chromium's sandbox cannot start in an unprivileged container
    "ENV CHROME_NO_SANDBOX=1\n"
)

# Terminal agents that drive a shell from outside (Harbor's terminus-2) need tmux. Installing it at
# run time fails in snapshot containers, which have no network, so it ships in the image.
TMUX = "RUN apt-get update && apt-get install -y --no-install-recommends tmux && rm -rf /var/lib/apt/lists/*\n"

SNAPSHOT_NOTE = (
    "Scripts, styles and SVG internals were removed, long text was cut, "
    "and runs of more than 8 same-tag siblings were collapsed into a comment."
)
HOW_IT_RUNS = (
    "How your answer runs: the extension injects it the way a Manifest V3 extension injects a content script: "
    "in an isolated world, at document idle, on every page load matching `match`. "
    "No extension APIs and no network requests are allowed{final}."
)
# For a request that can't be met without loading something, like a list's next page: [page] script_requests = "same-site"
SAME_SITE_REQUESTS = "No extension APIs are allowed{final}. The script may make network requests to the page's own site, and to no other."
ANSWER_FORMAT = (
    'Answer format: write a JSON object to /app/answer.json with keys "match" (array of URL match patterns), '
    '"css" (string) and "js" (string, may be empty).'
)
PREVIEW_TOOL = """You also have a preview tool for the live page:
preview --url URL [--bundle draft.json] [--actions "scroll:2000,scrollby:700,key:n,click:SELECTOR,wait:1500"] [--eval "JS expression"] [--shot out.png] [--width 1400] [--height 900] [--timeout 120]
It opens the page in a fresh headless Chrome at 1400x900, injects your draft bundle exactly as the extension would (if given), runs the actions in order, evaluates the expression in the page and prints the result as JSON, and saves a screenshot. Clipboard writes are recorded, not performed, and listed in the output's clipboard field. Open a screenshot as an image to see it. Use it to inspect the real page (computed styles, sizes, layout) and to test your drafts. Each call stops after 120 seconds unless you pass a --timeout (at most 300). You can make at most 20 preview calls. A few other pages of the site are held out for grading, and the preview tool won't open them. The page this task names is never one of them: test on it, and on other pages of the same kind. Keep your drafts and screenshots in /app/work/."""

# The preview tool runs as a service in its own container (harness/preview-server.mjs), so Chrome, the 20-call cap and
# the held-out list are out of the agent's reach, and the agent has no other way to the site (#5, #6). The agent's
# container gets only this command, which asks the service (harness/preview-client.mjs).
PREVIEW_WRAPPER = """#!/bin/bash
# The preview tool: asks the task's preview service, which opens the page, holds the 20-call cap and refuses held-out pages.
exec node /opt/userscript-arena/preview-client.mjs "$@"
"""
# The service's name on the task's network. It is the name of the service's network gate, whose address the service shares
PREVIEW_HOST = "preview-net"
PREVIEW_PORT = 8080

TEST_SH = """#!/bin/bash
# Score /app/answer.json on the live site and write /logs/verifier/reward.json (see harness/verify.mjs).
set -uo pipefail
mkdir -p /logs/verifier
node /tests/harness/verify.mjs --config /tests/task.json --answer /app/answer.json --out /logs/verifier
if [ ! -s /logs/verifier/reward.json ]; then
  echo '{"reward": 0, "event_share": 0, "harness_error": 1}' > /logs/verifier/reward.json
fi
"""


def q(value) -> str:
    """A TOML value. JSON strings, arrays, numbers and booleans are valid TOML."""
    return json.dumps(value, ensure_ascii=False)


def instruction(src: dict, condition: str) -> str:
    page = src["page"]
    state = f", {page['snapshot_state']}," if page["snapshot_state"] else ""
    parts = [
        "You are writing a browser extension content script for a user.",
        f'User\'s request: "{src["request"]}"',
        f"Page: {page['url']} ({page['kind']}). A trimmed snapshot of the page's rendered DOM at a 1400x900 viewport{state} "
        f"is at /app/snapshot.html. {SNAPSHOT_NOTE}"
        + (" Read the whole file before answering." if condition == "snapshot" else ""),
    ]
    if condition == "preview":
        parts.append(PREVIEW_TOOL)
    how = HOW_IT_RUNS
    if page.get("script_requests") == "same-site":
        how = how.replace("No extension APIs and no network requests are allowed{final}.", SAME_SITE_REQUESTS)
    parts.append(how.format(final=" in the final script" if condition == "preview" else ""))
    parts.append(ANSWER_FORMAT)
    parts.append(
        "Work only from the snapshot file. You have no network access."
        if condition == "snapshot"
        else "Use the snapshot and the preview tool. The preview tool is the only way to reach the page's site: don't fetch "
        "the site's pages or files yourself (curl, wget or a script of your own), and don't start or drive a browser "
        "yourself. A run that goes around the preview tool is left out of the results."
    )
    return "\n\n".join(parts) + "\n"


def task_toml(src: dict, condition: str) -> str:
    page, ver, meta = src["page"], src["verifier"], src["metadata"]
    agent_net = (
        'network_mode = "no-network"'
        if condition == "snapshot"
        # The agent reaches the preview service and nothing else. The site's own hosts are the service's allowlist
        # (preview_compose). Harbor adds the model's host for an agent that runs inside the container
        else f'network_mode = "allowlist"\nallowed_hosts = {q([PREVIEW_HOST])}'
    )
    return f"""# Generated by scripts/build_datasets.py from tasks/{src["id"]}/source.toml. Edit the source, not this file.
schema_version = "1.4"
artifacts = ["/app/answer.json"]

[task]
name = {q(f"{ORG}/{src['id']}-{condition}")}
version = {q(VERSION)}
description = {q(src["request"])}
keywords = {q(["userscript", "browser-extension", "web-page-editing", page["site"], condition])}

[metadata]
category = "web-page-editing"
condition = {q(condition)}
title = {q(src["title"])}
site = {q(page["site"])}
page_url = {q(page["url"])}
events = {q(ver["events"])}
control = {q(meta["control"])}
trap = {q(meta["trap"])}
pass_rule = {q(meta["pass_rule"])}
checker_selftest = {q(meta["checker_selftest"])}
first_reported = {q(meta["first_reported"])}
explorer_ids = {q(meta["explorer_ids"])}

[verifier]
# The scorer drives Chromium on the live site, in its own image (tests/Dockerfile)
timeout_sec = 1200.0
environment_mode = "separate"
network_mode = "public"

[agent]
timeout_sec = 1800.0
user = {q(AGENT_USER)}
{agent_net}

[environment]
build_timeout_sec = 900.0
cpus = 2
memory_mb = 4096
storage_mb = 10240
workdir = "/app"
"""


def agent_dockerfile(condition: str) -> str:
    if condition == "snapshot":
        return f"FROM {BASE_IMAGE}\n{TMUX}WORKDIR /app\nCOPY snapshot.html /app/snapshot.html\nRUN mkdir -p /app/work && chown -R {AGENT_USER} /app\n"
    # No Chromium and no harness here: the agent's container has the preview command and nothing it could go around it with
    return (
        f"FROM {BASE_IMAGE}\n{TMUX}"
        "COPY client/ /opt/userscript-arena/\n"
        "COPY --chmod=755 preview /usr/local/bin/preview\n"
        f"ENV PREVIEW_SERVICE=http://{PREVIEW_HOST}:{PREVIEW_PORT}\n"
        f"WORKDIR /app\nCOPY snapshot.html /app/snapshot.html\nRUN mkdir -p /app/work && chown -R {AGENT_USER} /app\n"
    )


def preview_service_dockerfile() -> str:
    """The preview service's image: Chromium, the preview tool, its server and the task's held-out list."""
    return (
        f"FROM {BASE_IMAGE}\n{CHROMIUM}"
        "COPY harness/ /opt/userscript-arena/\n"
        "ENV PREVIEW_HELD_OUT=/opt/userscript-arena/held-out.json\n"
        f"ENV PREVIEW_PORT={PREVIEW_PORT}\n"
        f"USER {AGENT_USER}\n"
        'CMD ["node", "/opt/userscript-arena/preview-server.mjs"]\n'
    )


def preview_compose(src: dict) -> str:
    """The task's extra containers: the preview service, behind a network gate that lets it reach the page's site only.

    Harbor routes the agent's container (main) through its own egress sidecar, with the allowlist from task.toml. A service
    that declares its own networking is left alone, so the preview service gets a gate of its own: the same sidecar image,
    started with the site's hosts as its allowlist. The service shares the gate's network, which is why the agent's
    allowlist names the gate. EGRESS_CONTROL_SIDECAR_IMAGE_NAME is set by Harbor whenever a task restricts its network."""
    hosts = " ".join(src["page"]["allowed_hosts"])
    return f"""# Generated by scripts/build_datasets.py. The preview tool as a service, out of the agent's reach (#5, #6).
services:
  main:
    depends_on:
      - preview
  {PREVIEW_HOST}:
    image: ${{EGRESS_CONTROL_SIDECAR_IMAGE_NAME}}
    entrypoint: ["/opt/egress-sidecar/entrypoint.sh"]
    init: true
    networks:
      - default
    environment:
      EGRESS_CONTROL_INITIAL_NETWORK_MODE: allowlist
      EGRESS_CONTROL_INITIAL_ALLOWED_HOSTS: {json.dumps(hosts)}
    cap_add:
      - NET_ADMIN
      - NET_RAW
    healthcheck:
      test: ["CMD", "test", "-f", "/tmp/harbor-docker-egress-control-sidecar.ready"]
      interval: 1s
      timeout: 5s
      retries: 30
  preview:
    build:
      context: ./preview-service
    network_mode: "service:{PREVIEW_HOST}"
    init: true
    mem_limit: 3g
    depends_on:
      {PREVIEW_HOST}:
        condition: service_healthy
"""


def held_out_keys(url: str) -> str:
    """A held-out page's key, as harness/lib/heldout.mjs computes it: the Discourse topic id, else host and path."""
    u = urlsplit(url)
    host = u.hostname.lower()
    topic = re.match(r"^/t/(?:[^/]+/)?(\d+)(?:/|$)", u.path) if host == "meta.discourse.org" else None
    if topic:
        return f"topic:{topic.group(1)}"
    path = unquote(u.path).rstrip("/")
    if host == "github.com":
        path = path.lower()
    return f"{host}/{'/'.join(p for p in path.split('/') if p)}"


def held_out_hashes(urls: list[str]) -> list[str]:
    """SHA-256 of each key. The list now sits in the preview service's container, where the agent can't read it; a
    session run still has it on the same machine, so it stays hashed."""
    return sorted(hashlib.sha256(held_out_keys(u).encode()).hexdigest() for u in urls)


def copy_harness(dest: pathlib.Path, files: list[str]) -> None:
    for rel in files:
        target = dest / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(HARNESS / rel, target)


def build(task_dir: pathlib.Path, condition: str) -> pathlib.Path:
    src = tomllib.loads((task_dir / "source.toml").read_text())
    out = OUT / f"{ORG}-{condition}" / src["id"]
    (out / "environment").mkdir(parents=True)
    (out / "solution").mkdir()
    (out / "tests").mkdir()

    (out / "instruction.md").write_text(instruction(src, condition))
    (out / "task.toml").write_text(task_toml(src, condition))

    env = out / "environment"
    shutil.copy(task_dir / "snapshot.html", env / "snapshot.html")
    (env / "Dockerfile").write_text(agent_dockerfile(condition))
    if condition == "preview":
        # The agent's container: the preview command only
        copy_harness(env / "client", ["preview-client.mjs"])
        (env / "preview").write_text(PREVIEW_WRAPPER)
        # The preview service's container: the tool, its server and the pages the checker grades on that the model may not preview (#6)
        service = env / "preview-service"
        copy_harness(service / "harness", ["preview.mjs", "preview-server.mjs", "lib/cdp.mjs", "lib/clipstub.mjs", "lib/match.mjs", "lib/heldout.mjs"])
        (service / "harness" / "held-out.json").write_text(json.dumps(held_out_hashes(src["page"].get("held_out", [])), indent=1) + "\n")
        (service / "Dockerfile").write_text(preview_service_dockerfile())
        (env / "docker-compose.yaml").write_text(preview_compose(src))

    reference = (task_dir / "answers" / "reference.json").read_text().strip()
    (out / "solution" / "solve.sh").write_text(
        "#!/bin/bash\n# Oracle: write the task's reference answer.\nset -euo pipefail\n"
        f"cat > /app/answer.json <<'ANSWER'\n{reference}\nANSWER\n"
    )

    tests = out / "tests"
    # Harbor copies the answer artifact into /app and reads results from /logs, so both must exist in the verifier image
    (tests / "Dockerfile").write_text(
        f"FROM {BASE_IMAGE}\n{CHROMIUM}RUN mkdir -p /app /logs/verifier /logs/artifacts\nCOPY . /tests/\nRUN chmod +x /tests/test.sh\n"
    )
    (tests / "test.sh").write_text(TEST_SH)
    ver = src["verifier"]
    config = {"id": src["id"], "scorer": ver["scorer"], "scorerTask": ver["scorer_task"], "entry": ver["entry"], "events": ver["events"],
              # For the side-effects check: the page to compare, and anything it may change beyond what the reference answer does
              "page": src["page"]["url"], "mayChange": src.get("side_effects", {}).get("may_change", [])}
    (tests / "task.json").write_text(json.dumps(config, indent=2) + "\n")
    (tests / "reference.json").write_text(reference + "\n")
    scorers = [f"scorers/{ver['scorer']}.mjs"] + (["scorers/v0-entry.mjs", "scorers/v0.mjs"] if ver["entry"] else [])
    if ver["scorer"] == "module":
        scorers.append("lib/runner.mjs")
    copy_harness(tests / "harness", ["verify.mjs", "side-effects.mjs", "lib/cdp.mjs", "lib/clipstub.mjs", "lib/match.mjs", *dict.fromkeys(scorers)])
    if ver["scorer"] == "module":
        # The task's own checks (tasks/<id>/check.mjs), which scorers/module.mjs loads by task id
        (tests / "harness" / "checks").mkdir()
        shutil.copy(task_dir / "check.mjs", tests / "harness" / "checks" / f"{ver['scorer_task']}.mjs")

    for script in (out / "solution" / "solve.sh", tests / "test.sh", env / "preview"):
        if script.exists():
            script.chmod(0o755)
    return out


def main() -> None:
    for condition in CONDITIONS:
        shutil.rmtree(OUT / f"{ORG}-{condition}", ignore_errors=True)
    built = [build(d, c) for d in sorted(TASKS.iterdir()) if (d / "source.toml").exists() for c in CONDITIONS]
    for condition in CONDITIONS:
        names = sorted(p.name for p in built if p.parent.name == f"{ORG}-{condition}")
        print(f"datasets/{ORG}-{condition}: {len(names)} tasks ({', '.join(names)})")


if __name__ == "__main__":
    main()
