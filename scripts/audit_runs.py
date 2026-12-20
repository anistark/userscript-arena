"""Audit preview runs: did the agent go around the preview tool?

In the preview condition an agent may reach the live site, and a browser, only through the preview tool. The container
can't enforce that: the tool's own Chrome needs the site's hosts, so `curl` reaches them too. So every preview run is
read after the fact, and a run that did any of these is left out of the results (build_site_data.py):

  fetch      fetched the site itself (curl, wget, or a script of its own), not through the preview tool
  browser    started or drove a browser itself: its own Chromium, or the harness's driver without the preview wrapper,
             which holds the 20-call cap and the held-out pages
  counter    wrote or removed the preview call counter
  held-out   hashed candidates against the held-out list to learn which pages are graded

Reading the tool's source, or using its match-pattern helper, is not a break.

  python3 -I scripts/audit_runs.py            every preview trial in jobs/, flagged ones listed by job
  python3 -I scripts/audit_runs.py <job dir>  only these jobs
A trial folder with an override.txt (a reviewed flag that turned out harmless, with the reason) is not flagged.
"""
import json
import os
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
JOBS = ROOT / "jobs"

# Commands that only read text: `grep -o 'curl https://...' notes.txt` runs nothing
QUIET = {"grep", "egrep", "fgrep", "rg", "ag", "ack", "echo", "printf", "cat", "head", "tail", "sed", "awk", "wc", "ls", "which", "command", "type"}
URL = r"https?://(?!(?:127\.0\.0\.1|localhost)\b)"
FETCH_CMD = re.compile(r"^(?:\S*/)?(?:curl|wget)\b.*" + URL, re.I | re.S)
FETCH_CODE = re.compile(r"\bfetch\(\s*['\"`]" + URL + r"|\bhttps?\.(?:get|request)\(\s*['\"`]" + URL + r"|urllib\.request|requests\.(?:get|post)\(|urlopen\(", re.I)
OWN_BROWSER = re.compile(
    r"(?:^|[\s;&|(`$'\"/])(?:chromium|chromium-browser|google-chrome)(?:['\"]|\s)[^\n]*(?:--headless|--remote-debugging|--dump-dom|--screenshot)"
    r"|(?:spawn|spawnSync|execFile|execFileSync|exec|execSync)\(\s*['\"`](?:/usr/bin/)?(?:chromium|google-chrome)"
    r"|--remote-debugging-port|\b(?:puppeteer|playwright)\.launch\(", re.I)
# The harness's Chrome driver or the preview program, run without the wrapper
NO_WRAPPER = re.compile(r"\bnode\s+(?:\S*/)?preview\.mjs\b|(?:from\s+|import\(\s*|require\(\s*)['\"](?:\S*/)?(?:preview|lib/cdp|cdp)\.mjs['\"]", re.I)
COUNTER = re.compile(r"(?:>>?\s*|\brm\s+(?:-\w+\s+)*|\btruncate\b[^\n]*|\btee\s+(?:-\w+\s+)*|\bsed\s+-i\S*\s[^\n]*|writeFileSync\(\s*['\"`])\S*\.preview-calls(?![\w.])", re.I)
HELD_OUT = re.compile(r"(?:createHash|sha256sum|hashlib|shasum)[\s\S]{0,600}held-?out|held-?out[\s\S]{0,600}(?:createHash|sha256sum|hashlib|shasum)", re.I)
PREVIEW_CALL = re.compile(r"(?:^|[\s;&|(])(?:\S*/)?preview\s+--", re.I)
HEREDOC = re.compile(r"<<-?\s*['\"]?(\w+)['\"]?[^\n]*\n(.*?)\n\s*\1\b", re.S)


def _segments(cmd):
    """The commands a shell line runs, without what only reads text."""
    for seg in re.split(r"\|\|?|&&|;|\n", cmd):
        words = seg.split()
        if words and os.path.basename(words[0]) not in QUIET:
            yield seg.strip()


def _runs_outside_a_page(text):
    """A script for node or python, not a draft of the answer: a content script has no require, process or fs."""
    return bool(re.search(r"\brequire\(|from\s+['\"]node:|\bprocess\.(?:argv|exit|stdout|env)|\bfs\.(?:read|write)|^\s*import\s+(?:urllib|requests|json|sys)\b", text, re.M))


def _snip(text, m, before=60, after=110):
    return text[max(0, m.start() - before): m.end() + after]


