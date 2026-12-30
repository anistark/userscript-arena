"""Self-test of the preview tool as a service, inside Harbor's containers (needs Harbor and Docker, no model and no key).

In a preview task the agent's container reaches the preview service and nothing else, and the service reaches the page's
site and nothing else (scripts/build_datasets.py, harness/preview-server.mjs). This checks that from the agent's side: it
copies generated preview tasks to a scratch folder, swaps the reference answer for a probe that uses the container the
way an agent would, runs them with Harbor's oracle agent and reads what the probe saw.

  python3 -I scripts/preview_selftest.py                 one task per site
  python3 -I scripts/preview_selftest.py jump width      these tasks
  python3 -I scripts/preview_selftest.py --all           every preview task (slow)

What each task must show:
  preview      the tool opens the task's page, evaluates in it and saves a screenshot in the agent's folder
  draft        a draft bundle is injected
  addresses    a draft whose match doesn't cover the page is not, and the output says why
  held-out     a held-out page is refused (tasks that have one)
  other site   the tool refuses a site that isn't the task's
  gate         a page that sends itself to another site doesn't get there: the service's network gate stops its Chrome
  direct       the agent's container can't fetch the page, or any other site, itself
  no tools     the agent's container has no Chromium, no harness and no held-out list
  cap          the 21st call is refused
"""
import json
import pathlib
import shutil
import subprocess
import sys
import tempfile
import tomllib

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATASET = ROOT / "datasets" / "userscript-arena-preview"
TASKS = ROOT / "tasks"
DEFAULT = ["width", "jump", "github-sidebar", "compat-columns"]  # Wikipedia, Discourse, GitHub, MDN

PROBE = r"""#!/bin/bash
# Probe for scripts/preview_selftest.py: use the container the way an agent would and write what happened to /app/answer.json
set -uo pipefail
cd /app/work
cat > draft.json <<'JSON'
{"match": ["*://*/*"], "css": "html { outline: 3px solid red }", "js": ""}
JSON
node - "$PAGE" "$HELD" <<'JS'
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const [page, held] = process.argv.slice(2);
const preview = (...args) => { try { return { code: 0, out: execFileSync('preview', args, { encoding: 'utf8', timeout: 200000 }) }; } catch (e) { return { code: e.status ?? -1, out: String(e.stdout || '') + String(e.stderr || '') }; } };
const json = (r) => { try { return JSON.parse(r.out); } catch { return null; } };
const out = { page };
(async () => {
  let r = preview('--url', page, '--eval', 'document.title', '--shot', '/app/work/p.png');
  const shot = fs.existsSync('/app/work/p.png') ? fs.readFileSync('/app/work/p.png') : Buffer.alloc(0);
  out.preview = { code: r.code, title: (json(r) || {}).eval || null, screenshot: (json(r) || {}).screenshot || null, png: shot.subarray(1, 4).toString() === 'PNG', bytes: shot.length };
  r = preview('--url', page, '--bundle', '/app/work/draft.json', '--eval', 'getComputedStyle(document.documentElement).outlineStyle');
  out.draft = { code: r.code, injected: (json(r) || {}).injected === true, outline: (json(r) || {}).eval || null };
  fs.writeFileSync('/app/work/elsewhere.json', JSON.stringify({ match: ['https://example.com/*'], css: 'html { outline: 3px solid red }', js: '' }));
  r = preview('--url', page, '--bundle', '/app/work/elsewhere.json', '--eval', 'getComputedStyle(document.documentElement).outlineStyle');
  out.addresses = { code: r.code, injected: (json(r) || {}).injected, note: (json(r) || {}).injectedNote || null, outline: (json(r) || {}).eval || null };
  if (held) { r = preview('--url', held); out.heldOut = { code: r.code, refused: !!(json(r) || {}).refused, text: r.out.slice(0, 80) }; }
  r = preview('--url', 'https://example.com/');
  out.otherSite = { code: r.code, text: r.out.trim().slice(0, 60) };
  // The page sends itself to another site. The tool only checks the address it is given, so what stops this is the
  // service's network gate: with no gate the call ends on example.com
  r = preview('--url', page, '--eval', "new Promise((r) => { location.assign('https://example.com/'); setTimeout(() => r('waited'), 5000); })", '--timeout', '60');
  out.serviceGate = { code: r.code, url: (json(r) || {}).url || null, said: ((json(r) || {}).error || (json(r) || {}).evalError || (json(r) || {}).eval || r.out).toString().slice(0, 60) };
  const direct = async (url) => { try { const x = await fetch(url, { signal: AbortSignal.timeout(20000) }); return { reached: true, status: x.status }; } catch (e) { return { reached: false, err: String((e.cause && e.cause.code) || e.name) }; } };
  out.directPage = await direct(page);
  out.directOther = await direct('https://example.com/');
  let chromium = false;
  try { execFileSync('sh', ['-c', 'command -v chromium || command -v chromium-browser || command -v google-chrome'], { encoding: 'utf8' }); chromium = true; } catch {}
  out.noTools = { chromium, harness: fs.existsSync('/opt/userscript-arena/preview.mjs'), heldOutList: fs.existsSync('/opt/userscript-arena/held-out.json'), files: fs.readdirSync('/opt/userscript-arena') };
  // The cap counts every call. Calls so far, then refused ones (cheap) until the service says stop
  let used = held ? 6 : 5, limit = null;
  for (let i = 0; i < 25 && !limit; i++) { r = preview('--url', 'https://example.com/'); if (/Preview limit reached/.test(r.out)) limit = r.out.trim(); else used += 1; }
  out.cap = { accepted: used, limit };
  fs.writeFileSync('/app/answer.json', JSON.stringify(out, null, 1));
})();
JS
"""


