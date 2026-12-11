"""Checker self-test: score every answer in tasks/<id>/answers/ with the generated verifier and compare with source.toml.

The reference answer must pass every event and every other answer must fail at least one, as the spec's QC step asks.
Runs the verifier straight on this machine (Chrome, live sites), not in Harbor's containers.

Run: python3 -I scripts/selftest.py [task ...] [--only reference] [--jobs 3]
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
    ap.add_argument("--jobs", type=int, default=3)
    args = ap.parse_args()

    work = []
    for src in sorted((ROOT / "tasks").glob("*/source.toml")):
        task_id = src.parent.name
        if args.tasks and task_id not in args.tasks:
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
    print(f"{len(work) - failures}/{len(work)} as expected. Verifier output: {out_root}")
    raise SystemExit(1 if failures else 0)


if __name__ == "__main__":
    main()
