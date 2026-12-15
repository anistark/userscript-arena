"""Status of the Harbor runs in jobs/: what is running, what is queued, and when it should end.

    python3 scripts/run_status.py            a text summary
    python3 scripts/run_status.py --json     the same data as JSON
    python3 scripts/run_status.py --html     an HTML fragment for a chat widget (the run-status skill shows it)

A job counts as recent when it is unfinished or started within --hours (default 12). Queued models come from a
running `just run-or-all`: the models after the current one in harness/openrouter-models.txt. Times are local.
"""

import argparse
import datetime as dt
import html
import json
import math
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from build_site_data import model_name  # noqa: E402

JOBS = ROOT / "jobs"
MODELS_FILE = ROOT / "harness" / "openrouter-models.txt"


def read_json(p):
    try:
        return json.loads(p.read_text())
    except (OSError, ValueError):
        return None


def parse_time(s):
    """Harbor writes trial times in UTC with a Z and a job's started_at as naive local time"""
    if not s:
        return None
    t = dt.datetime.fromisoformat(s.replace("Z", "+00:00"))
    return t.astimezone() if t.tzinfo else t.astimezone()


def processes():
    """Running `harbor run` jobs by job name, and running `just run-or-all` queues"""
    out = subprocess.run(["ps", "-axo", "lstart,command"], capture_output=True, text=True).stdout
    running, queues = set(), []
    for row in out.splitlines()[1:]:
        # lstart is a fixed 24 characters, e.g. "Tue Dec 15 17:10:55 2026"
        since = dt.datetime.strptime(" ".join(row[:24].split()), "%a %b %d %H:%M:%S %Y").astimezone()
        line = row[24:]
        if "harbor run" in line and "--job-name" in line:
            m = re.search(r"--job-name\s+(\S+)", line)
            if m:
                running.add(m.group(1))
        m = re.match(r"\s*just run-or-all\s+(\S+)(?:\s+(\d+))?(?:\s+(\d+))?", line)
        if m:
            queues.append({"condition": m.group(1), "samples": int(m.group(2) or 1), "since": since})
    return running, queues


def condition_of(cfg):
    path = ((cfg.get("datasets") or [{}])[0] or {}).get("path") or ""
    return path.rsplit("userscript-arena-", 1)[-1] if "userscript-arena-" in path else path


def dataset_tasks(condition):
    d = ROOT / "datasets" / f"userscript-arena-{condition}"
    return sorted(p.name for p in d.iterdir() if p.is_dir()) if d.is_dir() else []


def job_status(jdir, now, live):
    cfg, res = read_json(jdir / "config.json"), read_json(jdir / "result.json")
    if not cfg or not res:
        return None
    agent = (cfg.get("agents") or [{}])[0]
    model_id = (agent.get("model_name") or "").removeprefix("openrouter/").removeprefix("anthropic/")
    condition = condition_of(cfg)
    started, finished = parse_time(res.get("started_at")), parse_time(res.get("finished_at"))
    total = res.get("n_total_trials") or 0

    trials, cost, durations = [], 0.0, []
    seen = set()
    for t in sorted(p for p in jdir.iterdir() if p.is_dir()):
        task = t.name.split("__")[0]
        seen.add(task)
        r = read_json(t / "result.json")
        if not r:
            trials.append({"task": task, "state": "running"})
            continue
        rewards = (r.get("verifier_result") or {}).get("rewards") or {}
        a = r.get("agent_result") or {}
        cost += a.get("cost_usd") or 0
        t0, t1 = parse_time(r.get("started_at")), parse_time(r.get("finished_at"))
        if t0 and t1:
            durations.append((t1 - t0).total_seconds())
        # A trial the checker scored counts by its score, even if the agent then hit an error such as the time
        # limit (the site data does the same). Error means there is no score.
        note = ((r.get("exception_info") or {}).get("exception_type") or "") if rewards else ""
        if not rewards:
            state = "error"
        elif rewards.get("reward") == 1:
            state = "perfect"
        else:
            state = "partial" if (rewards.get("event_share") or 0) > 0 else "failed"
        trials.append({
            "task": task,
            "state": state,
            "passed": rewards.get("events_passed"),
            "of": rewards.get("events_applicable"),
            "minutes": round((t1 - t0).total_seconds() / 60, 1) if t0 and t1 else None,
            "note": note,
        })
    samples = cfg.get("n_samples") or 1
    if samples == 1:
        trials += [{"task": k, "state": "pending"} for k in dataset_tasks(condition) if k not in seen]
    else:
        trials += [{"task": "", "state": "pending"} for _ in range(max(0, total - len(trials)))]

    done = sum(1 for t in trials if t["state"] not in ("running", "pending"))
    running = sum(1 for t in trials if t["state"] == "running")
    if finished:
        state = "finished"
    elif jdir.name in live:
        state = "running"
    else:
        state = "stopped"  # unfinished, and no harbor process has it: killed or crashed

    elapsed = ((finished or now) - started).total_seconds() if started else 0
    eta = None
    if state == "running" and done:
        # Throughput so far, which already reflects the concurrency
        eta = now + dt.timedelta(seconds=elapsed / done * (total - done))
    return {
        "job": jdir.name,
        "model": model_name(model_id) if model_id else agent.get("name"),
        "model_id": model_id,
        "agent": agent.get("name"),
        "condition": condition,
        "state": state,
        "total": total,
        "done": done,
        "running": running,
        "pending": max(0, total - done - running),
        "errors": sum(1 for t in trials if t["state"] == "error"),
        "perfect": sum(1 for t in trials if t["state"] == "perfect"),
        "cost_usd": round(cost, 2),
        "started": started,
        "finished": finished,
        "eta": eta,
        "elapsed_min": round(elapsed / 60, 1),
        "trial_min": round(sum(durations) / len(durations) / 60, 1) if durations else None,
        "concurrency": cfg.get("n_concurrent_trials"),
        "trials": trials,
    }


