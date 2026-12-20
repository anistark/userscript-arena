// The preview tool as a service (#5, #6). In a Harbor task it runs in its own container beside the agent's. That container
// reaches the task's site and nothing else; the agent's container reaches this service and nothing else. So Chrome, the
// 20-call cap and the held-out list are out of the agent's reach, and the agent has no other way to the site.
//
// POST /preview  {args: {url, actions, eval, width, height, timeout}, bundle: "<draft json text>" | null, shot: true | false}
//   -> {stdout, stderr, code, shot: "<base64 png>" | null, shotPath}
// GET /health    -> {ok: true}
//
// Each call runs preview.mjs exactly as the command line would, with its draft and screenshot in a scratch folder here.
// The client (preview-client.mjs) prints stdout, saves the screenshot where the agent asked, and exits with code.
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PREVIEW = join(dirname(fileURLToPath(import.meta.url)), 'preview.mjs');
const PORT = +(process.env.PREVIEW_PORT || 8080);
const MAX_CALLS = +(process.env.PREVIEW_MAX_CALLS || 20);
const MAX_BODY = 8 * 1024 * 1024;
// Only these reach preview.mjs, each as one argv entry: nothing the agent sends is run by a shell or names a file here
const FLAGS = ['url', 'actions', 'eval', 'width', 'height', 'timeout'];
let calls = 0;

const send = (res, status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };

function run(body) {
  return new Promise((resolve) => {
    const dir = mkdtempSync(join(tmpdir(), 'preview-'));
    const shotPath = join(dir, 'shot.png');
    const argv = [];
    for (const k of FLAGS) if (body.args && body.args[k] != null) argv.push(`--${k}`, String(body.args[k]));
    if (typeof body.bundle === 'string') { writeFileSync(join(dir, 'bundle.json'), body.bundle); argv.push('--bundle', join(dir, 'bundle.json')); }
    if (body.shot) argv.push('--shot', shotPath);
    const child = spawn(process.execPath, [PREVIEW, ...argv], { cwd: dir, env: process.env });
    let stdout = '', stderr = '';
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    // preview.mjs stops itself after its --timeout (at most 300 s): this only catches one that can't
    const guard = setTimeout(() => child.kill('SIGKILL'), 330_000);
    child.on('close', (code) => {
      clearTimeout(guard);
      const shot = existsSync(shotPath) ? readFileSync(shotPath).toString('base64') : null;
      rmSync(dir, { recursive: true, force: true });
      resolve({ stdout, stderr: stderr.slice(0, 4000), code: code ?? 2, shot, shotPath });
    });
  });
}

createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/health') return send(res, 200, { ok: true });
  if (req.method !== 'POST' || req.url !== '/preview') return send(res, 404, { error: 'not found' });
  let raw = '', tooBig = false;
  req.on('data', (d) => { raw += d; if (raw.length > MAX_BODY) { tooBig = true; req.destroy(); } });
  req.on('end', async () => {
    if (tooBig) return;
    let body;
    try { body = JSON.parse(raw); } catch { return send(res, 400, { error: 'bad request' }); }
    // The cap counts every call, as the command-line wrapper did, whatever the call asks for
    if (calls >= MAX_CALLS) return send(res, 200, { stdout: `${JSON.stringify({ error: `Preview limit reached: ${MAX_CALLS} calls per task.` })}\n`, stderr: '', code: 1, shot: null, shotPath: '' });
    calls += 1;
    send(res, 200, await run(body));
  });
}).listen(PORT, '0.0.0.0', () => console.log(`preview service on :${PORT}, ${MAX_CALLS} calls at most`));
