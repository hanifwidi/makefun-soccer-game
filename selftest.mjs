// Sunset Strikers — repo self-test (Node 22, standard library only).
//
// Checks, in order:
//   1. main.ts runs twice into two directories and the outputs are byte-identical.
//   2. dossier.json exists and is within the 1.5 MiB cap.
//   3. Every screenshot is a PNG or JPEG, 1280x480 at most, and under 256 KiB.
//   4. The game self-test (?selftest=1) passes in headless Chrome.
//   5. No console errors on a plain load (title screen).
//
// Usage: node selftest.mjs
// It expects the game served on http://localhost:8123 (node serve.ts --port 8123).

import { spawn, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

const CHROME = '/home/hatch/.cache/puppeteer/chrome-headless-shell/linux-158.0.8127.88/chrome-headless-shell-linux64/chrome-headless-shell';
const ROOT = new URL('.', import.meta.url).pathname;
const PORT = 8123;
const BASE = `http://localhost:${PORT}`;

let failures = 0;
function check(name, ok, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures += 1;
}

function dirTree(dir, prefix = '') {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...dirTree(join(dir, entry.name), rel));
    else out.push({ rel, bytes: readFileSync(join(dir, entry.name)) });
  }
  return out;
}

// 1 + 2. Deterministic build.
for (const d of ['/tmp/selftest-out1', '/tmp/selftest-out2']) {
  rmSync(d, { recursive: true, force: true });
  mkdirSync(d, { recursive: true });
}
for (const d of ['/tmp/selftest-out1', '/tmp/selftest-out2']) {
  execFileSync('node', ['main.ts'], { cwd: ROOT, env: { ...process.env, MAKEFUN_OUTPUT_DIR: d }, stdio: 'pipe' });
}
const a = dirTree('/tmp/selftest-out1');
const b = dirTree('/tmp/selftest-out2');
const same = a.length === b.length && a.every((f, i) => f.rel === b[i].rel && f.bytes.equals(b[i].bytes));
check('main.ts deterministic (two runs byte-identical)', same, `${a.length} files`);
const dossier = statSync('/tmp/selftest-out1/dossier.json');
check('dossier.json within 1.5 MiB', dossier.size <= 1572864, `${dossier.size} bytes`);

// 3. Screenshot gates.
const shotsDir = join(ROOT, 'screenshots');
const shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
check('3 or 4 screenshots', shots.length >= 3 && shots.length <= 4, shots.join(', '));
function jpegSize(buf) {
  // Walk JPEG markers to the SOF0/SOF2 frame header for width/height.
  let i = 2;
  while (i < buf.length - 9) {
    if (buf[i] !== 0xff) { i += 1; continue; }
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  return null;
}
function pngSize(buf) {
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}
for (const name of shots) {
  const path = join(shotsDir, name);
  const buf = readFileSync(path);
  const size = statSync(path).size;
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8;
  const isPng = buf[0] === 0x89 && buf[1] === 0x50;
  const dims = isJpeg ? jpegSize(buf) : isPng ? pngSize(buf) : null;
  const ok = (isJpeg || isPng) && size <= 262144 && dims && Math.max(dims.w, dims.h) <= 1280 && Math.min(dims.w, dims.h) >= 480;
  check(`screenshot ${name}`, !!ok, `${dims ? `${dims.w}x${dims.h}` : 'unreadable'}, ${size} bytes`);
}

// 4 + 5. Headless Chrome: self-test page and a plain load with no console errors.
const chrome = spawn(CHROME, ['--headless', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=9341', '--window-size=1280,480', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function wsUrl() {
  for (let i = 0; i < 50; i += 1) {
    try {
      const d = await (await fetch(`http://127.0.0.1:9341/json/version`)).json();
      return d.webSocketDebuggerUrl;
    } catch { await sleep(200); }
  }
  throw new Error('chrome did not start');
}
const ws = new WebSocket(await wsUrl());
let id = 0;
const pending = new Map();
const errors = [];
ws.onmessage = (msg) => {
  const d = JSON.parse(msg.data);
  if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
  else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails?.exception?.description || 'exception');
};
await new Promise((r) => { ws.onopen = r; });
function send(m, p) { return new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method: m, params: p || {} })); }); }
const { result: { targetId } } = await send('Target.createTarget', { url: 'about:blank' });
const { result: { sessionId } } = await send('Target.attachToTarget', { targetId, flatten: true });
function ss(m, p) { return new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ sessionId, id: i, method: m, params: p || {} })); }); }
await ss('Runtime.enable');
await ss('Page.enable');
await ss('Page.navigate', { url: `${BASE}/?selftest=1` });
await sleep(4000);
const title = await ss('Runtime.evaluate', { expression: 'document.title', returnByValue: true });
const selftest = title.result?.result?.value || '';
check('headless self-test (?selftest=1)', selftest.startsWith('SELFTEST PASS'), selftest.slice(0, 160));
await ss('Page.navigate', { url: `${BASE}/` });
await sleep(2000);
const plainTitle = await ss('Runtime.evaluate', { expression: 'document.title', returnByValue: true });
check('plain load shows the title screen', (plainTitle.result?.result?.value || '').includes('Sunset Strikers'));
check('no console exceptions on either load', errors.length === 0, errors.slice(0, 2).join(' | '));
chrome.kill();

console.log(failures === 0 ? '\nSELFTEST: ALL PASS' : `\nSELFTEST: ${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
