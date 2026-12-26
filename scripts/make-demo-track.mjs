// "Pilot Light", the site's demo song. Written and synthesised here, note by
// note, so nobody else's music is involved. Released as CC0.
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const SR = 44100, BPM = 104, BEAT = 60 / BPM, BARS = 16, LEN = Math.round(BARS * 4 * BEAT * SR);
const TAU = Math.PI * 2;
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
let seed = 77;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 31) - 1;
const bus = () => [new Float32Array(LEN), new Float32Array(LEN)];
const music = bus(), drums = bus(), wet = bus();
const duck = new Float32Array(LEN).fill(1);
const add = (b, i, l, r) => { const k = ((i % LEN) + LEN) % LEN; b[0][k] += l; b[1][k] += r; };
const at = (bar, beat) => Math.round((bar * 4 + beat) * BEAT * SR);

// Two eight-bar halves. F minor, leaning on the ninths.
const CHORDS = [[53, 60, 63, 67, 68], [49, 56, 60, 63, 65], [51, 58, 62, 65, 67], [48, 55, 58, 62, 63], [53, 60, 63, 67, 72], [49, 56, 60, 65, 68], [46, 53, 56, 60, 63], [48, 55, 60, 64, 70]];
const ROOTS = [41, 37, 39, 36, 41, 37, 34, 36];

function pad(start, secs, note, pan) {
  const n = Math.round((secs + 1.1) * SR), f = hz(note);
  const ph = [rnd(), rnd(), rnd()], det = [0.9965, 1, 1.0038];
  let a = 0, b = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.5) * (t > secs ? Math.max(0, 1 - (t - secs) / 1.1) ** 2 : 1);
    let s = 0;
    for (let k = 0; k < 3; k++) { ph[k] = (ph[k] + (f * det[k]) / SR) % 1; s += ph[k] * 2 - 1; }
    const c = 0.055 + 0.035 * Math.sin(TAU * 0.11 * ((start + i) / SR));
    a += c * (s - a); b += c * (a - b);
    const v = b * env * 0.052;
    add(music, start + i, v * (1 - pan), v * (1 + pan)); add(wet, start + i, v * 0.4 * (1 + pan), v * 0.4 * (1 - pan));
  }
}
function pluck(start, note, vel, pan) {
  const f = hz(note);
  for (let i = 0; i < SR * 0.9; i++) {
    const t = i / SR, m = Math.sin(TAU * f * 2 * t) * 2.1 * Math.exp(-t * 16);
    const v = Math.sin(TAU * f * t + m) * Math.exp(-t * 6.5) * Math.min(1, t * 500) * vel;
    add(music, start + i, v * (1 - pan), v * (1 + pan)); add(wet, start + i, v * 0.55, v * 0.55);
    for (let e = 1; e < 4; e++) { const g = 0.36 ** e, side = e % 2 ? 0.7 : -0.7; add(music, start + i + Math.round(e * 0.75 * BEAT * SR), v * g * (1 - side), v * g * (1 + side)); }
  }
}
function lead(start, secs, note, from) {
  let ph = 0, low = 0;
  for (let i = 0; i < (secs + 0.35) * SR; i++) {
    const t = i / SR, slide = from ? (from - note) * Math.exp(-t * 22) : 0;
    ph += hz(note + slide + 0.16 * Math.sin(TAU * 5.3 * t) * Math.min(1, t * 2)) / SR;
    const p = ph % 1, s = (p < 0.32 ? 1 : -0.47) + 0.4 * Math.sin(TAU * ph);
    low += 0.13 * (s - low);
    const v = low * 0.115 * Math.min(1, t / 0.03) * (t > secs ? Math.max(0, 1 - (t - secs) / 0.35) ** 2 : 1);
    add(music, start + i, v, v); add(wet, start + i, v * 0.7, v * 0.7);
  }
}
function bassNote(start, secs, note) {
  let ph = 0;
  for (let i = 0; i < secs * SR; i++) {
    const t = i / SR; ph += hz(note) / SR;
    const v = Math.tanh(1.7 * Math.sin(TAU * ph) + 0.3 * Math.sin(2 * TAU * ph)) * 0.2 * Math.min(1, t * 160) * Math.min(1, (secs - t) * 40);
    add(music, start + i, v, v);
  }
}
function kick(start) {
  let ph = 0;
  for (let i = 0; i < SR * 0.34; i++) { const t = i / SR; ph += (47 + 150 * Math.exp(-t * 34)) / SR; const v = Math.sin(TAU * ph) * Math.exp(-t * 9.5) * 0.62; add(drums, start + i, v, v); }
  for (let i = 0; i < SR * 0.26; i++) { const k = (start + i) % LEN; duck[k] = Math.min(duck[k], 0.42 + 0.58 * (i / (SR * 0.26)) ** 1.4); }
}
function snare(start, vel = 1) {
  let lo = 0, hp = 0;
  for (let i = 0; i < SR * 0.3; i++) { const t = i / SR, w = rnd(); lo += 0.5 * (w - lo); hp += 0.09 * (lo - hp); const v = ((lo - hp) * Math.exp(-t * 17) * 0.42 + Math.sin(TAU * 188 * t) * Math.exp(-t * 28) * 0.24) * vel; add(drums, start + i, v, v); add(wet, start + i, v * 0.55, v * 0.55); }
}
function hat(start, vel, open) {
  let p = 0;
  for (let i = 0; i < SR * (open ? 0.24 : 0.06); i++) { const w = rnd(), v = (w - p) * Math.exp((-i / SR) * (open ? 16 : 70)) * vel; p = w; add(drums, start + i, v * 0.8, v * 1.1); }
}

