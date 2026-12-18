"""Rollouts reported from outside: a bundle of answers and trajectories that Harbor scores here, with this repo's checkers.

Any harness can make a bundle. It only has to write one answer.json per task, plus the run's trajectory:

  <bundle>/
    run.toml                         who ran what (see RUN_TOML below)
    <condition>/s<sample>/<task>/    condition: snapshot or preview. sample: s1, s2, ...
      answer.json                    {"match": [...], "css": "...", "js": "..."}. Leave it out if the run handed in none
      trajectory.json                the run's steps in Harbor's ATIF format, or
      transcript.<ext>               any other log of the run (.json, .jsonl, .txt, .md)
      run.json                       optional: {"secs": <wall time in seconds>}

  pack   python3 -I scripts/rollouts.py pack <name> <github-username> <job folder>...
         builds reports/<name>/ from Harbor job folders, with local paths taken out
  check  python3 -I scripts/rollouts.py check <bundle folder or .zip>
         checks the layout, the answers and run.toml, without Docker. A folder that passes is zipped next to itself
  score  python3 -I scripts/rollouts.py score <bundle folder or .zip>
         checks it, then scores every run in Harbor (scripts/harbor_replay.py ReportedAgent). Results land in jobs/

A zip is unpacked into reports/<name>/ first, refusing absolute paths, .. and files the layout doesn't name.
"""
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tomllib
import zipfile
from datetime import date, datetime

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from build_site_data import read_json, sanitize  # noqa: E402

REPORTS = ROOT / "reports"
CONDITIONS = ("snapshot", "preview")
TRANSCRIPT_EXTS = (".json", ".jsonl", ".txt", ".md")
MAX_FILE = 20 << 20  # 20 MiB a file
MAX_BUNDLE = 500 << 20  # 500 MiB unpacked
RUN_TOML = """# Who ran what. `just check-run` checks this file.

# The model id, as the harness named it, and optionally how the site should name it, such as "GLM 5.4"
model = "{model}"
model_name = ""

# The agent or harness that ran the tasks
harness = "{harness}"
harness_version = "{harness_version}"

# Your GitHub username
reported_by = "{by}"

# The commit of this repository whose datasets/ the runs used, and when the runs were made (YYYY-MM-DD)
dataset_commit = "{commit}"
date = "{date}"

# Optional: anything we should know about the runs
notes = ""

# Set this to true once you've read the trajectories and every run kept to its task's rules:
# snapshot runs had no network and no browser, preview runs reached the live page only through the preview tool
# (20 calls at most), no run used web search or fetch, and no run read files outside its task folder.
followed_rules = false
"""
REQUIRED = ("model", "harness", "reported_by", "dataset_commit", "date", "followed_rules")


def tasks():
    return {p.parent.name for p in (ROOT / "tasks").glob("*/source.toml")}


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", str(s).lower()).strip("-") or "run"


# --- pack: Harbor job folders -> a bundle -------------------------------------------------------------------------

def pack(name, by, jobs):
    out = REPORTS / slug(name)
    if out.exists():
        sys.exit(f"{out.relative_to(ROOT)} already exists. Remove it or pick another name.")
    known, counter, models, harnesses, started = tasks(), {}, set(), set(), []
    trials = []
    for job in map(pathlib.Path, jobs):
        for result in sorted(job.glob("*/result.json")):
            r = read_json(result) or {}
            m = re.match(r"userscript-arena/(.+)-(snapshot|preview)$", r.get("task_name", ""))
            agent = r.get("agent_info") or {}
            if not m or m.group(1) not in known or agent.get("name") == "oracle":
                continue
            trials.append((r.get("started_at") or "", result.parent, r, m.group(1), m.group(2)))
    if not trials:
        sys.exit("No model trials of these tasks in those job folders.")
    for start, tdir, r, task, condition in sorted(trials, key=lambda x: x[0]):
        agent = r.get("agent_info") or {}
        models.add((agent.get("model_info") or {}).get("name") or ((r.get("config") or {}).get("agent") or {}).get("model_name") or "")
        harnesses.add((agent.get("name") or "", agent.get("version") or ""))
        started.append(start)
        counter[(task, condition)] = counter.get((task, condition), 0) + 1
        dest = out / condition / f"s{counter[(task, condition)]}" / task
        dest.mkdir(parents=True)
        answer = tdir / "artifacts" / "app" / "answer.json"
        if answer.exists():
            shutil.copy(answer, dest / "answer.json")
        traj = tdir / "agent" / "trajectory.json"
        logs = [traj] if traj.exists() else sorted(p for p in (tdir / "agent").glob("*") if p.suffix in TRANSCRIPT_EXTS and p.is_file())
        if logs:
            target = dest / ("trajectory.json" if logs[0] == traj else "transcript" + logs[0].suffix)
            target.write_text(sanitize(logs[0].read_text(errors="replace")))
        timing = r.get("agent_execution") or {}
        if timing.get("started_at") and timing.get("finished_at"):
            t0, t1 = (datetime.fromisoformat(timing[k].replace("Z", "+00:00")) for k in ("started_at", "finished_at"))
            (dest / "run.json").write_text(json.dumps({"secs": round((t1 - t0).total_seconds())}))
    if len(models) > 1 or len(harnesses) > 1:
        shutil.rmtree(out)
        sys.exit(f"One model and one harness per bundle. These jobs have models {sorted(models)} and harnesses {sorted(harnesses)}.")
    harness, version = harnesses.pop()
    commit = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=ROOT, capture_output=True, text=True).stdout.strip()
    (out / "run.toml").write_text(RUN_TOML.format(model=models.pop(), harness=harness, harness_version=version, by=by,
                                                   commit=commit, date=(min(started) or date.today().isoformat())[:10]))
    problems = check(out, quiet=True)
    print(f"Packed {len(trials)} runs into {out.relative_to(ROOT)}/")
    for p in problems:
        print("  to fix:", p)
    print(f"Read run.toml and fill in what's missing. Then `just check-run {out.relative_to(ROOT)}` checks it and zips it.")