def collect(hours):
    now = dt.datetime.now().astimezone()
    live, queues = processes()
    jobs = []
    for jdir in sorted(JOBS.iterdir()) if JOBS.is_dir() else []:
        if not jdir.is_dir():
            continue
        j = job_status(jdir, now, live)
        if not j or not j["started"]:
            continue
        if j["state"] != "finished" or (now - j["started"]).total_seconds() < hours * 3600:
            jobs.append(j)
    jobs.sort(key=lambda j: j["started"])

    # A running job with no finished trial yet: expect it to take as long as the finished jobs like it
    for j in jobs:
        if j["state"] == "running" and not j["eta"]:
            like = [(o["finished"] - o["started"]).total_seconds() for o in jobs
                    if o["finished"] and o["condition"] == j["condition"] and o["agent"] == j["agent"]]
            if like:
                j["eta"] = max(now, j["started"] + dt.timedelta(seconds=sum(like) / len(like)))

    # Queued models: the ones after the current model in the model list, for each running run-or-all
    queued = []
    ids = [ln.split()[0] for ln in MODELS_FILE.read_text().splitlines() if ln.strip() and not ln.lstrip().startswith("#")] if MODELS_FILE.exists() else []
    for q in queues:
        current = next((j for j in jobs if j["state"] == "running" and j["condition"] == q["condition"] and j["agent"] == "terminus-2"), None)
        if not current or current["model_id"] not in ids:
            continue
        rest = ids[ids.index(current["model_id"]) + 1:]
        # Expected length of one model's job: finished jobs of this batch, else the current one projected
        batch = [j for j in jobs if j["condition"] == q["condition"] and j["agent"] == "terminus-2" and j["model_id"] in ids]
        lengths = [(j["finished"] - j["started"]).total_seconds() for j in batch if j["finished"]]
        if not lengths and current["eta"]:
            lengths = [(current["eta"] - current["started"]).total_seconds()]
        per = sum(lengths) / len(lengths) if lengths else None
        start = current["eta"]
        for m in rest:
            end = start + dt.timedelta(seconds=per) if start and per else None
            queued.append({"model": model_name(m), "model_id": m, "condition": q["condition"], "trials": len(dataset_tasks(q["condition"])) * q["samples"], "start": start, "eta": end})
            start = end

    active = [j for j in jobs if j["state"] == "running"]
    # The summary covers the current batch: jobs a running run-or-all started, and any other running job.
    # With nothing running, it covers every recent job.
    if active or queues:
        current = [j for j in jobs if j["state"] == "running" or any(
            j["condition"] == q["condition"] and j["started"] >= q["since"] - dt.timedelta(seconds=30) for q in queues)]
    else:
        current = jobs
    for j in jobs:
        j["current"] = j in current
    ends = [j["eta"] for j in active] + [q["eta"] for q in queued]
    summary = {
        "now": now,
        "running_jobs": len(active),
        "queued_models": len(queued),
        "trials_done": sum(j["done"] for j in current),
        "trials_total": sum(j["total"] for j in current) + sum(q["trials"] for q in queued),
        "errors": sum(j["errors"] for j in current),
        "cost_usd": round(sum(j["cost_usd"] for j in current), 2),
        "started": current[0]["started"] if current else None,
        "eta": max(ends) if ends and all(ends) else None,
    }
    return {"summary": summary, "jobs": jobs, "queued": queued}


