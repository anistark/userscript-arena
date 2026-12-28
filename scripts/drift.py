"""Drift check: score the published answers again on today's live sites, and compare with their first scores.

A task's events check an edit against reloads, re-renders and navigation, but not against the site changing its markup
over the following days. This re-runs the same verifier on every published model answer, plus every task's reference
answer as a control: when a reference answer stops passing, the site or the task broke, not the model's script.

  run      python3 -I scripts/drift.py run [--jobs 6] [--name 2026-12-19] [--only task,task]
           scores everything into drift/<name>/ (gitignored). Rerun the same command to resume after a stop
  report   python3 -I scripts/drift.py report [--name 2026-12-19]
           compares with the first scores and writes drift/<name>/summary.json
  recheck  python3 -I scripts/drift.py recheck [--name 2026-12-19]
           scores every changed run and failing reference twice more, after a report. Report again to sort the changes
           into repeatable (every recheck repeats it) and flaky (some recheck doesn't)
  apply    python3 -I scripts/drift.py apply --name <name> --why "what was fixed in the checker"
           after a checker fix: publish this run's scores in place of the first ones, for every answer it scored. Writes
           experiments/rescored/runs.json, which `just site-data` reads. The Harbor trials in jobs/ keep their first scores

The checkers are copied into drift/<name>/checkers/ when a run starts, so a long run uses one version of them even if
the datasets are regenerated meanwhile. Runs the verifier on this machine (Chrome, live sites), like `just selftest`.
"""
import argparse
import concurrent.futures
import json
import pathlib
import shutil
import subprocess
import sys
import tomllib
from datetime import date, datetime, timezone

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATASET = ROOT / "datasets" / "userscript-arena-snapshot"
JOBS = ROOT / "jobs"
RUNS = ROOT / "site" / "src" / "_data" / "runs.json"
DRIFT = ROOT / "drift"
RESCORED = ROOT / "experiments" / "rescored" / "runs.json"


def work_items(only):
    """Every published model answer (site/src/_data/runs.json), then every task's reference answer."""
    items = []
    for row in json.loads(RUNS.read_text()):
        if only and row["task"] not in only:
            continue
        job, trial = row["id"].split("--", 1)
        answer = JOBS / job / trial / "artifacts" / "app" / "answer.json"
        # A run that handed in no answer can't drift: it scored 0 and still would
        if row["submitted"] and answer.exists():
            items.append({"id": row["id"], "task": row["task"], "answer": answer})
    for src in sorted((ROOT / "tasks").glob("*/source.toml")):
        task = src.parent.name
        if not only or task in only:
            items.append({"id": f"reference--{task}", "task": task, "answer": src.parent / "answers" / "reference.json"})
    return items


def freeze_checkers(out):
    """Copy each task's tests/ (task.json and the harness) once, so the whole run uses the same checkers."""
    frozen = out / "checkers"
    if not frozen.exists():
        for tests in sorted(DATASET.glob("*/tests")):
            shutil.copytree(tests, frozen / tests.parent.name, ignore=shutil.ignore_patterns("Dockerfile", "test.sh"))
        commit = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=ROOT, capture_output=True, text=True).stdout.strip()
        (out / "run.json").write_text(json.dumps({"commit": commit, "started": datetime.now(timezone.utc).isoformat(timespec="seconds")}, indent=1))
    return frozen


def score(item, frozen, out, folder="scores"):
    dest = out / folder / item["id"]
    if (dest / "reward.json").exists():
        return item, json.loads((dest / "reward.json").read_text()), True
    tests = frozen / item["task"]
    try:
        subprocess.run(["node", str(tests / "harness" / "verify.mjs"), "--config", str(tests / "task.json"),
                        "--answer", str(item["answer"]), "--out", str(dest)], capture_output=True, text=True, timeout=1800)
    except subprocess.TimeoutExpired:
        pass
    reward_file = dest / "reward.json"
    reward = json.loads(reward_file.read_text()) if reward_file.exists() else None
    return item, reward, False


def run(name, jobs, only):
    out = DRIFT / name
    out.mkdir(parents=True, exist_ok=True)
    frozen = freeze_checkers(out)
    items = work_items(only)
    done = sum((out / "scores" / i["id"] / "reward.json").exists() for i in items)
    print(f"{len(items)} answers, {done} already scored, {jobs} at once -> {out.relative_to(ROOT)}", flush=True)
    n = done
    with concurrent.futures.ThreadPoolExecutor(jobs) as pool:
        for item, reward, cached in pool.map(lambda i: score(i, frozen, out), items):
            if cached:
                continue
            n += 1
            got = "no score" if reward is None else f"{reward.get('events_passed', 0)}/{reward.get('events_applicable', 0)}"
            print(f"[{n}/{len(items)}] {item['id']}: {got}", flush=True)
    print("done", flush=True)


