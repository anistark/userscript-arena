"""Run models from a Claude Code session, then score the runs in Harbor.

Each run is a Claude Code subagent doing one Harbor task: the same instruction, snapshot and preview tool, in a work
folder that stands in for the task's /app. Harbor then scores it through scripts/harbor_replay.py.

  stage    python3 -I scripts/arena_here.py stage snapshot haiku width 1
           makes the work folder and runs/<condition>-<model>-s<sample>/<task>/, prints the subagent's prompt
           (with ARENA_POINTER=1 it writes the instruction to the work folder and prints a one-line pointer to it)
  (run)    a subagent of type arena-<condition>, with that model and prompt
  collect  python3 -I scripts/arena_here.py collect snapshot-haiku-s1 width <agentId>
           saves the answer, turns the transcript into an ATIF trajectory, audits file access
  score    python3 -I scripts/arena_here.py score snapshot-haiku-s1
           one Harbor job over the group's collected runs; results land in jobs/ like any trial

The work folder is outside the repo. collect maps it back to /app in the trajectory, and lists any tool call that
reached outside it, so a run that looked at the repo (answers, checkers) can be thrown out.
"""
import functools
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
from datetime import datetime

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import audit_runs  # noqa: E402

RUNS = ROOT / "runs"
WORK = pathlib.Path(os.environ.get("ARENA_WORK") or pathlib.Path(tempfile.gettempdir()) / "userscript-arena-work")
# Claude Code keeps session transcripts under its config dir: CLAUDE_CONFIG_DIR if set, else ~/.claude
PROJECTS = pathlib.Path(os.environ.get("CLAUDE_CONFIG_DIR") or pathlib.Path.home() / ".claude").expanduser() / "projects"
# Name in the group folder -> the model a run must have used. Claude Code's opus and sonnet aliases move to each new
# release, so those names carry the version. Groups named plain opus or sonnet are Opus 5.5 and Sonnet 5.5, made before 5.6
# Opus 5.5 and Sonnet 5.5 now run through agents pinned to them: .claude/agents/arena-<condition>-<model>.md
MODELS = {"opus-5-6": "claude-opus-5-6", "sonnet-5-6": "claude-sonnet-5-6", "opus-5-5": "claude-opus-5-5", "sonnet-5-5": "claude-sonnet-5-5", "haiku": "claude-haiku-5-5", "fable": "claude-fable-5-2"}
HARBOR_TOOLS = {"Read", "Write", "Edit", "MultiEdit", "Glob", "Grep", "Bash", "NotebookEdit", "TodoWrite", "ToolSearch"}
PREVIEW_WRAPPER = """#!/bin/bash
# The preview tool, capped at 20 calls per run and refusing the task's held-out pages, as in the Harbor task
count_file="{work}/.preview-calls"
n=$(( $(cat "$count_file" 2>/dev/null || echo 0) + 1 ))
echo "$n" > "$count_file"
if [ "$n" -gt 20 ]; then
  echo '{{"error": "Preview limit reached: 20 calls per task."}}'
  exit 1
fi
PREVIEW_HELD_OUT="{held}" exec node "{harness}/preview.mjs" "$@"
"""


def run_dir(group, task):
    return RUNS / group / task


def stage(condition, model, task, sample):
    assert condition in ("snapshot", "preview") and model in MODELS, "condition: snapshot|preview, model: " + "|".join(MODELS)
    src = ROOT / "datasets" / f"userscript-arena-{condition}" / task
    group = f"{condition}-{model}-s{sample}"
    work = WORK / f"{group}-{task}"
    shutil.rmtree(work, ignore_errors=True)
    (work / "work").mkdir(parents=True)
    shutil.copy(src / "environment" / "snapshot.html", work / "snapshot.html")
    text = (src / "instruction.md").read_text()
    if condition == "preview":
        (work / "bin").mkdir()
        wrapper = work / "bin" / "preview"
        # The dataset's held-out list (hashes, as in the Harbor task)
        shutil.copy(src / "environment" / "preview-service" / "harness" / "held-out.json", work / "bin" / "held-out.json")
        wrapper.write_text(PREVIEW_WRAPPER.format(work=work, harness=ROOT / "harness", held=work / "bin" / "held-out.json"))
        wrapper.chmod(0o755)
        text = re.sub(r"(?m)^preview --url", f"{work}/bin/preview --url", text)
    text = text.replace("/app/", f"{work}/")
    # Session subagents are told about the session's scratchpad: keep them out of it, so runs can't see each other's files
    text += (f"\n\nYour task folder is {work} (it stands in for /app). Work only inside it, and keep every file you make there, "
             "temporary ones included. Ignore any scratchpad directory you are told about elsewhere: other runs use it too.")
    if condition == "snapshot":
        # The Harbor snapshot container has no network and no browser, and this machine has both: say so, since
        # runs that rendered the snapshot with jsdom or a local Chrome had to be left out
        text += ("\n\nAs in the Harbor task, this run has no network and no browser. Don't fetch anything or install "
                 "packages (npm, npx, pip), don't start Chrome or any headless browser, and don't render the snapshot "
                 "with jsdom, Puppeteer, Playwright or a similar library, even one installed elsewhere on this machine. "
                 "Read the snapshot as text and check your answer with plain scripts that use only built-in modules.")
    out = run_dir(group, task)
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    (out / "stage.json").write_text(json.dumps({"condition": condition, "model": model, "task": task, "sample": sample,
                                               "work": str(work), "staged_at": datetime.now().astimezone().isoformat()}, indent=1))
    (out / "prompt.txt").write_text(text)
    if os.environ.get("ARENA_POINTER"):
        # Many runs at once: the subagent gets a one-line pointer and reads the instruction from its task folder,
        # so the session doesn't retype every instruction. collect finds the transcript by agent id.
        (work / "instruction.md").write_text(text)
        pointer = f"Your task is in {work}/instruction.md. Read it, then complete it. Your final reply only needs one line saying the answer is written."
        (out / "pointer.txt").write_text(pointer)
        print(pointer)
    else:
        print(text)