def hm(t):
    return t.strftime("%H:%M") if t else "?"


def text(data):
    s = data["summary"]
    lines = [
        f"Snapshot {s['now'].strftime('%Y-%m-%d %H:%M:%S %Z')} · {s['running_jobs']} running, {s['queued_models']} queued · trials {s['trials_done']}/{s['trials_total']}"
        f" · errors {s['errors']} · ${s['cost_usd']:.2f} · started {hm(s['started'])} · ends ~{hm(s['eta'])}",
        "",
        f"{'Model':22} {'Cond':9} {'State':9} {'Done':>5} {'Run':>4} {'Wait':>5} {'Perf':>5} {'Err':>4} {'Cost':>7} {'Start':>6} {'End':>6}",
    ]
    for j in data["jobs"]:
        end = j["finished"] or j["eta"]
        lines.append(
            f"{j['model'][:22]:22} {j['condition'][:9]:9} {j['state']:9} {j['done']:>2}/{j['total']:<2} {j['running']:>4} {j['pending']:>5}"
            f" {j['perfect']:>5} {j['errors']:>4} {'$' + format(j['cost_usd'], '.2f'):>7} {hm(j['started']):>6} {('~' if not j['finished'] else '') + hm(end):>6}"
        )
    for q in data["queued"]:
        lines.append(f"{q['model'][:22]:22} {q['condition'][:9]:9} {'queued':9} {0:>2}/{q['trials']:<2} {'':>4} {q['trials']:>5} {'':>5} {'':>4} {'':>7} {'~' + hm(q['start']):>6} {'~' + hm(q['eta']):>6}")
    if not data["jobs"] and not data["queued"]:
        lines.append("No recent jobs.")
    return "\n".join(lines)


# Trial states: a class and a legend label each. The colors are the chat widget's status variables.
STATES = {"perfect": "Perfect", "partial": "Some events", "failed": "No events", "error": "Error", "running": "Running", "pending": "Waiting"}
STYLE = """<style>
.k{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin:0 0 1rem}
.k>div{background:var(--bg-neutral);border-radius:var(--radius);padding:12px 14px}
.l{font-size:13px;color:var(--text-secondary)}.v{font-size:24px;font-weight:500}.m{font-size:12px;color:var(--text-muted)}
.r{display:grid;grid-template-columns:150px minmax(0,1fr) 130px;gap:12px;align-items:center;padding:8px 0;border-top:.5px solid var(--border)}
.n{font-size:14px;font-weight:500}.t{text-align:right;font-size:13px}.v,.t{font-variant-numeric:tabular-nums}
.b{display:flex;gap:3px}.c{flex:1;min-width:10px;height:18px;border-radius:4px;border:1px solid}
.lg{display:inline-flex;align-items:center;gap:5px}.lg .c{flex:none;width:10px;height:10px;min-width:0;border-radius:2px}
.perfect{background:var(--bg-success);border-color:var(--border-success)}.partial{background:var(--bg-warning);border-color:var(--border-warning)}
.failed{background:var(--bg-danger);border-color:var(--border-danger)}.error{background:var(--text-danger);border-color:var(--text-danger)}
.running{background:var(--bg-accent);border-color:var(--border-accent)}.pending{border-style:dashed;border-color:var(--border-strong)}
</style>"""