# --- unpack a zip safely --------------------------------------------------------------------------------------------

def allowed(rel):
    parts = rel.split("/")
    if parts == ["run.toml"]:
        return True
    if len(parts) != 4 or parts[0] not in CONDITIONS or not re.fullmatch(r"s\d+", parts[1]):
        return False
    f = parts[3]
    return f in ("answer.json", "trajectory.json", "run.json") or (f.startswith("transcript.") and pathlib.Path(f).suffix in TRANSCRIPT_EXTS)


def unpack(zpath):
    dest = REPORTS / slug(zpath.stem)
    if dest.exists():
        sys.exit(f"{dest.relative_to(ROOT)} already exists. Remove it to unpack {zpath.name} again.")
    with zipfile.ZipFile(zpath) as z:
        infos = [i for i in z.infolist() if not i.is_dir()]
        names = [i.filename for i in infos]
        # A zip made of the folder itself puts everything under one top folder: drop it
        top = {n.split("/", 1)[0] for n in names}
        strip = len(top) == 1 and not any(n == "run.toml" for n in names) and all("/" in n for n in names)
        # Check every entry before writing any, so a bad zip leaves nothing behind
        total, keep = 0, []
        for i in infos:
            rel = i.filename.split("/", 1)[1] if strip else i.filename
            if rel.startswith("/") or ".." in rel.split("/") or "\\" in rel:
                sys.exit(f"Unsafe path in the zip: {i.filename}")
            if rel.startswith("__MACOSX/") or rel.endswith(".DS_Store"):
                continue
            if not allowed(rel):
                sys.exit(f"Not part of a bundle: {i.filename}")
            if i.file_size > MAX_FILE:
                sys.exit(f"Too large: {i.filename} ({i.file_size >> 20} MiB, the limit is {MAX_FILE >> 20})")
            total += i.file_size
            if total > MAX_BUNDLE:
                sys.exit(f"The bundle unpacks to more than {MAX_BUNDLE >> 20} MiB.")
            keep.append((i, rel))
        for i, rel in keep:
            target = dest / rel
            target.parent.mkdir(parents=True, exist_ok=True)
            with z.open(i) as src, open(target, "wb") as f:
                shutil.copyfileobj(src, f)
    return dest


def bundle_dir(arg):
    p = pathlib.Path(arg)
    if p.suffix == ".zip":
        return unpack(p)
    if not p.is_dir():
        sys.exit(f"No bundle at {arg}")
    return p


def groups(folder):
    """(condition folder, sample folder) pairs, in order. Other folders are reported by check as not part of a bundle."""
    return [(c, sd) for c in sorted(folder.iterdir()) if c.is_dir() and c.name in CONDITIONS
            for sd in sorted(c.iterdir(), key=lambda p: (len(p.name), p.name)) if sd.is_dir() and re.fullmatch(r"s\d+", sd.name)]


# --- check ----------------------------------------------------------------------------------------------------------