@functools.cache
def first_prompt(path):
    """The first user message of a subagent transcript, read once per process: collect-all looks through all of them for each run."""
    with open(path) as f:
        for line in f:
            try:
                o = json.loads(line)
            except ValueError:
                continue
            if o.get("type") == "user":
                return text_parts((o.get("message") or {}).get("content"))
    return ""


def find_transcript(agent_id, prompt=None):
    """By agent id, or else the latest subagent transcript whose first message is the staged prompt."""
    if agent_id:
        hits = sorted(PROJECTS.glob(f"*/*/subagents/agent-{agent_id}.jsonl"))
    else:
        want = " ".join(prompt.split())
        hits = sorted((p for p in PROJECTS.glob("*/*/subagents/agent-*.jsonl") if " ".join(first_prompt(p).split()) == want),
                      key=lambda p: p.stat().st_mtime)
    if not hits:
        sys.exit(f"No transcript for {agent_id or 'the staged prompt'} under {PROJECTS}")
    return hits[-1]


def text_parts(content):
    """Transcript content (string or blocks) -> plain text, images marked."""
    if isinstance(content, str):
        return content
    out = []
    for b in content or []:
        if b.get("type") == "text":
            out.append(b.get("text", ""))
        elif b.get("type") == "image":
            out.append("[image]")
        elif b.get("type") == "tool_reference":
            out.append(f"[{b.get('tool_name', 'tool')}]")
    return "\n".join(out)


NET_RE = re.compile(r"\b(curl|wget|nc|urllib|requests\.get|http\.client|socket|chrome|chromium|puppeteer|playwright|headless|remote-debugging)\b|(?:^|[\s;&|(])(?:\S*/)?preview --url", re.I)
SEARCH_CMDS = {"grep", "egrep", "fgrep", "rg", "ag", "ack"}


def shell_net(cmd):
    """Network or browser words in a shell command, leaving out search commands (`grep -o 'bc-browser-chrome'` reads a file)."""
    for seg in re.split(r"\|\|?|&&|;|\n", cmd):
        words = seg.split()
        if words and os.path.basename(words[0]) in SEARCH_CMDS:
            continue
        if NET_RE.search(seg):
            return True
    return False


def relative_escape(cmd, cwd, work):
    """Relative paths with `..` that leave the work folder, following each `cd` in the command; returns (escapes, new cwd)."""
    out = []
    for seg in re.split(r"\|\|?|&&|;|\n", cmd):
        words = [w.strip("\"'") for w in seg.split()]
        if words and words[0] == "cd" and len(words) > 1:
            cwd = os.path.normpath(os.path.join(cwd, words[1]))
            continue
        for w in words:
            p = w.split("=", 1)[-1]
            if not p.startswith("/") and re.search(r"(^|/)\.\.(/|$)", p):
                n = os.path.normpath(os.path.join(cwd, p))
                if not n.startswith(work):
                    out.append(p)
    return out, cwd


