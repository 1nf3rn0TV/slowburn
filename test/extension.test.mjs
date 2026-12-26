// The built extension, installed in a real browser, against pages that behave
// like the players it has to live with.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch } from '../scripts/browser.mjs';

const sr = 24000;
const wav = (() => {
  const n = sr * 20;
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(6000 * Math.sin((2 * Math.PI * 300 * i) / sr) + 3000 * Math.sin((2 * Math.PI * 5000 * i) / sr)), 44 + i * 2);
  return b;
})();

// Listens to whatever reaches the speakers, whoever sends it there.
const EAR = `<title>Test song</title><script>
  const connect = AudioNode.prototype.connect; const ears = [];
  AudioNode.prototype.connect = function (to, ...r) { if (to instanceof AudioDestinationNode) { const a = this.context.createAnalyser(); a.fftSize = 4096; a.smoothingTimeConstant = 0; connect.call(this, a); ears.push(a); } return connect.call(this, to, ...r); };
  window.hear = () => { const f = (hz) => Math.max(...ears.map((a) => { const d = new Float32Array(a.frequencyBinCount); a.getFloatFrequencyData(d); const i = Math.round(hz / a.context.sampleRate * a.fftSize); return Math.max(...d.subarray(i - 3, i + 4)); }), -200); return { low: f(300), high: f(5000), n: ears.length }; };
  window.realRate = (el) => Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'playbackRate').get.call(el);
</script>`;
const PAGES = {
  '/hidden': `${EAR}<script>const a = window.a = new Audio('/song.wav'); a.loop = true; navigator.mediaSession.metadata = new MediaMetadata({ title: 'Hidden song', artist: 'Nobody' }); navigator.mediaSession.setActionHandler('nexttrack', () => { window.nexted = true; }); a.play();</script>`,
  '/video': `${EAR}<video id="v" src="/song.wav" loop autoplay></video><script>const a = window.a = v;</script>`,
  '/visualiser': `${EAR}<script>const a = window.a = new Audio('/song.wav'); a.loop = true; const c = new AudioContext(); const s = c.createMediaElementSource(a); const an = window.an = c.createAnalyser(); s.connect(an); an.connect(c.destination); a.play();</script>`,
};

let server, port, browser, worker, id, copy;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 5000) {
  const end = Date.now() + ms;
  let v;
  do {
    v = await fn();
    if (v) return v;
    await wait(80);
  } while (Date.now() < end);
  return v;
}
const store = (o) => worker.evaluate((v) => chrome.storage.local.set(v), o);
const { cleanMix } = await import('../src/core/mix.js');
const use = (mix, on = true) => store({ on, mix: cleanMix(mix) });

async function open(path, host = 'player.example.test') {
  const p = await browser.newPage();
  await p.goto(`http://${host}:${port}${path}`);
  await p.waitForFunction(() => window.a && !window.a.paused && window.a.currentTime > 0.1);
  return p;
}

before(async () => {
  server = http.createServer((q, r) => {
    const path = q.url.split('?')[0];
    if (path.endsWith('.wav')) {
      const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range ?? '');
      const a = m ? +m[1] : 0;
      const z = m && m[2] ? +m[2] : wav.length - 1;
      r.writeHead(m ? 206 : 200, { 'content-type': 'audio/wav', 'accept-ranges': 'bytes', 'content-length': z - a + 1, ...(m ? { 'content-range': `bytes ${a}-${z}/${wav.length}` } : {}), ...(path === '/open.wav' ? { 'access-control-allow-origin': '*' } : {}) });
      return r.end(wav.subarray(a, z + 1));
    }
    r.writeHead(200, { 'content-type': 'text/html' });
    r.end(PAGES[path] ?? (path.startsWith('/far') ? `${EAR}<video id="v" src="http://cdn.other.test:${port}/${path === '/far-open' ? 'open' : 'shut'}.wav" loop autoplay></video><script>window.a = v;</script>` : ''));
  });
  await new Promise((r) => server.listen(0, r));
  port = server.address().port;
  // The real build plus one local address, because browsers force https on the real sites.
  copy = mkdtempSync(join(tmpdir(), 'slowburn-'));
  cpSync('dist/chrome', copy, { recursive: true });
  const m = JSON.parse(readFileSync(join(copy, 'manifest.json'), 'utf8'));
  for (const c of m.content_scripts) c.matches.push('http://player.example.test/*');
  writeFileSync(join(copy, 'manifest.json'), JSON.stringify(m));
  browser = await launch({ extension: copy, args: ['--host-resolver-rules=MAP * 127.0.0.1', '--disable-features=HttpsUpgrades,HttpsFirstBalancedModeAutoEnable'] });
  const t = await browser.waitForTarget((x) => x.type() === 'service_worker' && x.url().endsWith('background.js'));
  worker = await t.worker();
  id = new URL(t.url()).host;
});
after(async () => {
  await browser?.close();
  server?.close();
  if (copy) rmSync(copy, { recursive: true, force: true });
});

