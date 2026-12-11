"""ARCHIVED Dec 10, 2026: the site now reads Harbor jobs (scripts/build_site_data.py). This built the explorer data for the
147 pre-Harbor runs (Dec 7 to 9) into experiments/explorer-data/site-data/.

Build the run explorer's dataset from scored results and run transcripts.

Output, for the public site in site/ (all public, so everything is sanitized):
  site/src/_data/runs.json             one row per run: event results, usage, flags
  site/src/_data/meta.json             models, tasks, failure modes, log and per-run notes (site/explorer/meta.src.js, evaluated with node)
  site/src/assets/runs/<group>.json    per run: the submitted script, the steps it took, its own report

Run: python3 -I scripts/build_explorer_data.py
"""
import getpass, glob, json, os, re, subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
# Claude Code's transcripts for this project: CLAUDE_CONFIG_DIR (or ~/.claude), projects/, then the project path with / and . as -
PROJ = os.path.join(os.path.expanduser(os.environ.get('CLAUDE_CONFIG_DIR') or '~/.claude'), 'projects', re.sub(r'[/.]', '-', ROOT))
SESSION = '7e851037-2503-4c0c-a5e2-5e4a9b105e65'
# Archived (Dec 10): writes the old explorer data here, not into the site
DOCS = os.path.join(ROOT, 'experiments', 'explorer-data', 'site-data')
EXP = os.path.join(ROOT, 'experiments')  # the archived runs: v0, pilot2, pilot3, pilot4
MODELS = ['opus', 'fable', 'haiku', 'sonnet']


def sanitize(s):
    s = s.replace(ROOT + '/', '').replace(ROOT, '.')
    s = re.sub(r'/(private/)?tmp/claude-\d+/[^\s"\']*', '<tmp>', s)
    s = re.sub(r'/var/folders/[^\s"\']*', '<tmp>', s)
    s = re.sub(r'/Users/[^/\s"\']+/', '~/', s)
    s = re.sub(r'~/\.claude[\w-]*/[^\s"\']*', '<saved tool output>', s)
    s = re.sub(r'-Users-[^-/\s]+-', '-Users-user-', s)
    s = re.sub(r'\b' + re.escape(getpass.getuser()) + r'\b', 'user', s)  # file owner in ls output
    return s


def jl(path):
    out = []
    for line in open(os.path.join(EXP, path)):
        try:
            out.append(json.loads(line))
        except Exception:
            pass
    return out


# ---------- event results ----------
def pl(n, w):
    return f"{n} {w}{'' if n == 1 else 's'}"