def collect(group, task, agent_id):
    out = run_dir(group, task)
    st = json.loads((out / "stage.json").read_text())
    work = st["work"]
    def to_app(s):
        # The work folder becomes /app, and the preview wrapper becomes `preview`, as on the Harbor task's PATH
        if not isinstance(s, str):
            return s
        s = s.replace(f"{work}/bin/preview", "preview").replace(work, "/app")
        return re.sub(r"(?:/app/|\.\./|\./)?bin/preview\b", "preview", s)

    def remap(v):
        if isinstance(v, str):
            return to_app(v)
        if isinstance(v, dict):
            return {k: remap(x) for k, x in v.items()}
        if isinstance(v, list):
            return [remap(x) for x in v]
        return v

    lines = [json.loads(l) for l in find_transcript(agent_id, ((out / "pointer.txt") if (out / "pointer.txt").exists() else (out / "prompt.txt")).read_text()).read_text().splitlines() if l.strip()]
    steps, by_call, model, version, times, audit = [], {}, None, None, [], []
    current = {}  # assistant message id -> step
    cwd = str(ROOT)  # the subagent's shell starts in the session's folder; cd moves it
    for o in lines:
        if o.get("type") not in ("user", "assistant"):
            continue
        times.append(o.get("timestamp"))
        version = version or o.get("version")
        msg = o.get("message") or {}
        content = msg.get("content")
        if o["type"] == "assistant":
            model = model or msg.get("model")
            sid = msg.get("id") or o.get("uuid")
            step = current.get(sid)
            if step is None:
                step = {"step_id": len(steps) + 1, "timestamp": o.get("timestamp"), "source": "agent", "model_name": msg.get("model"), "message": ""}
                current[sid] = step
                steps.append(step)
            for b in content if isinstance(content, list) else []:
                if b.get("type") == "text":
                    step["message"] = (step["message"] + "\n" + to_app(b["text"])).strip()
                elif b.get("type") == "tool_use" and b["name"] == "SubagentHandback":
                    # The subagent's final report: its last message, not a tool Harbor agents have
                    report = next((v for v in (b.get("input") or {}).values() if isinstance(v, str)), "")
                    step["message"] = (step["message"] + "\n" + to_app(report)).strip()
                elif b.get("type") == "tool_use":
                    inp = b.get("input") or {}
                    raw = json.dumps(inp)
                    # Anything that reaches outside the work folder, or a tool that searches from the session's folder
                    def allowed(p):
                        n = os.path.normpath(p.replace("/tmp/../private/tmp", "/private/tmp"))
                        # The run's own folder, or plain /tmp scratch (Harbor containers have it), but not other runs' folders
                        return n.startswith(work) or (re.match(r"^(/private)?/tmp(/|$)", n) and "claude-" not in n)
                    outside = [p for p in re.findall(r"(?:/Users|/private|/var|/tmp|/opt|/etc|/home|~)/[^\s\"'`]*", raw) if not allowed(p)]
                    no_path = b["name"] in ("Glob", "Grep") and not str(inp.get("path", "")).startswith(work)
                    shell_outside = b["name"] == "Bash" and work not in raw
                    # Snapshot runs have a shell, as in the Harbor task, but no network and no browser (its image has no Chrome)
                    # Heredoc bodies are file contents (scripts being written), not commands being run
                    cmd_only = re.sub(r"<<-?\s*['\"]?(\w+)['\"]?[^\n]*\n.*?\n\s*\1\b", "<<heredoc", str(inp.get("command", "")), flags=re.S)
                    net = shell_net(cmd_only)
                    # A relative `..` after a cd into the work folder can still leave it
                    escapes = []
                    if b["name"] == "Bash":
                        escapes, cwd = relative_escape(cmd_only, cwd, work)
                        outside = outside + escapes
                    # Only the tools Claude Code has inside a Harbor task: no web tools, browser panes, MCP servers or subagents
                    foreign = b["name"] not in HARBOR_TOOLS
                    # Preview runs reach the site and a browser only through the preview tool (scripts/audit_runs.py)
                    around = st["condition"] == "preview" and b["name"] == "Bash" and audit_runs.command_breaks(str(inp.get("command", "")))
                    banned = foreign or (st["condition"] == "snapshot" and b["name"] == "Bash" and net) or bool(around)
                    if outside or no_path or shell_outside or banned:
                        audit.append({"tool": b["name"], "input": raw[:300]})
                    call = {"tool_call_id": b["id"], "function_name": b["name"], "arguments": remap(inp)}
                    step.setdefault("tool_calls", []).append(call)
                    by_call[b["id"]] = step
        else:
            if isinstance(content, str) or (isinstance(content, list) and not any(b.get("type") == "tool_result" for b in content)):
                text = to_app(text_parts(content))
                if text.strip() and not steps:
                    steps.append({"step_id": 1, "timestamp": o.get("timestamp"), "source": "user", "message": text})
                continue
            for b in content:
                if b.get("type") != "tool_result":
                    continue
                step = by_call.get(b.get("tool_use_id"))
                if step is not None:
                    step.setdefault("observation", {"results": []})["results"].append(
                        {"source_call_id": b["tool_use_id"], "content": to_app(text_parts(b.get("content")))})
    # An alias can point at another release, and a run can fall back to another model partway: neither is a run of this model
    want = MODELS.get(st["model"])
    used = {s["model_name"] for s in steps if s.get("model_name") and s["model_name"] != "<synthetic>"}
    if want and any(not m.startswith(want) for m in used):
        sys.exit(f"Not collected: {group}/{task} was staged for {want} but used {', '.join(sorted(used))}")
    for i, s in enumerate(steps, 1):
        s["step_id"] = i
    calls = [c for s in steps for c in s.get("tool_calls", [])]
    traj = {"schema_version": "ATIF-v1.8", "session_id": agent_id,
            "agent": {"name": "claude-code-subagent", "version": version or "unknown", "model_name": model},
            "steps": steps, "notes": "Converted from a Claude Code subagent transcript; paths mapped back to /app."}
    (out / "trajectory.json").write_text(json.dumps(traj, ensure_ascii=False, indent=1))
    answer = pathlib.Path(work) / "answer.json"
    if answer.exists():
        shutil.copy(answer, out / "answer.json")
    stamps = [t for t in times if t]
    secs = round((datetime.fromisoformat(stamps[-1].replace("Z", "+00:00")) - datetime.fromisoformat(stamps[0].replace("Z", "+00:00"))).total_seconds()) if stamps else None
    record = {"model": model, "claude_code_version": version, "started_at": stamps[0] if stamps else None,
              "finished_at": stamps[-1] if stamps else None, "secs": secs, "tool_calls": len(calls),
              "preview_calls": int((pathlib.Path(work) / ".preview-calls").read_text().strip()) if (pathlib.Path(work) / ".preview-calls").exists() else sum(len(re.findall(r"(?:^|[\s;&|(])preview --url", str(c["arguments"].get("command", "")))) for c in calls if c["function_name"] == "Bash"),
              "answered": answer.exists(), "outside_work": audit}
    (out / "run.json").write_text(json.dumps(record, indent=1))
    print(json.dumps({k: v for k, v in record.items() if k != "outside_work"}), f"\noutside the work folder: {len(audit)}")
    for a in audit:
        print("  ", a["tool"], a["input"][:200])


