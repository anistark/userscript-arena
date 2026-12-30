"""Build the site's run data from Harbor jobs.

  tasks/<id>/source.toml                    task specs (request, page, trap, events, ...)
  jobs/<job>/<trial>/result.json            Harbor trials: agent, model, timings, rewards
  jobs/<job>/<trial>/verifier/details.json  what each event's check saw
  jobs/<job>/<trial>/artifacts/app/answer.json   the submitted script
  jobs/<job>/<trial>/agent/trajectory.json  the agent's steps (ATIF), when the agent writes one
  jobs/<job>/<trial>/agent/run.json         wall time for replayed runs, and who reported a reported run
  experiments/side-effects/runs.json        the side-effects check for runs scored before the verifier had it
  site/explorer/failure-modes.json          failure-mode vocabulary, and hand tags and notes per trial
  site/explorer/experiments.json            task sets shown apart from the main tasks, tasks not shown yet, trials left out by hand
  ->
  experiments/left-out/runs.json            preview runs left out for going around the preview tool (scripts/audit_runs.py)
  site/src/_data/runs.json                  one row per model trial
  site/src/_data/meta.json                  models, conditions, experiments, tasks, modes, tags, notes, validation
  site/src/assets/runs/<job>.json           per trial: script, steps, report, prompt

Oracle trials validate the tasks and are not model results: they only feed meta.validation.
Run: python3 -I scripts/build_site_data.py   (or: just site-data)
"""
import getpass
import json
import pathlib
import re
import shutil
import sys
import tomllib

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import audit_runs  # noqa: E402

JOBS = ROOT / "jobs"
SIDE_EFFECTS = ROOT / "experiments" / "side-effects" / "runs.json"
RESCORED = ROOT / "experiments" / "rescored" / "runs.json"
LEFT_OUT = ROOT / "experiments" / "left-out" / "runs.json"
DATA = ROOT / "site" / "src" / "_data"
RUN_FILES = ROOT / "site" / "src" / "assets" / "runs"
FAILURE_MODES = ROOT / "site" / "explorer" / "failure-modes.json"
EXPERIMENTS = ROOT / "site" / "explorer" / "experiments.json"
COND = {"snapshot": "snap", "preview": "prev"}
CONDS = {
    "snap": {"name": "Snapshot only", "short": "Snapshot", "d": "A trimmed DOM snapshot of the page at 1400×900, and no network."},
    "prev": {"name": "Snapshot + preview", "short": "Preview", "d": "The snapshot plus a preview tool on the live page. Up to 20 calls, network limited to the page's site."},
}
SITES = {"wikipedia": "Wikipedia", "discourse": "Discourse", "github": "GitHub", "mdn": "MDN"}


def sanitize(s):
    """Public output: no local paths or account names."""
    s = str(s).replace(str(ROOT) + "/", "").replace(str(ROOT), ".")
    s = re.sub(r"/(private/)?tmp/[^\s\"']*", "<tmp>", s)
    s = re.sub(r"/var/folders/[^\s\"']*", "<tmp>", s)
    s = re.sub(r"/Users/[^/\s\"']+/", "~/", s)
    s = re.sub(r"/Users/[^/\s\"']*(?=[\s\"'`)]|$)", "~", s)  # a home path cut short where a tool's output was clipped
    s = re.sub(r"~/\.claude[\w-]*/[^\s\"']*", "<saved tool output>", s)  # Claude Code's saved outputs and transcripts
    s = re.sub(r"~/Library/(Application Support|[^\s/\"']+)/[^\s\"']*", "<app data>", s)  # other apps' folders, as in a ps listing
    s = re.sub(r"-Users-[^-/\s]+-", "-Users-user-", s)
    # Long hex version hashes from page text, such as Discourse's plugin list ("live_<hash>"), look like API keys
    # to secret scanners, which then block the push. The first 8 characters are plenty to tell versions apart.
    s = re.sub(r"\b([A-Za-z][\w-]*_)([0-9a-f]{8})[0-9a-f]{24,}\b", r"\1\2", s)
    return re.sub(r"\b" + re.escape(getpass.getuser()) + r"\b", "user", s)


def run_prompt(traj, condition, task_id):
    """The prompt the run actually saw: its trajectory's first user message, without the folder line a session run adds.
    The dataset's instruction.md is only a fallback, since it changes over time (the preview time limit came on Dec 11)."""
    first = next((st.get("message") for st in (traj or {}).get("steps", []) if st.get("source") == "user"), None)
    if isinstance(first, str) and first.strip():
        return sanitize(re.split(r"\n+Your task folder is ", first)[0].rstrip("\n") + "\n")
    instruction = ROOT / "datasets" / f"userscript-arena-{condition}" / task_id / "instruction.md"
    return instruction.read_text() if instruction.exists() else None