def recheck(name, jobs, rounds=2):
    """Score every changed run (and every failing reference) `rounds` more times, into scores-recheck<n>/.
    A change every recheck repeats is repeatable. One that comes and goes is a flaky script or a flaky page."""
    out = DRIFT / name
    frozen = out / "checkers"
    summary = json.loads((out / "summary.json").read_text())
    ids = {x["id"] for x in summary["detail"] if x["flips"] or x["was_perfect"] != x["now_perfect"]}
    ids |= {f"reference--{t}" for t in summary["references"]["failing_once"]}
    items = [i for i in work_items(set()) if i["id"] in ids]
    print(f"{len(items)} answers to check again, {rounds} times each", flush=True)
    for n in range(1, rounds + 1):
        with concurrent.futures.ThreadPoolExecutor(jobs) as pool:
            for item, reward, cached in pool.map(lambda i: score(i, frozen, out, f"scores-recheck{n}"), items):
                if not cached:
                    got = "no score" if reward is None else f"{reward.get('events_passed', 0)}/{reward.get('events_applicable', 0)}"
                    print(f"[recheck {n}] {item['id']}: {got}", flush=True)
    print("done", flush=True)


def first_scores():
    """The published score of every run: reward and per-event results, as the site has them."""
    return {r["id"]: r for r in json.loads(RUNS.read_text())}


def read_reward(path):
    return json.loads(path.read_text()) if path.exists() else None


def events_of(reward):
    return {k[6:]: v for k, v in (reward or {}).items() if k.startswith("event.")}


def report(name):
    out = DRIFT / name
    tasks = {p.parent.name: tomllib.loads(p.read_text()) for p in (ROOT / "tasks").glob("*/source.toml")}
    first = first_scores()
    rechecks = sorted(out.glob("scores-recheck*"))
    refs, runs = {}, []
    for d in sorted((out / "scores").iterdir()):
        r = read_reward(d / "reward.json")
        again = [x for x in (read_reward(rc / d.name / "reward.json") for rc in rechecks) if x is not None]
        if d.name.startswith("reference--"):
            refs[d.name.split("--", 1)[1]] = {"now": (r or {}).get("reward") == 1, "again": [x.get("reward") == 1 for x in again]}
            continue
        row = first.get(d.name)
        if not row:
            continue
        now = events_of(r)
        # An event counts as changed only where it was scored both times
        flips = [{"event": ev, "was": bool(was), "now": bool(now[ev])}
                 for ev, (was, *_) in row["ev"].items() if was is not None and ev in now and bool(was) != bool(now[ev])]
        now_perfect = (r or {}).get("reward") == 1
        changed = bool(flips) or row["perfect"] != now_perfect
        # Repeatable: every recheck repeats the change. Flaky: some recheck doesn't. A repeatable loss of a perfect score is
        # the drift signal. A repeatable gain more likely means the first score caught a rare failure
        verdict = None
        if changed:
            if not again:
                verdict = "unchecked"
            else:
                repeats = all((x.get("reward") == 1) == now_perfect and
                              all(events_of(x).get(f["event"], f["now"]) == f["now"] for f in flips) for x in again)
                verdict = "repeatable" if repeats else "flaky"
        runs.append({"id": d.name, "task": row["task"], "site": tasks[row["task"]]["page"]["site"], "model": row["model"],
                     "cond": row["cond"], "was_perfect": row["perfect"], "now_perfect": now_perfect,
                     "scored": r is not None and not (r or {}).get("harness_error"), "flips": flips, "verdict": verdict})
    failing_once = sorted(t for t, x in refs.items() if not x["now"])
    # A reference that fails once but passes on a recheck had a flaky page. One that keeps failing marks a broken task
    broken = sorted(t for t in failing_once if not any(refs[t]["again"]))
    fair = [x for x in runs if x["scored"] and x["task"] not in broken]

    def count(xs):
        return {
            "runs": len(xs),
            "were_perfect": sum(x["was_perfect"] for x in xs),
            "changed": sum(x["verdict"] is not None for x in xs),
            "repeatable": sum(x["verdict"] == "repeatable" for x in xs),
            "flaky": sum(x["verdict"] == "flaky" for x in xs),
            "unchecked": sum(x["verdict"] == "unchecked" for x in xs),
            "lost_perfect": sum(x["was_perfect"] and not x["now_perfect"] and x["verdict"] == "repeatable" for x in xs),
            "gained_perfect": sum(not x["was_perfect"] and x["now_perfect"] and x["verdict"] == "repeatable" for x in xs),
        }

    summary = {
        "name": name,
        "run": json.loads((out / "run.json").read_text()),
        "rechecks": len(rechecks),
        "references": {"scored": len(refs), "failing_once": failing_once, "broken_tasks": broken},
        "all": count(fair),
        "by_site": {site: count([x for x in fair if x["site"] == site]) for site in sorted({x["site"] for x in fair})},
        "by_model": {m: count([x for x in fair if x["model"] == m]) for m in sorted({x["model"] for x in fair})},
        "by_task": {t: count([x for x in fair if x["task"] == t]) for t in sorted({x["task"] for x in fair})},
        "left_out": len(runs) - len(fair),
        "detail": runs,
    }
    (out / "summary.json").write_text(json.dumps(summary, indent=1, ensure_ascii=False))
    s = summary["all"]
    print(f"references: {len(refs) - len(failing_once)}/{len(refs)} pass. Failing once: {', '.join(failing_once) or 'none'}. "
          f"Broken after rechecks: {', '.join(broken) or 'none'}")
    print(f"runs compared: {s['runs']} ({summary['left_out']} left out). Changed: {s['changed']} "
          f"(repeatable {s['repeatable']}, flaky {s['flaky']}, unchecked {s['unchecked']}). "
          f"Perfect then: {s['were_perfect']}, lost for good: {s['lost_perfect']}, gained for good: {s['gained_perfect']}")