const ARP = [0, 2, 4, 1, 3, 2, 4, 3];
for (let bar = 0; bar < BARS; bar++) {
  const c = CHORDS[bar % 8], root = ROOTS[bar % 8], beat = bar >= 2 && bar !== 9;
  c.forEach((n, i) => pad(at(bar, 0), 4 * BEAT, n, (i - 2) * 0.32));
  for (let s = 0; s < 16; s++) if ((s * 5 + bar) % 8 < 5) pluck(at(bar, s / 4 + (s % 2 ? 0.03 : 0)), c[ARP[(s + bar) % 8]] + 12, 0.05 + 0.025 * ((s % 4) === 0), Math.sin(s * 1.9) * 0.6);
  if (bar >= 2) for (const [b, l, o] of [[0, 1.4, 0], [1.5, 0.45, 0], [2.5, 0.9, 0], [3.5, 0.42, 7]]) bassNote(at(bar, b), l * BEAT, root + o);
  if (beat) {
    for (const b of bar % 2 ? [0, 1.75, 2.5] : [0, 2.5]) kick(at(bar, b));
    snare(at(bar, 1)); snare(at(bar, 3));
    if (bar % 4 === 3) { snare(at(bar, 3.5), 0.5); snare(at(bar, 3.75), 0.7); }
    for (let s = 0; s < 8; s++) hat(at(bar, s / 2 + (s % 2 ? 0.04 : 0)), s % 2 ? 0.075 : 0.045, s === 7);
  }
}
// The tune: [bar, beat, length, note, slides up from]
for (const n of [[4, 0, 1.4, 72], [4, 1.5, 0.45, 75], [4, 2, 1.8, 79, 77], [5, 0, 0.9, 77], [5, 1, 0.9, 75], [5, 2, 1.9, 68, 70], [6, 0.5, 0.45, 70], [6, 1, 1.4, 74, 72], [6, 2.5, 1.3, 77], [7, 0, 0.9, 76, 75], [7, 1, 2.6, 72],
  [10, 0, 0.7, 74], [10, 0.75, 0.7, 77], [10, 1.5, 2.3, 82, 79], [11, 0, 1.4, 79], [11, 1.5, 1.2, 75], [11, 2.75, 1.1, 74], [12, 0, 1.4, 72], [12, 1.5, 0.45, 75], [12, 2, 1.8, 84, 82], [13, 0, 0.9, 80], [13, 1, 0.9, 77], [13, 2, 1.9, 75, 77], [14, 0, 1.9, 72], [14, 2, 1.9, 68, 70], [15, 0, 3.4, 67, 68]]) lead(at(n[0], n[1]), n[2] * BEAT, n[3], n[4]);

// A light plate: four combs a side, two all-passes. Run twice so the loop's tail wraps round.
for (let ch = 0; ch < 2; ch++) {
  const combs = [1557, 1617, 1491, 1422].map((d) => ({ b: new Float32Array(d + ch * 23), i: 0, l: 0 })), aps = [225, 556].map((d) => ({ b: new Float32Array(d + ch * 23), i: 0 }));
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < LEN; i++) {
    let s = 0;
    for (const c of combs) { const y = c.b[c.i]; c.l += 0.7 * (y - c.l); c.b[c.i] = wet[ch][i] * 0.2 + c.l * 0.8; c.i = (c.i + 1) % c.b.length; s += y; }
    for (const a of aps) { const y = a.b[a.i]; a.b[a.i] = s + y * 0.5; a.i = (a.i + 1) % a.b.length; s = y - s * 0.5; }
    if (pass) music[ch][i] += s * 0.42;
  }
}
const pcm = Buffer.alloc(44 + LEN * 4);
let peak = 0;
const mix = [0, 1].map((ch) => Float32Array.from(music[ch], (v, i) => { const s = Math.tanh((v * duck[i] * 1.25 + drums[ch][i] * 0.8) * 1.15); peak = Math.max(peak, Math.abs(s)); return s; }));
pcm.write('RIFF', 0); pcm.writeUInt32LE(36 + LEN * 4, 4); pcm.write('WAVEfmt ', 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(2, 22); pcm.writeUInt32LE(SR, 24); pcm.writeUInt32LE(SR * 4, 28); pcm.writeUInt16LE(4, 32); pcm.writeUInt16LE(16, 34); pcm.write('data', 36); pcm.writeUInt32LE(LEN * 4, 40);
for (let i = 0; i < LEN; i++) for (let ch = 0; ch < 2; ch++) pcm.writeInt16LE(Math.round((mix[ch][i] / peak) * 0.84 * 32767), 44 + i * 4 + ch * 2);
mkdirSync('.tmp', { recursive: true }); mkdirSync('site/public', { recursive: true });
writeFileSync('.tmp/pilot-light.wav', pcm);
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', '.tmp/pilot-light.wav', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', 'site/public/pilot-light.m4a']);
console.log((LEN / SR).toFixed(2), 's, peak before trim', peak.toFixed(2));