def describe(v):
    """One readable line about what the check saw."""
    if v.get('invalid') or v.get('note'):
        return str(v.get('invalid') or v.get('note'))
    if isinstance(v.get('steps'), list):  # jump: one entry per key press
        return ' · '.join(f"post {s.get('from')} → expected {s.get('expected')}, landed {s.get('landedTop')} {'✔' if s.get('pass') else '✘'}" for s in v['steps'][:4])
    if isinstance(v.get('failing'), list):  # sticky: per-table results
        if not v['failing']:
            return f"{pl(v.get('tables'), 'long table')}, all fine"
        f = v['failing'][0]
        why = [w for w, bad in (('headings not visible mid-table', f.get('midVisible') is False), ('columns out of order', f.get('order') is False),
                                ('headings linger after the table', f.get('goneAfter') is False), ('headings moved before scrolling', f.get('inPlaceBefore') is False)) if bad]
        return f"{len(v['failing'])} of {v.get('tables')} long tables fail: " + (', '.join(why) or 'see checker') + f" ({f.get('rows')} rows, {f.get('headRows')} heading rows)"
    if 'failedSteps' in v:  # dates, checked at every scroll step
        s = v.get('sample') or []
        s = s[0] if s and isinstance(s[0], dict) else (s[0][0] if s and isinstance(s[0], list) and s[0] else None)
        return f"{v.get('steps')} scroll steps, {v.get('failedSteps')} with a wrong date" + (f", e.g. {s.get('post')} shows “{s.get('got')}”, want “{s.get('want')}”" if s else '')
    if isinstance(v.get('sample'), list) and v['sample']:  # dates
        s = v['sample'][0]
        s = s if isinstance(s, dict) else (s[0] if s else {})
        return f"{v.get('wrong')} of {v.get('rendered')} posts wrong, e.g. {s.get('post')} shows “{s.get('got')}”, want “{s.get('want')}”"
    if 'missed' in v:  # author highlight
        return f"thread {v.get('topic')}, {pl(v.get('opPosts'), 'author post')} on screen" + (f", missed {', '.join(v['missed'][:4])}" if v['missed'] else ', all highlighted') + (f", wrongly highlighted {', '.join(v['wrong'][:3])}" if v.get('wrong') else '')
    if 'withOne' in v:  # copy link
        return f"{v.get('withOne')} of {v.get('headings')} headings with exactly one button" + (f", {v.get('dupes')} with more" if v.get('dupes') else '') + (f", copied {v.get('copied')}" if v.get('copied') else '')
    if 'textWidth' in v:  # width
        return f"text {v.get('textWidth')} px wide, sidebar {'visible' if v.get('sidebarVisible') else 'hidden'}" + (', sideways scroll' if v.get('hscroll') else '')
    if 'rendered' in v and 'wrong' in v:
        return f"{pl(v.get('rendered'), 'post')} checked, {v.get('wrong')} wrong"
    if isinstance(v.get('failures'), list):
        return ('missed ' + ', '.join(map(str, v['failures'][:5]))) if v['failures'] else 'every step correct'
    d = {kk: vv for kk, vv in v.items() if kk != 'pass' and not isinstance(vv, (dict, list))}
    return ', '.join(f'{kk}: {json.dumps(vv)[:60]}' for kk, vv in list(d.items())[:4])


def events_of(rec):
    res = rec.get('res', {})
    ev = {}
    for k, v in res.items():
        if isinstance(v, dict) and 'pass' in v:
            ev[k] = [v['pass'], sanitize(describe(v))[:220]]
    return ev


RESULTS = {}  # key (task, cond, model, r) -> events


def put(task, cond, recs, only=None):
    for rec in recs:
        f = rec.get('file') or ''
        m = re.match(r'(?:copylink2|copylink|width|jump|sticky|dates)-(\w+)-r(\d)\.json', f)
        if not m or m.group(1) not in MODELS:
            continue
        if only and m.group(1) not in only:
            continue
        RESULTS[(task, cond, m.group(1), int(m.group(2)))] = events_of(rec)


put('width', 'snap', jl('pilot3/results/width.jsonl') + jl('pilot3/results/width-hf.jsonl'))
put('width', 'prev', jl('pilot4/results/width.jsonl') + jl('pilot4/results/width-sonnet.jsonl') + jl('pilot4/results/width-hf.jsonl'))
s1, s2, s3 = (jl(f'pilot4/results/v2/stream{i}.jsonl') for i in (1, 2, 3))
put('jump', 'snap', s1 + s2[:6]); put('jump', 'prev', s2[6:] + s3)
put('sticky', 'snap', jl('pilot4/results/sticky/v4/snap.jsonl'))
put('sticky', 'prev', jl('pilot4/results/sticky/v4/prev-os.jsonl') + jl('pilot4/results/sticky/v4/prev-hf.jsonl'))
put('dates', 'snap', jl('pilot4/results/dates/stream-a.jsonl') + jl('pilot4/results/dates/stream-b.jsonl'))
put('dates', 'prev', jl('pilot4/results/dates/prev-os.jsonl') + jl('pilot4/results/dates/prev-hf.jsonl'))
for m in MODELS:
    put('copylink', 'snap', jl(f'pilot4/results/copylink/snap-{m}.jsonl'))
    put('copylink', 'prev', jl(f'pilot4/results/copylink/prev-{m}.jsonl'))
    put('copylink', 'prev2', jl(f'pilot4/results/copylink/v2/prev2-{m}.jsonl'))