def widget(data):
    e = html.escape
    s = data["summary"]
    done, total = s["trials_done"], s["trials_total"]
    pct = round(done / total * 100) if total else 0

    def card(label, value, sub=""):
        return f'<div><div class="l">{e(label)}</div><div class="v">{e(value)}</div><div class="m">{e(sub)}</div></div>'

    def cell(t):
        tip = t["task"] or "trial"
        if t.get("of"):
            tip += f": {t['passed']:.0f} of {t['of']:.0f} events"
        if t.get("note"):
            tip += f" ({t['note']})"
        return f'<span class="c {t["state"]}" title="{e(tip + " · " + STATES[t["state"]].lower())}"></span>'

    def row(name, sub_left, cells, right, sub, icon=""):
        icon = f'<i class="ti {icon}" aria-hidden="true"></i> ' if icon else ""
        return (f'<div class="r"><div><div class="n">{e(name)}</div><div class="l" style="font-size:12px">{icon}{e(sub_left)}</div></div>'
                f'<div class="b">{cells}</div><div class="t">{e(right)}<div class="m">{e(sub)}</div></div></div>')

    def job_row(j):
        icon = {"running": "ti-player-play", "finished": "ti-check", "stopped": "ti-alert-triangle"}[j["state"]]
        right = f"{j['done']}/{j['total']} · {j['perfect']} perfect"
        if j["state"] == "finished":
            sub = f"{hm(j['started'])} to {hm(j['finished'])} · ${j['cost_usd']:.2f}"
        elif j["state"] == "running":
            sub = f"{j['running']} running · ends ~{hm(j['eta'])}"
        else:
            sub = "stopped, unfinished"
        if j["errors"]:
            sub += f" · {j['errors']} error{'s' if j['errors'] != 1 else ''}"
        return row(j["model"], f"{j['condition']} · {j['state']}", "".join(cell(t) for t in j["trials"]), right, sub, icon)

    rows = [job_row(j) for j in data["jobs"] if j["current"]]
    for q in data["queued"]:
        cells = "".join(cell({"task": "", "state": "pending"}) for _ in range(q["trials"]))
        rows.append(row(q["model"], f"{q['condition']} · queued", cells, f"0/{q['trials']}", f"~{hm(q['start'])} to ~{hm(q['eta'])}", "ti-clock"))
    earlier = [j for j in data["jobs"] if not j["current"]]
    if earlier:
        rows.append('<div class="l" style="margin:1rem 0 4px">Earlier, finished</div><div style="opacity:.6">' + "".join(job_row(j) for j in earlier) + "</div>")
    if not rows:
        rows.append('<p class="l">No recent jobs.</p>')

    legend = "".join(f'<span class="lg"><span class="c {k}"></span>{v}</span>' for k, v in STATES.items())
    eta = f"~{hm(s['eta'])}" if s["eta"] else ("done" if not s["running_jobs"] else "?")
    left = ""
    if s["eta"]:
        mins = max(0, math.ceil((s["eta"] - s["now"]).total_seconds() / 60))
        left = f"in {mins // 60}h {mins % 60}m" if mins >= 60 else f"in {mins}m"
    since = ""
    if s["started"]:
        mins = int((s["now"] - s["started"]).total_seconds() // 60)
        since = f"{mins // 60}h {mins % 60}m ago" if mins >= 60 else f"{mins}m ago"
    return (
        STYLE
        + f'<h2 class="sr-only">Harbor run status: {done} of {total} trials done, {s["running_jobs"]} running, {s["queued_models"]} queued, expected to end at {eta}.</h2>'
        + '<div class="k">'
        + card("Trials done", f"{done}/{total}", f"{pct}%")
        + card("Models", f"{s['running_jobs']} running", f"{s['queued_models']} queued")
        + card("Started", hm(s["started"]), since)
        + card("Expected end", eta, left)
        + card("Cost so far", f"${s['cost_usd']:.2f}", f"{s['errors']} error{'s' if s['errors'] != 1 else ''}")
        + card("Snapshot taken", s["now"].strftime("%H:%M:%S"), s["now"].strftime("%a %d %b %Y, %Z"))
        + "</div>"
        + f'<div style="height:6px;border-radius:3px;background:var(--bg-neutral);margin:0 0 1rem;overflow:hidden"><div style="height:100%;width:{pct}%;background:var(--border-accent)"></div></div>'
        + "".join(rows)
        + f'<div style="display:flex;flex-wrap:wrap;gap:14px;margin-top:12px;font-size:12px;color:var(--text-secondary)">{legend}</div>'
    )


def jsonable(o):
    if isinstance(o, dt.datetime):
        return o.isoformat(timespec="seconds")
    raise TypeError(type(o))


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--hours", type=float, default=12, help="include finished jobs started within this many hours")
    fmt = ap.add_mutually_exclusive_group()
    fmt.add_argument("--json", action="store_true")
    fmt.add_argument("--html", action="store_true")
    args = ap.parse_args()
    data = collect(args.hours)
    if args.json:
        print(json.dumps(data, default=jsonable, indent=2))
    elif args.html:
        print(widget(data))
    else:
        print(text(data))