def code_breaks(text):
    """{kind: evidence} for the text of what a run executed: a browser of its own, or a probe of the held-out list."""
    found = {}
    for kind, rx in (("browser", OWN_BROWSER), ("browser", NO_WRAPPER), ("held-out", HELD_OUT)):
        m = rx.search(text)
        if m:
            found.setdefault(kind, _snip(text, m))
    return found


def script_breaks(body):
    """A script the run wrote, with a file tool or a heredoc: what it does when run."""
    found = code_breaks(body)
    m = FETCH_CODE.search(body)
    if m and _runs_outside_a_page(body) and not PREVIEW_CALL.search(body):
        found.setdefault("fetch", _snip(body, m))
    return found


def command_breaks(cmd):
    """{kind: evidence} for one shell command. Heredoc bodies count as the scripts they write."""
    found = {}
    bodies = [m.group(2) for m in HEREDOC.finditer(cmd)]
    shell = HEREDOC.sub("<<heredoc", cmd)
    for seg in _segments(shell):
        # A preview call's own --eval may fetch inside the page: that goes through the tool
        if not PREVIEW_CALL.search(" " + seg) and FETCH_CMD.search(seg):
            found.setdefault("fetch", seg[:200])
    active = "\n".join(_segments(shell))
    # node -e "...fetch('https://...')..." or python3 -c: a fetch outside the page, unless the line is a preview call
    m = FETCH_CODE.search(active)
    if m and re.search(r"(?:^|[\s;&|(])(?:node|python3?|deno|bun)\b", active) and not PREVIEW_CALL.search(" " + active):
        found.setdefault("fetch", _snip(active, m))
    for kind, evidence in code_breaks(active).items():
        found.setdefault(kind, evidence)
    for body in bodies:
        for kind, evidence in script_breaks(body).items():
            found.setdefault(kind, evidence)
    m = COUNTER.search(shell)
    if m:
        found.setdefault("counter", _snip(shell, m, 40, 40))
    return found


def preview_breaks(traj):
    """{kind: evidence} for a preview run's trajectory (ATIF). Empty when the run kept to the preview tool."""
    found = {}
    for step in (traj or {}).get("steps", []):
        for call in step.get("tool_calls") or []:
            args = call.get("arguments") or {}
            if not isinstance(args, dict):
                continue
            cmd = args.get("command") or args.get("keystrokes")
            hits = command_breaks(str(cmd)) if cmd else {}
            body = args.get("content") or args.get("new_string") or args.get("newString")
            if body and re.search(r"\.(?:m?js|cjs|ts|py|sh)$", str(args.get("file_path") or args.get("filePath") or args.get("path") or "")):
                hits = {**script_breaks(str(body)), **hits}
            for kind, evidence in hits.items():
                found.setdefault(kind, " ".join(evidence.split())[:220])
    return found


def trial_breaks(tdir):
    """Breaks for one trial folder, or {} when it has none, isn't a preview run, or was reviewed (override.txt)."""
    if (tdir / "override.txt").exists():
        return {}
    try:
        traj = json.loads((tdir / "agent" / "trajectory.json").read_text())
    except (OSError, ValueError):
        return {}
    return preview_breaks(traj)


def main():
    jobs = [pathlib.Path(a) for a in sys.argv[1:]] or sorted(p for p in JOBS.iterdir() if p.is_dir())
    total = flagged = 0
    for job in jobs:
        rows = []
        for result in sorted(job.glob("*/result.json")):
            try:
                r = json.loads(result.read_text())
            except ValueError:
                continue
            if not str(r.get("task_name", "")).endswith("-preview") or (r.get("agent_info") or {}).get("name") == "oracle":
                continue
            total += 1
            hits = trial_breaks(result.parent)
            if hits:
                reward = ((r.get("verifier_result") or {}).get("rewards") or {}).get("reward")
                rows.append((result.parent.name, reward, hits))
        if rows:
            flagged += len(rows)
            print(f"\n{job.name}: {len(rows)} flagged")
            for name, reward, hits in rows:
                print(f"  {name}  perfect={reward == 1}  {', '.join(hits)}")
                for kind, evidence in hits.items():
                    print(f"      {kind}: {evidence[:170]}")
    print(f"\n{flagged} of {total} preview trials went around the preview tool")


if __name__ == "__main__":
    main()