# Documented corrections (see the spec): checker fix, harness N/A, scorer flake, no submission.
for ev in RESULTS[('dates', 'prev', 'fable', 2)].values():
    ev[0] = True; ev[1] = 'passes once the checker ignores text drawn at zero size'
for r in (2, 3):
    RESULTS[('dates', 'snap', 'fable', r)]['back'] = [None, 'not applicable: browser history skipped the in-app step, so back went to the blank start page']
RESULTS[('width', 'prev', 'haiku', 3)]['back'] = [True, 'failed once, then passed twice on rerun (scorer flake)']
draft = RESULTS.get(('copylink', 'prev2', 'sonnet', 3))
# Sonnet 5.5 r3 of the rerun never wrote its answer file, so it was scored as no submission.
RESULTS[('copylink', 'prev2', 'sonnet', 3)] = {k: [False, 'no answer submitted'] for k in ('after', 'reload', 'scroll', 'otherPage', 'back')}
for rec in jl('pilot4/results/copylink/v2/prev2-sonnet.jsonl'):
    if rec.get('file') == 'd.json':
        draft = events_of(rec)

# V0 model comparison: t1..t5, one run each, plus the entry event for t3..t5.
V0 = {}
for t in range(1, 6):
    for rec in jl(f'v0/compare/results/t{t}.jsonl'):
        m = re.match(r't\d-(haiku|sonnet|opus)\.json', rec.get('file', ''))
        if m:
            V0[(f't{t}', m.group(1))] = events_of(rec)
    if t >= 3:
        for rec in jl(f'v0/compare/results/entry-t{t}.jsonl'):
            m = re.match(r't\d-(haiku|sonnet|opus)\.json', rec.get('file', ''))
            if m:
                c = rec.get('check') or {}
                V0[(f't{t}', m.group(1))]['entry'] = [bool(rec.get('pass')), sanitize(f"script {'loaded' if rec.get('injectedOnLanding') else 'did not load'} on the landing page")]


# ---------- transcripts ----------
def main_lines():
    for line in open(os.path.join(PROJ, SESSION + '.jsonl')):
        try:
            yield json.loads(line)
        except Exception:
            pass


agent_calls = {}   # tool_use_id -> (description, model, prompt)
agent_ids = {}     # tool_use_id -> agentId
usage = {}         # agentId -> (tools, ms)
for o in main_lines():
    msg = o.get('message', {})
    content = msg.get('content')
    if isinstance(content, str):
        content = [{'type': 'text', 'text': content}]
    if not isinstance(content, list):
        continue
    for b in content:
        if b.get('type') == 'tool_use' and b.get('name') == 'Agent':
            i = b['input']; agent_calls[b['id']] = (i.get('description', ''), i.get('model', ''), i.get('prompt', ''))
        elif b.get('type') == 'tool_result':
            txt = b.get('content'); txt = txt if isinstance(txt, str) else json.dumps(txt)
            m = re.search(r'agentId: (\w+)', txt)
            if m and b.get('tool_use_id') in agent_calls:
                agent_ids[b['tool_use_id']] = m.group(1)
        if b.get('type') == 'text':
            for m in re.finditer(r'<task-id>(\w+)</task-id>.*?<tool_uses>(\d+)</tool_uses><duration_ms>(\d+)</duration_ms>', b['text'], re.S):
                usage[m.group(1)] = (int(m.group(2)), int(m.group(3)))

