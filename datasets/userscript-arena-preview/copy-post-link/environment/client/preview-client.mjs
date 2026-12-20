// The agent's `preview` command in a Harbor task, where the preview tool runs as a service in its own container
// (preview-server.mjs). Same flags and same output as preview.mjs: it sends the call and the draft to the service,
// prints what comes back, and saves the screenshot where --shot says.
// PREVIEW_SERVICE names the service (the task's image sets it).
import { readFileSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';

const args = {}; const av = process.argv.slice(2);
for (let i = 0; i < av.length; i += 2) args[av[i].replace(/^--/, '')] = av[i + 1];
if (!args.url) { console.log('usage: preview --url URL [--bundle f.json] [--actions "..."] [--eval "expr"] [--shot out.png] [--width 1400] [--height 900] [--timeout 120]'); process.exit(1); }
const fail = (error) => { console.log(JSON.stringify({ error }, null, 1)); process.exit(1); };

let bundle = null;
if (args.bundle) { try { bundle = readFileSync(args.bundle, 'utf8'); } catch (e) { fail(`can't read the draft bundle ${args.bundle}: ${e.code || e.message}`); } }
const body = JSON.stringify({ args: { url: args.url, actions: args.actions, eval: args.eval, width: args.width, height: args.height, timeout: args.timeout }, bundle, shot: !!args.shot });
const service = new URL('/preview', process.env.PREVIEW_SERVICE || 'http://preview-net:8080');

// node:http, not fetch: a preview may take up to 300 s, past fetch's own header timeout
const req = request(service, { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) } }, (res) => {
  let raw = '';
  res.on('data', (d) => { raw += d; });
  res.on('end', () => {
    let r;
    try { r = JSON.parse(raw); } catch { fail('the preview service sent a reply that could not be read'); }
    if (typeof r.stdout !== 'string') fail(r.error || 'the preview service refused the call');
    let out = r.stdout;
    if (r.shot && args.shot) {
      try { writeFileSync(args.shot, Buffer.from(r.shot, 'base64')); } catch (e) { fail(`can't write the screenshot to ${args.shot}: ${e.code || e.message}`); }
    }
    // The service saved the screenshot in its own scratch folder: name the agent's file instead
    if (r.shotPath && args.shot) out = out.split(r.shotPath).join(args.shot);
    process.stdout.write(out);
    if (r.stderr) process.stderr.write(r.stderr);
    process.exitCode = r.code ?? 1;
  });
});
req.on('error', (e) => fail(`the preview service could not be reached: ${e.code || e.message}`));
req.end(body);
