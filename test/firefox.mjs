// Installs the Firefox build in a real Firefox and asks a page what it hears.
// Usage: node test/firefox.mjs <path to firefox>
import http from 'node:http';
import { spawn } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cleanMix } from '../src/core/mix.js';

const firefox = process.argv[2] ?? process.env.FIREFOX;
const sr = 24000, n = sr * 20, wav = Buffer.alloc(44 + n * 2);
wav.write('RIFF', 0); wav.writeUInt32LE(36 + n * 2, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(sr, 24); wav.writeUInt32LE(sr * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(n * 2, 40);
for (let i = 0; i < n; i++) wav.writeInt16LE(Math.round(6000 * Math.sin((2 * Math.PI * 300 * i) / sr) + 3000 * Math.sin((2 * Math.PI * 5000 * i) / sr)), 44 + i * 2);

const page = `<!doctype html><title>t</title><script>
const connect = AudioNode.prototype.connect; const ears = [];
AudioNode.prototype.connect = function (to, ...r) { if (to instanceof AudioDestinationNode) { const a = this.context.createAnalyser(); a.fftSize = 4096; connect.call(this, a); ears.push(a); } return connect.call(this, to, ...r); };
const a = new Audio('/song.wav'); a.loop = true; a.play().catch((e) => fetch('/told?' + encodeURIComponent(e.message)));
const at = (hz) => Math.max(-200, ...ears.map((e) => { const d = new Float32Array(e.frequencyBinCount); e.getFloatFrequencyData(d); const i = Math.round(hz / e.context.sampleRate * e.fftSize); return Math.max(...d.subarray(i - 3, i + 4)); }));
setInterval(() => fetch('/told?' + encodeURIComponent(JSON.stringify({ rate: Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'playbackRate').get.call(a), tape: !a.preservesPitch, graphs: ears.length, low: Math.round(at(240)), high: Math.round(at(4000)), t: a.currentTime }))), 700);
</script>`;

const dir = mkdtempSync(join(tmpdir(), 'slowburn-ff-'));
cpSync('dist/firefox', dir, { recursive: true });
const m = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
for (const c of m.content_scripts) c.matches.push('http://localhost/*');
writeFileSync(join(dir, 'manifest.json'), JSON.stringify(m));
writeFileSync(join(dir, 'background.js'), `browser.storage.local.set(${JSON.stringify({ on: true, mix: cleanMix({ speed: 0.8, muffle: 80 }) })});\n${readFileSync(join(dir, 'background.js'), 'utf8')}`);

let child;
const finish = (ok, note) => {
  console.log(ok ? 'ok' : 'not ok', note);
  child?.kill();
  if (process.platform === 'win32' && child) spawn(`${process.env.SystemRoot ?? 'C:/Windows'}/System32/taskkill.exe`, ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' });
  setTimeout(() => { rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); process.exit(ok ? 0 : 1); }, 800);
};
let last = 'the page never reported';
const server = http.createServer((q, r) => {
  if (q.url.startsWith('/told')) {
    last = decodeURIComponent(q.url.slice(6));
    r.end();
    try { const s = JSON.parse(last); if (Math.abs(s.rate - 0.8) < 1e-6 && s.tape && s.graphs && s.low > -60 && s.high < s.low - 40) finish(true, last); } catch {}
  } else if (q.url === '/song.wav') r.writeHead(200, { 'content-type': 'audio/wav', 'content-length': wav.length }).end(wav);
  else r.writeHead(200, { 'content-type': 'text/html' }).end(page);
}).listen(0, () => {
  child = spawn(process.execPath, ['node_modules/web-ext/bin/web-ext.js', 'run', '--source-dir', dir, '--firefox', firefox, '--no-reload', '--no-input', '--arg=-headless', '--pref=media.autoplay.default=0', '--pref=media.volume_scale=0.01', '--start-url', `http://localhost:${server.address().port}/`], { stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  for (const s of [child.stdout, child.stderr]) s.on('data', (d) => (log += d));
  child.on('exit', (c) => c && finish(false, log.slice(-900)));
});
setTimeout(() => finish(false, last), 40000);