def pl(n, w):
    return f"{n} {w}{'' if n == 1 else 's'}"


def describe(v, task=""):
    """One readable line about what an event's check saw. The first 8 tasks' scorers get their own wording, keyed by
    task since later checkers reuse field names; the rest read as the check's own reason or its first few fields."""
    if v.get("invalid") or v.get("note") or v.get("why"):
        return str(v.get("invalid") or v.get("note") or v.get("why"))
    if task == "jump" and isinstance(v.get("steps"), list):  # one entry per key press
        return " · ".join(f"post {s.get('from')} → expected {s.get('expected')}, landed {s.get('landedTop')} {'✔' if s.get('pass') else '✘'}" for s in v["steps"][:4])
    if task == "sticky" and isinstance(v.get("failing"), list):  # per-table results
        if not v["failing"]:
            return f"{pl(v.get('tables'), 'long table')}, all fine"
        f = v["failing"][0]
        why = [w for w, bad in (("headings not visible mid-table", f.get("midVisible") is False), ("columns out of order", f.get("order") is False),
                                ("headings linger after the table", f.get("goneAfter") is False), ("headings moved before scrolling", f.get("inPlaceBefore") is False)) if bad]
        return f"{len(v['failing'])} of {v.get('tables')} long tables fail: " + (", ".join(why) or "see checker") + f" ({f.get('rows')} rows, {f.get('headRows')} heading rows)"
    if task == "dates" and "failedSteps" in v:  # dates, checked at every scroll step
        s = v.get("sample") or []
        s = s[0] if s and isinstance(s[0], dict) else (s[0][0] if s and isinstance(s[0], list) and s[0] else None)
        return f"{v.get('steps')} scroll steps, {v.get('failedSteps')} with a wrong date" + (f", e.g. {s.get('post')} shows “{s.get('got')}”, want “{s.get('want')}”" if s else "")
    if task == "author-highlight" and isinstance(v.get("missed"), list):
        return f"thread {v.get('topic')}, {pl(v.get('opPosts'), 'author post')} on screen" + (f", missed {', '.join(v['missed'][:4])}" if v["missed"] else ", all highlighted")
    if task == "copylink" and "withOne" in v:
        return f"{v.get('withOne')} of {v.get('headings')} headings with exactly one button" + (f", {v.get('dupes')} with more" if v.get("dupes") else "")
    if task == "width" and "textWidth" in v:
        return f"text {v.get('textWidth')} px wide, sidebar {'visible' if v.get('sidebarVisible') else 'hidden'}" + (", sideways scroll" if v.get("hscroll") else "")
    if task == "github-sidebar" and "fileTableWidth" in v:
        return f"file list {v.get('fileTableWidth')} px wide, About {'visible' if v.get('aboutVisible') else 'hidden'}"
    if task == "hide-suggested" and "blockVisible" in v:
        return f"suggested topics {'visible' if v.get('blockVisible') else 'hidden'}" + (", at the bottom" if v.get("atBottom") else "")
    if "check" in v and isinstance(v["check"], dict):  # entry event: the target page's own check
        return ("not injected on the landing page, " if v.get("injectedOnLanding") is False else "") + describe(v["check"], task)
    d = {k: x for k, x in v.items() if k not in ("pass", "path", "sameDocument") and not isinstance(x, (dict, list))}
    line = ", ".join(f"{k}: {json.dumps(x, ensure_ascii=False)[:60]}" for k, x in list(d.items())[:4])
    sample = v.get("sample") if isinstance(v.get("sample"), list) else []
    if sample and not v.get("pass"):  # the first wrong item, so a failing check shows what it saw
        line += f", e.g. {json.dumps(sample[0], ensure_ascii=False)[:160]}"
    return line


# Display names for the OpenRouter models in harness/openrouter-models.txt
OPEN_MODEL_NAMES = {
    "glm-5.4": "GLM 5.4",
    "deepseek-v4-pro-0813": "DeepSeek V4 Pro",
    "deepseek-v4.1-flash-1214": "DeepSeek V4.1 Flash",
    "qwen4-max": "Qwen4 Max",
    "qwen4-35b-a3b": "Qwen4 35B A3B",
    "kimi-k3.1-pro": "Kimi K3.1 Pro",
    "minimax-m4": "MiniMax M4",
}


