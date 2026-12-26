// The preset pictures on the site. Each one is the demo song after the real
// engine, measured: time runs right, pitch runs up, brighter is louder.
import esbuild from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { launch } from './browser.mjs';
import { PRESETS, NEUTRAL } from '../src/core/mix.js';

const out = await esbuild.build({ stdin: { contents: `export * from './src/core/engine.js';`, resolveDir: process.cwd() }, bundle: true, format: 'iife', globalName: 'SB', write: false });
const b = await launch();
const p = await b.newPage();
await p.addScriptTag({ content: out.outputFiles[0].text });
await p.evaluate(async (b64) => {
  const raw = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  window.song = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(raw.buffer);
  window.paint = async (mix) => {
    const W = 960, H = 420, N = 4096, SECS = 15, FROM = 5;
    const o = await SB.render(song, mix, { tail: false });
    const d = [o.getChannelData(0), o.getChannelData(1)];
    const c = Object.assign(document.createElement('canvas'), { width: W, height: H });
    const g = c.getContext('2d'), im = g.createImageData(W, H);
    const win = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
    const cos = Float32Array.from({ length: N / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / N)), sin = Float32Array.from({ length: N / 2 }, (_, i) => Math.sin((2 * Math.PI * i) / N));
    const re = new Float32Array(N), im2 = new Float32Array(N);
    const fft = () => { for (let i = 1, j = 0; i < N; i++) { let k = N >> 1; for (; j & k; k >>= 1) j ^= k; j ^= k; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im2[i], im2[j]] = [im2[j], im2[i]]; } }
      for (let L = 2; L <= N; L <<= 1) for (let i = 0; i < N; i += L) for (let k = 0; k < L / 2; k++) { const t = (k * N) / L, a = i + k, q = a + L / 2, x = re[q] * cos[t] + im2[q] * sin[t], y = im2[q] * cos[t] - re[q] * sin[t]; re[q] = re[a] - x; im2[q] = im2[a] - y; re[a] += x; im2[a] += y; } };
    const ink = [[8, 3, 4], [58, 4, 9], [150, 6, 12], [236, 28, 34], [255, 122, 92], [255, 232, 214]];
    for (let x = 0; x < W; x++) {
      const s = Math.floor((FROM + (x / W) * SECS) * o.sampleRate);
      for (let i = 0; i < N; i++) { const k = s + i - N / 2; re[i] = ((d[0][k] ?? 0) + (d[1][k] ?? 0) * 0.999) * win[i] * 0.5; im2[i] = 0; }
      const L = d[0], R = d[1]; let l = 1e-9, r = 1e-9; for (let i = 0; i < N; i += 8) { l += (L[s + i] ?? 0) ** 2; r += (R[s + i] ?? 0) ** 2; }
      fft();
      for (let y = 0; y < H; y++) {
        const f = 45 * (13000 / 45) ** (1 - y / H), k = (f / o.sampleRate) * N, i = Math.floor(k), m = (z) => Math.hypot(re[z], im2[z]);
        const a = m(i) * (1 - (k - i)) + m(i + 1) * (k - i);
        const v = Math.min(1, Math.max(0, (20 * Math.log10(a + 1e-9) + 6 * Math.log2(f / 200) * 0.55 + 22) / 66)) ** 1.25 * (ink.length - 1);
        const j = Math.min(ink.length - 2, Math.floor(v)), t = v - j, at = (y * W + x) * 4;
        for (let ch = 0; ch < 3; ch++) im.data[at + ch] = ink[j][ch] + (ink[j + 1][ch] - ink[j][ch]) * t;
        im.data[at + 3] = 255;
      }
    }
    g.putImageData(im, 0, 0);
    return c.toDataURL('image/webp', 0.72).split(',')[1];
  };
}, readFileSync('site/public/pilot-light.m4a').toString('base64'));
mkdirSync('site/public/spectra', { recursive: true });
let sum = 0;
for (const x of [{ id: 'original', mix: { ...NEUTRAL } }, ...PRESETS]) {
  const buf = Buffer.from(await p.evaluate((m) => paint(m), x.mix), 'base64');
  sum += buf.length;
  writeFileSync(`site/public/spectra/${x.id}.webp`, buf);
}
console.log('13 pictures,', (sum / 1024).toFixed(0), 'KB');
await b.close();