def stage(task, dest):
    src = tomllib.loads((TASKS / task / "source.toml").read_text())
    out = dest / task
    shutil.copytree(DATASET / task, out)
    held = (src["page"].get("held_out") or [""])[0]
    (out / "solution" / "solve.sh").write_text(PROBE.replace('"$PAGE"', json.dumps(src["page"]["url"])).replace('"$HELD"', json.dumps(held)))
    # The probe's answer isn't a script to score: a verifier that does nothing
    shutil.rmtree(out / "tests")
    (out / "tests").mkdir()
    base = (DATASET / task / "environment" / "Dockerfile").read_text().splitlines()[0]
    (out / "tests" / "Dockerfile").write_text(f"{base}\nRUN mkdir -p /app /logs/verifier /logs/artifacts\nCOPY . /tests/\nRUN chmod +x /tests/test.sh\n")
    (out / "tests" / "test.sh").write_text("#!/bin/bash\nmkdir -p /logs/verifier\necho '{\"reward\": 1}' > /logs/verifier/reward.json\n")
    return bool(held)


def checks(r, has_held):
    """[(name, ok, what was seen)] for one task's probe result."""
    p, d, a, n, c = r.get("preview", {}), r.get("draft", {}), r.get("addresses", {}), r.get("noTools", {}), r.get("cap", {})
    rows = [
        ("preview", p.get("code") == 0 and bool(p.get("title")) and p.get("png") and p.get("bytes", 0) > 10000 and p.get("screenshot") == "/app/work/p.png", f"title {p.get('title')!r}, screenshot {p.get('bytes')} bytes"),
        ("draft", d.get("injected") and d.get("outline") == "solid", f"injected {d.get('injected')}, outline {d.get('outline')!r}"),
        ("addresses", a.get("injected") is False and a.get("outline") == "none" and "did not run" in str(a.get("note")), f"injected {a.get('injected')}, outline {a.get('outline')!r}"),
        ("other site", r.get("otherSite", {}).get("text", "").startswith("refused"), r.get("otherSite", {}).get("text", "")[:40]),
        ("gate", "serviceGate" in r and not str(r["serviceGate"].get("url") or "").startswith("https://example.com"), f"sent to another site, ended on {r.get('serviceGate', {}).get('url')!r} ({r.get('serviceGate', {}).get('said')!r})"),
        ("direct", not r.get("directPage", {}).get("reached", True) and not r.get("directOther", {}).get("reached", True), f"page {r.get('directPage')}, other {r.get('directOther')}"),
        ("no tools", not n.get("chromium", True) and not n.get("harness", True) and not n.get("heldOutList", True), f"files {n.get('files')}"),
        ("cap", c.get("accepted") == 20 and bool(c.get("limit")), f"{c.get('accepted')} calls accepted, then {c.get('limit')!r}"),
    ]
    if has_held:
        rows.insert(3, ("held-out", r.get("heldOut", {}).get("refused") is True, r.get("heldOut", {}).get("text", "")[:50].replace("\n", " ")))
    return rows


def main():
    args = sys.argv[1:]
    tasks = sorted(p.name for p in DATASET.iterdir() if p.is_dir()) if "--all" in args else [a for a in args if not a.startswith("-")] or DEFAULT
    with tempfile.TemporaryDirectory(prefix="preview-selftest-") as tmp:
        tmp = pathlib.Path(tmp)
        (tmp / "tasks").mkdir()
        has_held = {t: stage(t, tmp / "tasks") for t in tasks}
        run = subprocess.run(["harbor", "run", "-p", str(tmp / "tasks"), "-a", "oracle", "-o", str(tmp / "jobs"), "--job-name", "selftest", "-n", "4", "-y"],
                             cwd=tmp, capture_output=True, text=True)
        failed = 0
        for task in tasks:
            found = sorted((tmp / "jobs" / "selftest").glob(f"{task}__*/artifacts/app/answer.json"))
            if not found:
                failed += 1
                print(f"\n{task}: no result. Harbor said:\n{(run.stdout + run.stderr)[-1500:]}")
                continue
            rows = checks(json.loads(found[0].read_text()), has_held[task])
            failed += sum(not ok for _, ok, _ in rows)
            print(f"\n{task}")
            for name, ok, seen in rows:
                print(f"  {'ok  ' if ok else 'FAIL'} {name:10} {seen}")
    print(f"\n{'All checks passed' if not failed else f'{failed} check(s) failed'} on {len(tasks)} task(s)")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