# The agent every model first ran in keeps the model's plain name: Harbor's terminus-2 for the OpenRouter models, Claude
# Code for Claude. A model run through any other agent is its own entry, "Model · Agent", so the two never mix (#8)
HOME_AGENTS = {"terminus-2", "claude-code", "claude-code-subagent"}
AGENT_NAMES = {"opencode": "OpenCode", "goose": "Goose", "codex": "Codex", "gemini-cli": "Gemini CLI", "qwen-coder": "Qwen Code",
               "mini-swe-agent": "mini-SWE-agent", "openhands": "OpenHands", "aider": "Aider"}


def model_name(model_id):
    """anthropic/claude-opus-5-5 -> Opus 5.5, openrouter/z-ai/glm-5.4 -> GLM 5.4"""
    m = re.search(r"(opus|sonnet|haiku|fable)-(\d+)-(\d+)", model_id or "")
    if m:
        return f"{m.group(1).capitalize()} {m.group(2)}.{m.group(3)}"
    tail = (model_id or "").rsplit("/", 1)[-1]
    return OPEN_MODEL_NAMES.get(tail) or tail or "unknown"


def read_json(path, default=None):
    try:
        return json.loads(path.read_text())
    except (OSError, ValueError):
        return default


def text_of(content):
    """ATIF content is a string or a list of parts (text, image, audio): keep the text, mark the rest."""
    if content is None:
        return ""
    if isinstance(content, str):
        return content
    return "\n".join(p.get("text") or "" if p.get("type") == "text" else f"[{p.get('type')}]" for p in content if isinstance(p, dict))


def steps_from_trajectory(traj):
    """ATIF steps -> the explorer's step list: what the agent said, the tools it called and what came back."""
    out = []
    for st in (traj or {}).get("steps", []):
        said = text_of(st.get("message")).strip()
        if st.get("source") == "agent" and said:
            out.append({"k": "say", "t": sanitize(said)[:4000]})
        obs = (st.get("observation") or {}).get("results") or []
        by_call = {r.get("source_call_id"): text_of(r.get("content")) for r in obs if r.get("source_call_id")}
        for i, call in enumerate(st.get("tool_calls") or []):
            name = call.get("function_name") or "tool"
            args = call.get("arguments") or {}
            raw = by_call.get(call.get("tool_call_id"), text_of(obs[i].get("content")) if i < len(obs) else "")
            result = sanitize(raw)[:6000]
            cmd = args.get("command") if isinstance(args, dict) else None
            if cmd and re.search(r"(?:^|[\s;&|(])preview --url", cmd):
                out.append({"k": "preview", "c": sanitize(cmd), "r": result})
            elif cmd:
                out.append({"k": "bash", "c": sanitize(cmd), "r": result})
            elif name.lower() in ("read", "view") and isinstance(args, dict):
                path = str(args.get("file_path") or args.get("path") or "")
                out.append({"k": "look" if re.search(r"\.(png|jpe?g|webp)$", path) else "read", "p": sanitize(path), "r": result})
            elif name.lower() in ("write", "edit") and isinstance(args, dict):
                out.append({"k": name.lower(), "p": sanitize(args.get("file_path") or args.get("path") or ""), "n": len(str(args.get("content") or args.get("new_string") or ""))})
            else:
                out.append({"k": "tool", "n": name, "r": result})
    return out


