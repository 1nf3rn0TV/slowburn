// The preset pictures on the site. Each one is the first demo song after the
// real engine, measured: time runs right, pitch runs up, brighter is louder.
// The covers are the same measurement bent into a disc, one per song.
import esbuild from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { launch } from './browser.mjs';
import { PRESETS, NEUTRAL } from '../src/core/mix.js';

const out = await esbuild.build({ stdin: { contents: `export * from './src/core/engine.js';`, resolveDir: process.cwd() }, bundle: true, format: 'iife', globalName: 'SB', write: false });
const b = await launch();
const p = await b.newPage();
await p.addScriptTag({ content: out.outputFiles[0].text });
await p.evaluate(() => {
  const N = 4096;
  const win = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  const cos = Float32Array.from({ length: N / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / N)), sin = Float32Array.from({ length: N / 2 }, (_, i) => Math.sin((2 * Math.PI * i) / N));
  const re = new Float32Array(N), im = new Float32Array(N);
  const fft = () => { for (let i = 1, j = 0; i < N; i++) { let k = N >> 1; for (; j & k; k >>= 1) j ^= k; j ^= k; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
    for (let L = 2; L <= N; L <<= 1) for (let i = 0; i < N; i += L) for (let k = 0; k < L / 2; k++) { const t = (k * N) / L, a = i + k, q = a + L / 2, x = re[q] * cos[t] + im[q] * sin[t], y = im[q] * cos[t] - re[q] * sin[t]; re[q] = re[a] - x; im[q] = im[a] - y; re[a] += x; im[a] += y; } };
  const INK = [[8, 3, 4], [58, 4, 9], [150, 6, 12], [236, 28, 34], [255, 122, 92], [255, 232, 214]];
  const ink = (v) => { const z = v * (INK.length - 1), j = Math.min(INK.length - 2, Math.floor(z)); return INK[j].map((c, i) => c + (INK[j + 1][i] - c) * (z - j)); };
  // How loud each of H pitches is at one moment, low to high, from 0 to 1.
  const column = (o, secs, H) => {
    const d = [o.getChannelData(0), o.getChannelData(1)], s = Math.floor(secs * o.sampleRate);
    for (let i = 0; i < N; i++) { const k = s + i - N / 2; re[i] = ((d[0][k] ?? 0) + (d[1][k] ?? 0) * 0.999) * win[i] * 0.5; im[i] = 0; }
    fft();
    return Float32Array.from({ length: H }, (_, y) => {
      const f = 45 * (13000 / 45) ** (y / H), k = (f / o.sampleRate) * N, i = Math.floor(k), m = (z) => Math.hypot(re[z], im[z]);
      const a = m(i) * (1 - (k - i)) + m(i + 1) * (k - i);
      return Math.min(1, Math.max(0, (20 * Math.log10(a + 1e-9) + 6 * Math.log2(f / 200) * 0.55 + 22) / 66)) ** 1.25;
    });
  };
  const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const out = (c, q) => c.toDataURL('image/webp', q).split(',')[1];
  window.load = async (b64) => new OfflineAudioContext(2, 1, 44100).decodeAudioData(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer);
  window.paint = async (mix) => {
    const W = 960, H = 420, SECS = 15, FROM = 5;
    // Only what the picture needs, so thirteen of them don't take minutes.
    const need = Math.ceil((FROM + SECS + 1) * mix.speed * song.sampleRate), part = new AudioBuffer({ length: need, numberOfChannels: 2, sampleRate: song.sampleRate });
    for (const c of [0, 1]) part.copyToChannel(song.getChannelData(c).subarray(0, need), c);
    const o = await SB.render(part, mix, { tail: false });
    const c = canvas(W, H), g = c.getContext('2d'), pic = g.createImageData(W, H);
    for (let x = 0; x < W; x++) {
      const v = column(o, FROM + (x / W) * SECS, H);
      for (let y = 0; y < H; y++) pic.data.set([...ink(v[Math.min(H - 1, H - y)]), 255], (y * W + x) * 4);
    }
    g.putImageData(pic, 0, 0);
    return out(c, 0.72);
  };
  window.cover = async (b64) => {
    const o = await load(b64), S = 192, B = S * 3, R = 200, A = 720;
    const turn = Array.from({ length: A }, (_, i) => { const at = 2 + (i / A) * (o.duration - 6), z = new Float32Array(R); for (const k of [-0.05, 0, 0.05]) column(o, at + k, R).forEach((v, j) => (z[j] += v / 3)); return z; });
    const c = canvas(B, B), g = c.getContext('2d'), pic = g.createImageData(B, B);
    for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) {
      const dx = (x + 0.5) / (B / 2) - 1, dy = (y + 0.5) / (B / 2) - 1, r = Math.hypot(dx, dy), a = ((Math.atan2(dx, -dy) / (2 * Math.PI) + 1) % 1) * A;
      const t = (r - 0.2) / 1.02, i = Math.floor(a), f = Math.min(R - 1.001, Math.max(0, t * R)), j = Math.floor(f);
      const at = (p, q) => turn[p % A][q], u = a - i, w = f - j;
      let v = (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - w) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * w;
      v = t < 0 ? 0 : Math.min(1, v * 1.2) * Math.min(1, t * 30);
      pic.data.set([...ink(v), 255], (y * B + x) * 4);
    }
    g.putImageData(pic, 0, 0);
    const small = canvas(S, S);
    const q = small.getContext("2d"); q.imageSmoothingQuality = "high"; q.drawImage(c, 0, 0, S, S);
    return out(small, 0.8);
  };
});
const songs = JSON.parse(readFileSync('site/songs.json', 'utf8'));
const b64 = (id) => readFileSync(`site/public/songs/${id}.m4a`).toString('base64');
for (const { id } of songs) writeFileSync(`site/public/songs/${id}.webp`, Buffer.from(await p.evaluate((x) => cover(x), b64(id)), 'base64'));
await p.evaluate(async (x) => { window.song = await load(x); }, b64(songs[0].id));
mkdirSync('site/public/spectra', { recursive: true });
let sum = 0;
for (const x of [{ id: 'original', mix: { ...NEUTRAL } }, ...PRESETS]) {
  const buf = Buffer.from(await p.evaluate((m) => paint(m), x.mix), 'base64');
  sum += buf.length;
  writeFileSync(`site/public/spectra/${x.id}.webp`, buf);
}
console.log('13 pictures,', (sum / 1024).toFixed(0), 'KB');
await b.close();