def apply(name, why):
    """Publish a run's scores after a checker fix. All or nothing: every published answer of the tasks it covers needs a
    fair score. A page that didn't load is a reason to score an answer again. How it came out is not."""
    out = DRIFT / name
    first = first_scores()
    tasks = {d.name.split("--", 1)[1].split("__")[0] for d in (out / "scores").iterdir() if not d.name.startswith("reference--")}
    commit = json.loads((out / "run.json").read_text())
    rescored, unfair = {}, []
    for item in work_items(tasks):
        reward = read_reward(out / "scores" / item["id"] / "reward.json")
        skipped = [] if reward is None else [ev for ev in first.get(item["id"], {}).get("ev", {}) if ev not in events_of(reward)]
        details = read_reward(out / "scores" / item["id"] / "details.json")
        # A scorer that died before printing (Chrome didn't start) leaves no results, which would read as every event failing
        crashed = reward is not None and any("printed no result" in p for p in (details or {}).get("problems", []))
        if reward is None or reward.get("harness_error") or crashed or skipped:
            unfair.append(f"{item['id']}: {'no score' if reward is None else 'harness error' if reward.get('harness_error') else 'the scorer crashed' if crashed else 'skipped ' + ', '.join(skipped)}")
            continue
        if item["id"].startswith("reference--"):
            if reward["reward"] != 1:
                unfair.append(f"{item['id']}: the reference answer does not pass")
            continue
        rescored[item["id"]] = {"why": why, "scored": commit["started"][:10], "rewards": reward, "res": details["res"]}
    if unfair:
        sys.exit("Not applied. Delete these folders in scores/ and run again:\n  " + "\n  ".join(unfair))
    kept = json.loads(RESCORED.read_text()) if RESCORED.exists() else {}
    RESCORED.parent.mkdir(parents=True, exist_ok=True)
    RESCORED.write_text(json.dumps(dict(sorted((kept | rescored).items())), ensure_ascii=False, indent=1) + "\n")
    print(f"{len(rescored)} runs of {', '.join(sorted(tasks))} rescored -> {RESCORED.relative_to(ROOT)}. Next: just site-data")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["run", "recheck", "report", "apply"])
    ap.add_argument("--name", default=date.today().isoformat())
    ap.add_argument("--jobs", type=int, default=6)
    ap.add_argument("--only", default="")
    ap.add_argument("--why", default="", help="apply: what was fixed")
    a = ap.parse_args()
    only = set(filter(None, a.only.split(",")))
    if a.cmd == "run":
        run(a.name, a.jobs, only)
    elif a.cmd == "recheck":
        recheck(a.name, a.jobs)
    elif a.cmd == "apply":
        if not a.why:
            sys.exit("apply needs --why")
        apply(a.name, a.why)
    else:
        report(a.name)