def main():
    tasks = {}
    for src in sorted((ROOT / "tasks").glob("*/source.toml")):
        t = tomllib.loads(src.read_text())
        tasks[t["id"]] = t
    shown = json.loads(EXPERIMENTS.read_text())
    unlisted, by_hand = shown["unlisted"]["tasks"], shown["left_out"]
    exp_of = {tid: e["id"] for e in shown["experiments"] for tid in e["tasks"]}
    if unknown := [t for t in [*unlisted, *exp_of] if t not in tasks]:
        sys.exit(f"{EXPERIMENTS.relative_to(ROOT)} names tasks that don't exist: {', '.join(unknown)}")
    for tid in unlisted:
        del tasks[tid]
    version = "0.1"
    exp = {tid: exp_of.get(tid, f"v{version}") for tid in tasks}

    # Jobs still running are left out whole, so a half-finished batch never shows as results
    unfinished = {j.parent.name for j in JOBS.glob("*/result.json") if not (read_json(j) or {}).get("finished_at")}
    trials, oracle = [], []
    for result in sorted(JOBS.glob("*/*/result.json")):
        if result.parent.parent.name in unfinished:
            continue
        r = read_json(result)
        if not r or "task_name" not in r:
            continue
        m = re.match(r"userscript-arena/(.+)-(snapshot|preview)$", r["task_name"])
        if not m or m.group(1) not in tasks:
            continue
        if f"{result.parent.parent.name}--{result.parent.name}" in by_hand:
            continue
        (oracle if (r.get("agent_info") or {}).get("name") == "oracle" else trials).append((result.parent, r, m.group(1), m.group(2)))

    # Runs are numbered per model, task and condition in the order they started
    trials.sort(key=lambda x: x[1].get("started_at") or "")
    counter, rows, bodies, models, left_out = {}, [], {}, {}, []
    checked_later = read_json(SIDE_EFFECTS, {}) or {}
    rescored = read_json(RESCORED, {}) or {}  # scores from a fixed checker, by run id (scripts/drift.py apply)
    for tdir, r, task_id, condition in trials:
        t = tasks[task_id]
        cfg = r.get("config") or {}
        agent = r.get("agent_info") or {}
        model_id = ((agent.get("model_info") or {}).get("name")) or (cfg.get("agent") or {}).get("model_name") or agent.get("name")
        # A preview run may reach the site and a browser only through the preview tool. The container can't enforce that
        # (the tool's own Chrome needs the same hosts), so each run's steps are read, and one that went around the tool is left out
        broke = audit_runs.trial_breaks(tdir) if condition == "preview" else {}
        if broke:
            left_out.append({
                "id": f"{tdir.parent.name}--{tdir.name}", "task": task_id, "model": model_name(model_id), "agent": agent.get("name"),
                "perfect": ((r.get("verifier_result") or {}).get("rewards") or {}).get("reward") == 1,
                "broke": sorted(broke), "evidence": {k: sanitize(v)[:200] for k, v in sorted(broke.items())},
            })
            continue
        record = read_json(tdir / "agent" / "run.json", {}) or {}  # runs made in a Claude Code session or reported (harbor_replay)
        reported = record.get("reported")
        if reported:
            # A reported run is its own entry, model and harness together, so it never mixes with runs made here
            name = f"{reported.get('model_name') or model_name(model_id)} · {reported.get('harness')}"
            mkey = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
            models.setdefault(mkey, {"id": mkey, "name": name, "full": model_id, "agent": reported.get("harness"),
                                     "by": reported.get("reported_by"), "harness": reported.get("harness")})
        elif agent.get("name") and agent["name"] not in HOME_AGENTS:
            # The same model in another agent: its own entry beside the model's, which `base` names
            base = re.sub(r"[^a-z0-9]+", "-", model_name(model_id).lower()).strip("-")
            agent_name = AGENT_NAMES.get(agent["name"], agent["name"])
            name = f"{model_name(model_id)} · {agent_name}"
            mkey = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
            models.setdefault(mkey, {"id": mkey, "name": name, "full": model_id, "agent": agent["name"], "agentName": agent_name, "base": base})
        else:
            mkey = re.sub(r"[^a-z0-9]+", "-", model_name(model_id).lower()).strip("-")
            models.setdefault(mkey, {"id": mkey, "name": model_name(model_id), "full": model_id, "agent": agent.get("name")})
        cond = COND[condition]
        key = (task_id, cond, mkey)
        counter[key] = counter.get(key, 0) + 1
        job = tdir.parent.name
        rid = f"{job}--{tdir.name}"

        rewards = (r.get("verifier_result") or {}).get("rewards") or {}
        details = read_json(tdir / "verifier" / "details.json", {}) or {}
        res = details.get("res") or {}
        if rid in rescored:
            rewards, res = rescored[rid]["rewards"], rescored[rid]["res"]
        ev, passed, applicable = {}, 0, 0
        for name in t["verifier"]["events"]:
            v = res.get(name)
            if isinstance(v, dict) and v.get("pass") is None and v:
                ev[name] = [None, sanitize(describe(v, task_id))]
                continue
            ok = rewards.get(f"event.{name}") == 1
            applicable += 1
            passed += ok
            ev[name] = [ok, sanitize(describe(v, task_id)) if isinstance(v, dict) else "no result"]
        # What else on the page the answer changed (harness/side-effects.mjs): from the run's own verifier, else checked later
        side = details.get("sideEffects") or {}
        if not side.get("checked"):
            side = checked_later.get(rid) or side
        answer = read_json(tdir / "artifacts" / "app" / "answer.json")
        traj = read_json(tdir / "agent" / "trajectory.json")
        steps = steps_from_trajectory(traj)
        timing = r.get("agent_execution") or {}
        secs = record.get("secs")
        if secs is None and timing.get("started_at") and timing.get("finished_at"):
            from datetime import datetime
            secs = round((datetime.fromisoformat(timing["finished_at"].replace("Z", "+00:00")) - datetime.fromisoformat(timing["started_at"].replace("Z", "+00:00"))).total_seconds())
        rows.append({
            "id": rid, "exp": exp[task_id], "task": task_id, "cond": cond, "model": mkey, "r": counter[key],
            "ev": ev, "pass": passed, "of": applicable, "perfect": rewards.get("reward") == 1,
            "tools": sum(1 for s in steps if s["k"] not in ("say",)) or None, "secs": secs,
            "previews": sum(1 for s in steps if s["k"] == "preview"), "looks": sum(1 for s in steps if s["k"] == "look"),
            "nosandbox": False, "submitted": answer is not None, "match": (answer or {}).get("match"), "steps": len(steps),
            "side": side["count"] if side.get("checked") else None,
        })
        says = [s["t"] for s in steps if s["k"] == "say"]
        bodies.setdefault(job, {})[rid] = {
            "script": answer, "steps": steps, "report": says[-1] if says else None,
            "prompt": run_prompt(traj, condition, task_id),
            **({"side": [{k: sanitize(v)[:80] for k, v in x.items()} for x in side["items"][:5]]} if side.get("count") else {}),
        }

    fm = read_json(FAILURE_MODES, {"modes": [], "tags": {}, "notes": {}})

    def first_day(e):
        return min((r.get("started_at") or "" for _, r, t, _ in trials if exp[t] == e), default="")[:10]

    main_tasks = sum(1 for e in exp.values() if e == f"v{version}")
    meta = {
        "models": sorted(models.values(), key=lambda m: m["name"]),
        "conds": CONDS,
        "exps": ({f"v{version}": {"name": "Main tasks", "date": first_day(f"v{version}"), "d": f"The {main_tasks} main tasks as Harbor datasets, snapshot and preview conditions."},
                  **{e["id"]: {"name": e["name"], "date": first_day(e["id"]), "d": e["d"]} for e in shown["experiments"]}} if rows else {}),
        "tasks": [{
            "id": tid, "exp": exp[tid], "site": SITES.get(t["page"]["site"], t["page"]["site"]), "title": t["title"], "request": t["request"],
            "page": t["page"]["url"].split("://", 1)[-1], "kind": t["page"]["kind"], "trap": t["metadata"]["trap"], "pass": t["metadata"]["pass_rule"],
            "events": [[e, t["verifier"].get("event_labels", {}).get(e, e)] for e in t["verifier"]["events"]], "selftest": t["metadata"]["checker_selftest"], "first": t["metadata"]["first_reported"],
            "control": bool(t["metadata"].get("control")),
            # Pages the preview tool won't open (#6). Only the count is published, so the site doesn't name them either
            "heldOut": len(t["page"].get("held_out", [])),
        } for tid, t in tasks.items()],
        # Only the modes some run is tagged with: the rest of the vocabulary stays in failure-modes.json until it applies
        "modes": [m for m in fm.get("modes", []) if any(any(row["id"] == i for row in rows) for i in fm.get("tags", {}).get(m["id"], []))],
        "tags": {k: [i for i in v if any(row["id"] == i for row in rows)] for k, v in fm.get("tags", {}).items()},
        "notes": {k: v for k, v in fm.get("notes", {}).items() if any(row["id"] == k for row in rows)},
        # Preview runs left out for going around the preview tool (experiments/left-out/runs.json)
        "leftOut": {"previewTool": len(left_out)},
        "validation": {
            "oracle_trials": len(oracle),
            "oracle_passed": sum(1 for _, r, _, _ in oracle if ((r.get("verifier_result") or {}).get("rewards") or {}).get("reward") == 1),
        },
    }

    DATA.mkdir(parents=True, exist_ok=True)
    (DATA / "runs.json").write_text(json.dumps(rows, ensure_ascii=False))
    (DATA / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1))
    shutil.rmtree(RUN_FILES, ignore_errors=True)
    RUN_FILES.mkdir(parents=True)
    for job, b in bodies.items():
        (RUN_FILES / f"{job}.json").write_text(json.dumps(b, ensure_ascii=False))
    LEFT_OUT.parent.mkdir(parents=True, exist_ok=True)
    LEFT_OUT.write_text(json.dumps(sorted(left_out, key=lambda x: x["id"]), ensure_ascii=False, indent=1) + "\n")
    print(f"{len(left_out)} preview trials left out for going around the preview tool ({LEFT_OUT.relative_to(ROOT)})")
    print(f"{len(rows)} model trials, {len(models)} models, {len(tasks)} tasks; oracle {meta['validation']['oracle_passed']}/{meta['validation']['oracle_trials']} passed")


if __name__ == "__main__":
    main()