RUNS = {}  # key -> agentId
for tuid, (desc, model, prompt) in agent_calls.items():
    if tuid not in agent_ids:
        continue
    m = re.search(r'write a JSON object to (\S+?\.json)', prompt)
    if not m:
        continue
    p = m.group(1).replace(ROOT + '/', '')
    k = None
    if (mm := re.match(r'v0/compare/subs/(t\d)-(\w+)\.json', p)):
        k = ('v0', mm.group(1), 'snap', mm.group(2), 1)
    elif (mm := re.match(r'pilot[23]/subs/(dates|sticky|width|jump)-(\w+)-r(\d)\.json', p)):
        k = ('abl', mm.group(1), 'snap', mm.group(2), int(mm.group(3)))
    elif (mm := re.match(r'pilot4/subs-snapshot/copylink-(\w+)-r(\d)\.json', p)):
        k = ('abl', 'copylink', 'snap', mm.group(1), int(mm.group(2)))
    elif (mm := re.match(r'pilot4/subs/copylink2-(\w+)-r(\d)\.json', p)):
        k = ('abl', 'copylink', 'prev2', mm.group(1), int(mm.group(2)))
    elif (mm := re.match(r'pilot4/subs/(width|jump|sticky|dates|copylink)-(\w+)-r(\d)\.json', p)):
        k = ('abl', mm.group(1), 'prev', mm.group(2), int(mm.group(3)))
    if k:
        RUNS[k] = (agent_ids[tuid], p, prompt)


def steps_of(agent):
    path = os.path.join(PROJ, SESSION, 'subagents', f'agent-{agent}.jsonl')
    if not os.path.exists(path):
        return [], None
    uses, results, order, report = {}, {}, [], None
    for line in open(path):
        try:
            o = json.loads(line)
        except Exception:
            continue
        if o.get('type') not in ('assistant', 'user'):
            continue
        c = o.get('message', {}).get('content')
        if not isinstance(c, list):
            continue
        for b in c:
            t = b.get('type')
            if o['type'] == 'assistant' and t == 'text' and b['text'].strip():
                order.append(('text', b['text']))
            elif o['type'] == 'assistant' and t == 'tool_use':
                if b['id'] in uses:
                    continue
                uses[b['id']] = b; order.append(('use', b['id']))
            elif t == 'tool_result':
                results[b.get('tool_use_id')] = b
    steps = []
    for kind, v in order:
        if kind == 'text':
            steps.append({'k': 'say', 't': sanitize(v.strip())[:600]})
            continue
        b = uses[v]; name = b['name']; inp = b['input']; res = results.get(v, {})
        rc = res.get('content'); img = isinstance(rc, list) and any(x.get('type') == 'image' for x in rc)
        rtxt = rc if isinstance(rc, str) else ' '.join(x.get('text', '') for x in (rc or []) if isinstance(x, dict))
        rtxt = sanitize(rtxt or '').strip()
        if name == 'SubagentHandback':
            report = sanitize(inp.get('message', '')); continue
        if name == 'Bash':
            cmd = sanitize(inp.get('command', ''))
            st = {'k': 'preview' if 'preview.mjs' in cmd else 'bash', 'c': cmd[:900], 'r': rtxt[:500]}
            if st['k'] == 'preview':
                for a in ('url', 'actions', 'eval', 'shot', 'bundle'):
                    mm = re.search(r'--' + a + r"\s+(\"(?:[^\"\\]|\\.)*\"|'[^']*'|\S+)", cmd)
                    if mm:
                        st[a] = mm.group(1).strip('\'"')[:300]
            if inp.get('dangerouslyDisableSandbox'):
                st['nosandbox'] = True
            steps.append(st)
        elif name == 'Read':
            fp = sanitize(inp.get('file_path', ''))
            steps.append({'k': 'look' if img else 'read', 'p': fp, 'r': '' if img or 'snapshots/' in fp else rtxt[:200],
                          'span': f"lines {inp.get('offset', 1)}+" if inp.get('offset') else ''})
        elif name in ('Write', 'Edit'):
            steps.append({'k': name.lower(), 'p': sanitize(inp.get('file_path', '')), 'n': len(inp.get('content', '') or inp.get('new_string', ''))})
        else:
            steps.append({'k': 'tool', 'n': name, 'r': rtxt[:200]})
    return steps, report


# ---------- assemble ----------
import shutil
shutil.rmtree(os.path.join(DOCS, 'runs'), ignore_errors=True)
rows = []


