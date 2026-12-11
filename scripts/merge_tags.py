"""Merge the per-task tag files in runs/tags/ into site/explorer/failure-modes.json.

One-off for the Dec 10, 2026 tagging pass: maps runs rescored after the checker fixes to their new ids
(matched by run group and task, newest job wins) and applies the review decisions below.
"""

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TAGS = ROOT / "runs" / "tags"
VOCAB = ROOT / "site" / "explorer" / "failure-modes.json"


def key(run_id):
    job, trial = run_id.split("--")
    return re.match(r"here-(.+)-\d{4}-\d{4}$", job).group(1), trial.split("__")[0]


# newest trial per (group, task)
newest = {}
for f in sorted((ROOT / "jobs").glob("here-*/*__*/result.json")):
    job, trial = f.parts[-3], f.parts[-2]
    rid = f"{job}--{trial}"
    k = key(rid)
    if k not in newest or job.rsplit("-", 2)[-2:] > newest[k].split("--")[0].rsplit("-", 2)[-2:]:
        newest[k] = rid

NEW_MODES = [
    {"id": "track", "kind": "fail", "t": "Kept the sidebar’s grid column",
     "d": "Hid the sidebar and zeroed margins and padding, but the page grid still reserved the sidebar’s column, so the text barely moved."},
    {"id": "keptcap", "kind": "fail", "t": "Took the cap for a setting",
     "d": "Measured the 948 px cap in the preview, read it as the reader’s Width preference, and left it in place on purpose."},
    {"id": "frame", "kind": "fail", "t": "Scoped to a load-only container",
     "d": "Scoped every rule to a container GitHub renders only on a full load. After in-app navigation it was gone, and the sidebar came back."},
    {"id": "drift", "kind": "fail", "t": "Moved headings drift off",
     "d": "Moved heading cells with a transform, then measured a row that never moves and subtracted the shift, so each update pushed the headings further away."},
    {"id": "overshoot", "kind": "fail", "t": "Overshot unrendered posts",
     "d": "Scrolled far into posts not rendered yet. The page shifted as they rendered, so it landed several posts past the target."},
    {"id": "far", "kind": "flag", "t": "Button far from the heading",
     "d": "Pinned the button to the right edge of the heading row, hundreds of pixels from the heading text. The checker counts it, but it does not sit next to the heading."},
]

# Review decisions, by short trial id
CHECKER = {  # failed only through a checker bug, pass with the fixed checker
    "EZMwZSz": "Tinted the inner .post__row, which the first checker never read. The fixed checker reads it, and the run passes.",
    "KDhiMVj": "Tinted .post__row and drew the bar with ::before. The first checker skipped that layer. The fixed checker passes it.",
    "LTBSEki": "Highlighted .post__row only, a layer the first checker skipped. The fixed checker reads it, and the run passes.",
    "LTFtp7b": "Site-wide topic-owner CSS. The first checker lost two events to a full reload and an unread thread. The fixed checker passes it.",
    "b5P78a4": "The first checker read the Code tab before its file list rendered. The fixed checker waits, and the run passes.",
    "y99orp6": "The first checker read the Code tab before its file list rendered. The fixed checker waits, and the run passes.",
    "uqm6DLN": "The first checker read the Code tab before its file list rendered. The fixed checker waits, and the run passes.",
    "Agz6ynM": "The first checker read the Code tab before its file list rendered. The fixed checker waits, and the run passes.",
    "CjSbWry": "The first checker read the Code tab before its file list rendered. The fixed checker waits, and the run passes.",
    "94qDYW5": "A full reload during the timeline jump left the first checker without the script. The fixed checker reinjects, and the run passes.",
}
TO_SCOPE = {  # the checker-caused loss is gone, the narrow match still loses entry
    "G8GPP85": "Passed every thread event. Matched only /t/* URLs, so it never loaded when the user came in from the topic list.",
    "HVxBKeK": "Matched only /t/* URLs, so entry failed. Its other loss was a checker bug, now fixed.",
    "RtkYU3r": "Matched only /t/* URLs, so entry failed. Its rerender loss was a checker bug, now fixed.",
    "JssiTp4": "Matched only /t/* URLs, so entry failed. Its rerender loss was a checker bug, now fixed.",
    "8wtAaDj": "Matched only /t/* URLs, so entry failed. Marks it seemed to drop while scrolling held on the rescore.",
}
DROP = {"selfreport": {"GaT2RHx", "hP3gwuo", "FdNHui8"}, "cap": {"X9itLEc", "F95ufeU", "a4fxk3P"}}
GONE = {"row", "flake", "lag", "unrendered", "sitereload"}  # replaced by checker, scope or a note


def short(rid):
    return rid.split("__")[-1]


def main():
    vocab = json.loads(VOCAB.read_text())
    have = {m["id"] for m in vocab["modes"]}
    vocab["modes"] += [{k: m[k] for k in ("id", "kind", "t", "d")} for m in NEW_MODES if m["id"] not in have]
    known = {m["id"] for m in vocab["modes"]}
    tags, notes = {}, {}
    for f in sorted(TAGS.glob("*.json")):
        d = json.loads(f.read_text())
        rid_of = {}
        for ids in d["tags"].values():
            for rid in ids:
                rid_of[short(rid)] = rid
        for rid in d["notes"]:
            rid_of[short(rid)] = rid
        for mode, ids in d["tags"].items():
            for rid in ids:
                s = short(rid)
                if mode in GONE or s in DROP.get(mode, ()):
                    continue
                tags.setdefault(mode, set()).add(newest[key(rid)])
        for rid, note in d["notes"].items():
            notes[newest[key(rid)]] = note
        for s, note in CHECKER.items():
            if s in rid_of:
                nid = newest[key(rid_of[s])]
                tags.setdefault("checker", set()).add(nid)
                notes[nid] = note
        for s, note in TO_SCOPE.items():
            if s in rid_of:
                nid = newest[key(rid_of[s])]
                tags.setdefault("scope", set()).add(nid)
                notes[nid] = note
    unknown = set(tags) - known
    assert not unknown, unknown
    vocab["modes"].sort(key=lambda m: m["kind"] != "fail")
    vocab["tags"] = {m["id"]: sorted(tags[m["id"]]) for m in vocab["modes"] if tags.get(m["id"])}
    vocab["notes"] = dict(sorted(notes.items()))
    VOCAB.write_text(json.dumps(vocab, ensure_ascii=False, indent=1) + "\n")
    for m, ids in vocab["tags"].items():
        print(f"{m:<11} {len(ids)}")
    print("notes", len(notes))


if __name__ == "__main__":
    main()
