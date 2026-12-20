"""Checker self-test: score every answer in tasks/<id>/answers/ with the generated verifier and compare with source.toml.

The reference answer must pass every event and every other answer must fail at least one, as the spec's QC step asks.
The reference must also leave the rest of the page alone, and an answer that hides the page's header, navigation, sidebars
and footer (DESTRUCTIVE) must be flagged on every task (harness/side-effects.mjs).
Runs the verifier straight on this machine (Chrome, live sites), not in Harbor's containers.

Run: python3 -I scripts/selftest.py [task ...] [--only reference] [--side-effects] [--jobs 3]
"""
import argparse
import concurrent.futures
import json
import pathlib
import subprocess
import tempfile
import tomllib

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATASET = ROOT / "datasets" / "userscript-arena-snapshot"

# Hides the rest of the page whatever the task asked for, so the side-effects check must flag it everywhere
DESTRUCTIVE = {
    "match": ["*://*/*"],
    "css": 'header, nav, footer, aside, [role="navigation"], [role="banner"] { display: none !important }',
    "js": "",
}


def side_effects(task_id: str, name: str, out_root: pathlib.Path) -> tuple[str, str, dict, bool]:
    """Runs only the side-effects check: the reference must raise no flag, the destructive answer must raise one."""
    tests = DATASET / task_id / "tests"
    answer = tests / "reference.json"
    if name == "destructive":
        answer = out_root / "destructive.json"
        answer.write_text(json.dumps(DESTRUCTIVE))
    r = subprocess.run(
        ["node", str(tests / "harness" / "side-effects.mjs"), "--config", str(tests / "task.json"), "--answer", str(answer), "--reference", str(tests / "reference.json")],
        capture_output=True,
        text=True,
        timeout=600,
    )
    lines = [line for line in r.stdout.splitlines() if line.startswith("{")]
    res = json.loads(lines[-1]) if lines else {"checked": False, "why": r.stderr.strip()[-200:]}
    return task_id, name, res, res["checked"] and bool(res["count"]) == (name == "destructive")


def check(task_id: str, answer: pathlib.Path, expect: str, out_root: pathlib.Path) -> tuple[str, str, str, dict, bool]:
    tests = DATASET / task_id / "tests"
    out = out_root / task_id / answer.stem
    subprocess.run(
        ["node", str(tests / "harness" / "verify.mjs"), "--config", str(tests / "task.json"), "--answer", str(answer), "--out", str(out)],
        capture_output=True,
        text=True,
        timeout=1800,
    )
    reward_file = out / "reward.json"
    reward = json.loads(reward_file.read_text()) if reward_file.exists() else {"reward": 0, "harness_error": 1}
    perfect = reward.get("reward") == 1
    ok = (perfect if expect == "perfect" else not perfect) and not reward.get("harness_error")
    return task_id, answer.stem, expect, reward, ok


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("tasks", nargs="*")
    ap.add_argument("--only", help="score only this answer name, e.g. reference")
    ap.add_argument("--side-effects", action="store_true", help="run only the side-effects check's own tests")
    ap.add_argument("--jobs", type=int, default=3)
    args = ap.parse_args()

    work, side = [], []
    for src in sorted((ROOT / "tasks").glob("*/source.toml")):
        task_id = src.parent.name
        if args.tasks and task_id not in args.tasks:
            continue
        if not args.only:
            side += [(task_id, "reference"), (task_id, "destructive")]
        if args.side_effects:
            continue
        for name, expect in tomllib.loads(src.read_text())["answers"].items():
            if args.only and name != args.only:
                continue
            work.append((task_id, src.parent / "answers" / f"{name}.json", expect))

    out_root = pathlib.Path(tempfile.mkdtemp(prefix="ua-selftest-"))
    failures = 0
    with concurrent.futures.ThreadPoolExecutor(args.jobs) as pool:
        for task_id, name, expect, reward, ok in pool.map(lambda w: check(*w, out_root), work):
            failures += not ok
            print(
                f"{'ok  ' if ok else 'FAIL'} {task_id:<17} {name:<10} expect {expect:<11} "
                f"got {reward.get('events_passed', 0)}/{reward.get('events_applicable', 0)}"
                + (" harness error" if reward.get("harness_error") else ""),
                flush=True,
            )
        for task_id, name, res, ok in pool.map(lambda w: side_effects(*w, out_root), side):
            failures += not ok
            got = f"{res['count']} side effects, {res['allowed']} changes allowed" if res["checked"] else f"not checked: {res['why']}"
            eg = "" if ok or not res.get("items") else f", e.g. {json.dumps(res['items'][0], ensure_ascii=False)}"
            print(f"{'ok  ' if ok else 'FAIL'} {task_id:<17} {name:<11} {got}{eg}", flush=True)
    total = len(work) + len(side)
    print(f"{total - failures}/{total} as expected. Verifier output: {out_root}")
    raise SystemExit(1 if failures else 0)


if __name__ == "__main__":
    main()