def add(exp, task, cond, model, r, events):
    rid = f'{exp}-{task}-{cond}-{model}-r{r}'
    agent, subpath, prompt = RUNS.get((exp, task, cond, model, r), (None, None, ''))
    steps, report = steps_of(agent) if agent else ([], None)
    tools, ms = usage.get(agent, (None, None))
    script = None
    if subpath and os.path.exists(os.path.join(EXP, subpath)):
        try:
            script = json.load(open(os.path.join(EXP, subpath)))
        except Exception:
            script = None
    vals = [v[0] for v in events.values()]
    scored = [v for v in vals if v is not None]
    row = {'id': rid, 'exp': exp, 'task': task, 'cond': cond, 'model': model, 'r': r,
           'ev': events, 'pass': sum(1 for v in scored if v), 'of': len(scored), 'perfect': bool(scored) and all(scored),
           'tools': tools, 'secs': round(ms / 1000) if ms else None,
           'previews': sum(1 for s in steps if s['k'] == 'preview'), 'looks': sum(1 for s in steps if s['k'] == 'look'),
           'nosandbox': any(s.get('nosandbox') for s in steps), 'submitted': script is not None,
           'match': (script or {}).get('match'), 'steps': len(steps)}
    rows.append(row)
    body = {'script': script, 'steps': steps, 'report': report, 'prompt': sanitize(prompt)}
    if rid == 'abl-copylink-prev2-sonnet-r3':
        body['draftEvents'] = draft
    DOC_GROUPS.setdefault(f'{exp}-{task}-{cond}', {})[rid] = body


DOC_GROUPS = {}  # one file per experiment, task and condition
for t in ('t1', 't2', 't3', 't4', 't5'):
    for m in ('haiku', 'sonnet', 'opus'):
        add('v0', t, 'snap', m, 1, V0[(t, m)])
for (task, cond, m, r), ev in sorted(RESULTS.items()):
    add('abl', task, cond, m, r, ev)

os.makedirs(os.path.join(DOCS, 'runs'), exist_ok=True)
for g, bodies in DOC_GROUPS.items():
    with open(os.path.join(DOCS, 'assets', 'runs', g + '.json'), 'w') as f:
        json.dump(bodies, f, ensure_ascii=False)
with open(os.path.join(DOCS, 'runs.json'), 'w') as f:
    json.dump(rows, f, ensure_ascii=False)

missing = [r['id'] for r in rows if r['tools'] is None]
print(len(rows), 'runs;', sum(r['steps'] > 0 for r in rows), 'with steps;', 'no usage:', missing)
print('sandbox off:', [r['id'] for r in rows if r['nosandbox']])

# ---------- metadata: hand-written notes and tags, checked against the runs ----------
notes = json.load(open(os.path.join(ROOT, 'experiments', 'explorer-data', 'notes.json')))
src = open(os.path.join(ROOT, 'experiments', 'explorer-data', 'meta.src.js')).read()
ids = {r['id'] for r in rows}
missing_notes = sorted(ids - set(notes))
unknown = sorted(set(notes) - ids)
tag_ids = set(re.findall(r"'((?:abl|v0)-[\w-]+-r\d)'", src))
bad_tags = sorted(tag_ids - ids)
print('notes missing:', missing_notes, 'unknown notes:', unknown, 'bad tag ids:', bad_tags)

# the site reads plain JSON: merge the notes into the hand-written metadata, evaluate it in node, write JSON
meta = subprocess.run(['node', '-e', 'const vm=require("vm"),fs=require("fs");const c={window:{}};vm.runInNewContext(fs.readFileSync(0,"utf8"),c);process.stdout.write(JSON.stringify(c.window.UA_META))'],
                      input=src.replace('/*NOTES*/', json.dumps(notes, ensure_ascii=False)), capture_output=True, text=True, check=True).stdout
with open(os.path.join(DOCS, 'meta.json'), 'w') as f:
    json.dump(json.loads(meta), f, ensure_ascii=False, indent=1)