def check(folder, quiet=False):
    problems, runs = [], 0
    try:
        meta = tomllib.loads((folder / "run.toml").read_text())
    except FileNotFoundError:
        # A bundle from another harness: write a blank run.toml to fill in
        (folder / "run.toml").write_text(RUN_TOML.format(model="", harness="", harness_version="", by="", commit="", date=""))
        meta = {}
        problems.append("run.toml was missing, so check wrote a blank one. Fill it in")
    except tomllib.TOMLDecodeError as e:
        meta = {}
        problems.append(f"run.toml doesn't parse: {e}")
    for k in REQUIRED:
        if meta and meta.get(k) in (None, ""):
            problems.append(f"run.toml: {k} is empty")
    if meta and meta.get("followed_rules") is not True:
        problems.append("run.toml: followed_rules isn't true. Read the trajectories first, and leave out any run that broke its task's rules")
    if meta.get("date") and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(meta["date"])):
        problems.append("run.toml: date isn't YYYY-MM-DD")
    if meta.get("reported_by") and not re.fullmatch(r"[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})", str(meta["reported_by"])):
        problems.append("run.toml: reported_by isn't a GitHub username")
    known = tasks()
    for f in sorted(folder.rglob("*")):
        rel = f.relative_to(folder).as_posix()
        if f.is_dir() or f.name == ".DS_Store":
            continue
        if not allowed(rel):
            problems.append(f"not part of a bundle: {rel}")
        elif f.stat().st_size > MAX_FILE:
            problems.append(f"{rel} is {f.stat().st_size >> 20} MiB, over the {MAX_FILE >> 20} MiB limit")
    for cdir, sdir in groups(folder):
        for tdir in sorted(p for p in sdir.iterdir() if p.is_dir()):
            rel = tdir.relative_to(folder).as_posix()
            if tdir.name not in known:
                problems.append(f"{rel}: no task called {tdir.name}")
                continue
            runs += 1
            a = tdir / "answer.json"
            if a.exists():
                ans = read_json(a)
                if not isinstance(ans, dict) or not isinstance(ans.get("match"), list) or not all(isinstance(m, str) for m in ans["match"]) \
                        or not all(isinstance(ans.get(k, ""), str) for k in ("css", "js")):
                    problems.append(f"{rel}/answer.json isn't {{\"match\": [...], \"css\": \"...\", \"js\": \"...\"}}")
            logs = [p for p in tdir.iterdir() if p.name == "trajectory.json" or p.name.startswith("transcript.")]
            if not logs:
                problems.append(f"{rel}: no trajectory.json or transcript. Every run needs one, so it can be checked against the rules")
            elif logs[0].name == "trajectory.json" and read_json(logs[0]) is None:
                problems.append(f"{rel}/trajectory.json isn't JSON")
            if (tdir / "run.json").exists() and not isinstance(read_json(tdir / "run.json"), dict):
                problems.append(f"{rel}/run.json isn't a JSON object")
    if not runs:
        problems.append("no runs: expected <condition>/s<sample>/<task>/ folders")
    commit = str(meta.get("dataset_commit") or "")
    if commit:
        known_commit = subprocess.run(["git", "cat-file", "-e", f"{commit}^{{commit}}"], cwd=ROOT, capture_output=True).returncode == 0
        if not known_commit:
            print(f"note: dataset_commit {commit} isn't in this checkout, so it can't be compared with the current datasets")
        elif subprocess.run(["git", "diff", "--quiet", commit, "HEAD", "--", "datasets/"], cwd=ROOT).returncode != 0:
            print(f"note: datasets/ changed since {commit}. The runs are scored with the current checkers")
    if not quiet:
        for p in problems:
            print("problem:", p)
        print(f"{runs} runs, {len(problems)} problem{'' if len(problems) == 1 else 's'}" + ("" if problems else ". Ready to score"))
    return problems


# --- score ----------------------------------------------------------------------------------------------------------

def score(arg):
    folder = bundle_dir(arg).resolve()
    if check(folder):
        sys.exit(1)
    meta = tomllib.loads((folder / "run.toml").read_text())
    stamp = datetime.now().strftime("%m%d-%H%M")
    env = {**os.environ, "PYTHONPATH": str(ROOT / "scripts")}
    failed = 0
    for cdir, sdir in groups(folder):
        group = [t.name for t in sorted(sdir.iterdir()) if t.is_dir()]
        job = f"reported-{slug(meta['reported_by'])}-{slug(meta['model'])}-{cdir.name}-{sdir.name}-{stamp}"
        cmd = ["harbor", "run", "-p", str(ROOT / "datasets" / f"userscript-arena-{cdir.name}"), "-a", "harbor_replay:ReportedAgent",
               "-m", str(meta["model"]), "--ak", f"runs_dir={sdir}", "--ak", f"report={folder / 'run.toml'}",
               *[a for t in group for a in ("-i", t)], "-o", str(ROOT / "jobs"), "--job-name", job, "-n", "4", "-y"]
        print(f"== {cdir.name} {sdir.name}: {len(group)} runs -> jobs/{job}")
        failed += subprocess.call(cmd, env=env, cwd=ROOT) != 0
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    cmd, *args = sys.argv[1:] or ["help"]
    if cmd == "pack" and len(args) >= 3:
        pack(args[0], args[1], args[2:])
    elif cmd == "check" and len(args) == 1:
        folder = bundle_dir(args[0])
        if check(folder):
            sys.exit(1)
        if not args[0].endswith(".zip"):
            # Ready: zip it to attach to the issue
            zipped = pathlib.Path(shutil.make_archive(str(folder), "zip", folder))
            print(f"Zipped to {zipped.relative_to(ROOT) if zipped.is_relative_to(ROOT) else zipped} ({zipped.stat().st_size >> 10} KiB). Attach it to a \"Report a run\" issue.")
    elif cmd == "score" and len(args) == 1:
        score(args[0])
    else:
        print(__doc__)
