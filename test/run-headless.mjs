// Run test/index.html in headless Chrome and exit 0 only if every test passed.
// Needs Node 22+ (built-in WebSocket) and Chrome. No packages to install.
// Usage: serve the repo on 127.0.0.1:8765, then: node test/run-headless.mjs [path-to-chrome]
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const chrome = process.argv[2] || process.env.CHROME || 'google-chrome';
const url = 'http://127.0.0.1:8765/test/';
const port = 9333;
const proc = spawn(chrome, ['--headless=new', '--no-sandbox', '--disable-gpu', `--remote-debugging-port=${port}`,
  `--user-data-dir=${mkdtempSync(join(tmpdir(), 'esc-test-'))}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
let chromeErr = ''; proc.stderr.on('data', (d) => { chromeErr = (chromeErr + d).slice(-2000); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const finish = (code, msg) => { console.log(msg); proc.kill(); process.exit(code); };

let target;
for (let i = 0; i < 150 && !target; i++) { // up to 30 s: Chrome can start slowly on CI
  try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page'); } catch { await sleep(200); }
}
if (!target) finish(2, 'Could not start Chrome within 30 s. Chrome said:\n' + chromeErr);

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let id = 0; const pending = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true })).result.value;

await send('Page.navigate', { url });
for (let i = 0; i < 120; i++) {
  await sleep(500);
  const state = await evaluate("document.getElementById('summary') && document.getElementById('summary').dataset.result");
  if (state === 'pass' || state === 'fail') {
    const lines = await evaluate("[document.getElementById('summary').textContent].concat([...document.querySelectorAll('#results li')].map((l) => l.textContent)).join('\\n')");
    finish(state === 'pass' ? 0 : 1, lines);
  }
}
finish(1, 'Timed out: ' + await evaluate("document.getElementById('summary').textContent"));