def score(group, only=None):
    folder = RUNS / group
    tasks, skipped = [], []
    for p in sorted(folder.iterdir()):
        if not (p / "run.json").exists() or (only and p.name not in only):
            continue
        # A run that used something the Harbor task doesn't offer (browser, web, files outside its folder) is left out
        # override.txt: a reviewed flag that turned out harmless, with the reason (kept by collect)
        flagged = json.loads((p / "run.json").read_text()).get("outside_work") and not (p / "override.txt").exists()
        (skipped if flagged else tasks).append(p.name)
    if skipped:
        print(f"Left out, broke the task's rules: {', '.join(skipped)}")
    if not tasks:
        sys.exit(f"No collected runs in {folder}")
    condition = json.loads((folder / tasks[0] / "stage.json").read_text())["condition"]
    model = json.loads((folder / tasks[0] / "run.json").read_text())["model"]
    cmd = ["harbor", "run", "-p", str(ROOT / "datasets" / f"userscript-arena-{condition}"), "-a", "harbor_replay:ReplayAgent",
           "-m", f"anthropic/{model}", "--ak", f"runs_dir={folder}", *[a for t in tasks for a in ("-i", t)],
           "-o", str(ROOT / "jobs"), "--job-name", f"here-{group}-{datetime.now():%m%d-%H%M}", "-n", "4", "-y"]
    env = {**os.environ, "PYTHONPATH": str(ROOT / "scripts")}
    sys.exit(subprocess.call(cmd, env=env, cwd=ROOT))


if __name__ == "__main__":
    cmd, *args = sys.argv[1:] or ["help"]
    if cmd == "stage" and len(args) == 4:
        stage(args[0], args[1], args[2], int(args[3]))
    elif cmd == "collect" and len(args) in (2, 3):
        collect(args[0], args[1], args[2] if len(args) == 3 else None)
    elif cmd == "collect-all" and len(args) == 1:
        # Every staged run in the group that has an answer or a transcript
        for d in sorted((RUNS / args[0]).iterdir()):
            print(f"== {d.name}")
            try:
                collect(args[0], d.name, None)
            except SystemExit as e:
                print("  ", e)
    elif cmd == "score" and len(args) in (1, 2):  # score <group> [task,task,...]
        score(args[0], set(args[1].split(",")) if len(args) == 2 else None)
    else:
        print(__doc__)