test('a player that never enters the page is found, slowed and muffled', async () => {
  await use({ speed: 0.8 });
  const p = await open('/hidden');
  assert.ok(await until(() => p.evaluate(() => Math.abs(realRate(a) - 0.8) < 1e-6)), 'speed');
  assert.equal(await p.evaluate(() => a.preservesPitch), false, 'tape mode');
  assert.equal(await p.evaluate(() => a.playbackRate), 1, 'the site still sees its own speed');
  assert.equal(await p.evaluate(() => hear().n), 0, 'speed alone builds no audio graph');

  await use({ muffle: 80 });
  const got = await until(() => p.evaluate(() => { const h = hear(); return h.low > -60 && h.high < h.low - 40 && h; }));
  assert.ok(got, `muffled: ${JSON.stringify(await p.evaluate(() => hear()))}`);

  await use({ muffle: 80 }, false);
  const back = await until(() => p.evaluate(() => { const h = hear(); return h.high > h.low - 15 && realRate(a) === 1 && h; }));
  assert.ok(back, `off gives the song back: ${JSON.stringify(await p.evaluate(() => hear()))}`);
  await p.close();
});

test('a site that sets its own speed is multiplied, not fought', async () => {
  await use({ speed: 0.8 });
  const p = await open('/video');
  await until(() => p.evaluate(() => Math.abs(realRate(a) - 0.8) < 1e-6));
  const r = await p.evaluate(async () => { a.playbackRate = 1.5; await new Promise((z) => setTimeout(z, 100)); return [a.playbackRate, realRate(a)]; });
  assert.deepEqual(r.map((v) => +v.toFixed(3)), [1.5, 1.2]);
  await use({}, false);
  assert.ok(await until(() => p.evaluate(() => realRate(a) === 1.5)));
  await p.close();
});

test('a site with its own visualiser keeps it, with the effect in between', async () => {
  await use({ muffle: 80 });
  const p = await open('/visualiser');
  assert.ok(await until(() => p.evaluate(() => { const h = hear(); return h.low > -60 && h.high < h.low - 40; })), JSON.stringify(await p.evaluate(() => hear())));
  await p.close();
});

test('a file on another domain is never silenced', async () => {
  await use({ speed: 0.9, muffle: 80 });
  const shut = await open('/far-shut');
  assert.ok(await until(() => shut.evaluate(() => Math.abs(realRate(a) - 0.9) < 1e-6)));
  await wait(500);
  assert.deepEqual(await shut.evaluate(() => [hear().n, a.paused, a.crossOrigin]), [0, false, null], 'left alone, still playing');
  await shut.close();
  const far = await open('/far-open');
  assert.ok(await until(() => far.evaluate(() => { const h = hear(); return h.low > -60 && h.high < h.low - 40 && !a.paused; })), 'a server that allows it gets the full effect');
  await far.close();
});

test('the popup shows the song, and its presets and buttons work', async () => {
  await use({}, false);
  const p = await open('/hidden');
  await p.bringToFront();
  const coming = browser.waitForTarget((t) => t.url() === `chrome-extension://${id}/popup.html`);
  await worker.evaluate(() => chrome.action.openPopup());
  const pop = await (await coming).asPage();
  assert.ok(await until(() => pop.evaluate(() => document.querySelector('.sb-title')?.textContent === 'Hidden song')));
  assert.equal(await pop.evaluate(() => document.querySelector('.sb-sub').textContent), 'Nobody');
  await pop.evaluate(() => [...document.querySelectorAll('.tile')].find((t) => t.textContent === 'Slowed').click());
  assert.ok(await until(() => p.evaluate(() => Math.abs(realRate(a) - 0.82) < 1e-6)), 'preset reaches the page');
  assert.ok(await until(() => worker.evaluate(async () => (await chrome.storage.local.get('mix')).mix?.reverb === 36)), 'and is remembered');
  assert.ok(await until(() => worker.evaluate(async () => (await chrome.action.getBadgeText({})) === '.82')), 'badge');
  // Loaded from a folder, so there is no store page of its own to review.
  assert.deepEqual(await pop.evaluate(() => { const a = document.querySelector('.rate'); return [a.href, a.target]; }), ['https://github.com/1nf3rn0TV/slowburn', '_blank']);
  await pop.evaluate(() => document.querySelector('[data-do=next]').click());
  assert.ok(await until(() => p.evaluate(() => window.nexted)), 'next');
  await pop.evaluate(() => document.querySelector('[data-do=toggle]').click());
  assert.ok(await until(() => p.evaluate(() => a.paused)), 'pause');
  await p.close();
});
