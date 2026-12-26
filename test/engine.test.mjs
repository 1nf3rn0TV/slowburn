// The engine, measured: every effect is rendered in a real browser and the
// output is checked with numbers, not by ear.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import esbuild from 'esbuild';
import { launch } from '../scripts/browser.mjs';

let browser, page;

before(async () => {
  const out = await esbuild.build({
    stdin: { contents: `export * from './src/core/engine.js'; export * from './src/core/mix.js';`, resolveDir: process.cwd() },
    bundle: true, format: 'iife', globalName: 'SB', write: false,
  });
  browser = await launch();
  page = await browser.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: out.outputFiles[0].text });
  await page.evaluate(() => {
    const sr = 48000;
    window.tone = (hz, secs = 1.5, { l = 1, r = 1, amp = 0.2 } = {}) => {
      const b = new AudioBuffer({ numberOfChannels: 2, length: sr * secs, sampleRate: sr });
      [l, r].forEach((g, c) => { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = g * amp * Math.sin((2 * Math.PI * hz * i) / sr); });
      return b;
    };
    window.rms = (b, ch, from, to) => { const d = b.getChannelData(ch).subarray(from * sr, to * sr); let s = 0; for (const v of d) s += v * v; return Math.sqrt(s / d.length); };
    // Goertzel power at one frequency, Hann windowed
    window.power = (b, hz, from = 0.4, to = 1.2) => {
      const d = b.getChannelData(0).subarray(from * sr, to * sr); const w = (2 * Math.PI * hz) / sr; const c = 2 * Math.cos(w); let a = 0, z = 0;
      for (let i = 0; i < d.length; i++) { const s = d[i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / d.length)) + c * a - z; z = a; a = s; }
      return Math.sqrt(a * a + z * z - c * a * z) / d.length;
    };
    window.peakHz = (b, lo, hi) => { let best = 0, at = 0; for (let h = lo; h <= hi; h += 1) { const p = power(b, h); if (p > best) { best = p; at = h; } } return at; };
    window.go = (buf, mix) => SB.render(buf, SB.cleanMix(mix), { tail: false });
    window.db = (a, b) => 20 * Math.log10(a / b);
  });
});
after(() => browser?.close());

const run = (fn, ...a) => page.evaluate(fn, ...a);

test('a neutral mix leaves the song at its own level', async () => {
  const d = await run(async () => { const t = tone(440); const o = await go(t, {}); return db(rms(o, 0, 0.4, 1.2), rms(t, 0, 0.4, 1.2)); });
  assert.ok(Math.abs(d) < 0.3, `${d} dB`);
});

test('speed moves length and pitch together, like tape', async () => {
  const r = await run(async () => { const o = await go(tone(440), { speed: 0.8 }); return { hz: peakHz(o, 300, 480), secs: o.duration }; });
  assert.ok(Math.abs(r.hz - 352) <= 2, `${r.hz} Hz`);
  assert.ok(Math.abs(r.secs - 1.875) < 0.01);
});

for (const [st, want] of [[12, 880], [5, 587.3], [-5, 329.6], [-12, 220]]) {
  test(`pitch ${st} semitones lands on ${want} Hz`, async () => {
    const hz = await run(async (st, w) => peakHz(await go(tone(440), { pitch: st }), w - 60, w + 60), st, Math.round(want));
    assert.ok(Math.abs(hz - want) <= 12, `${hz} Hz`);
  });
}

test('keeping the key holds the pitch while the length changes', async () => {
  const r = await run(async () => { const o = await go(tone(440), { speed: 0.8, keep: true }); return { hz: peakHz(o, 380, 500), secs: o.duration }; });
  assert.ok(Math.abs(r.hz - 440) <= 12, `${r.hz} Hz`);
  assert.ok(r.secs > 1.8);
});

test('bass and treble push the right end only', async () => {
  const r = await run(async () => {
    const f = async (hz, m) => { const t = tone(hz, 1.5, { amp: 0.05 }); return db(rms(await go(t, m), 0, 0.4, 1.2), rms(t, 0, 0.4, 1.2)); };
    return { low: await f(45, { bass: 9 }), mid: await f(1500, { bass: 9 }), high: await f(12000, { treble: 6 }), highMid: await f(800, { treble: 6 }) };
  });
  assert.ok(r.low > 8 && r.low < 10 && Math.abs(r.mid) < 0.6, JSON.stringify(r));
  assert.ok(r.high > 5 && Math.abs(r.highMid) < 0.6, JSON.stringify(r));
});

test('muffle keeps the lows and shuts the highs', async () => {
  const r = await run(async () => {
    const f = async (hz) => { const t = tone(hz); return db(rms(await go(t, { muffle: 74 }), 0, 0.4, 1.2), rms(t, 0, 0.4, 1.2)); };
    return { low: await f(100), high: await f(4000) };
  });
  assert.ok(r.low > -1.5 && r.high < -30, JSON.stringify(r));
});

test('vocal cut removes the centre and keeps the sides and the bass', async () => {
  const r = await run(async () => {
    const f = async (t) => { const o = await go(t, { vocals: 100 }); return db(rms(o, 0, 0.4, 1.2), rms(t, 0, 0.4, 1.2)); };
    return { centre: await f(tone(1000)), sides: await f(tone(1000, 1.5, { r: -1 })), bass: await f(tone(50)) };
  });
  assert.ok(r.centre < -30 && r.sides > -1 && r.bass > -3, JSON.stringify(r));
});

test('reverb rings on after the song stops, longer in a bigger room', async () => {
  const r = await run(async () => {
    const t = tone(500, 3); for (let c = 0; c < 2; c++) t.getChannelData(c).fill(0, 24000);
    const f = async (m) => rms(await go(t, m), 0, 1.5, 2);
    return { none: await f({}), small: await f({ reverb: 50, room: 10 }), big: await f({ reverb: 50, room: 80 }) };
  });
  assert.ok(r.none < 1e-5 && r.big > 0.002 && r.big > r.small * 10, JSON.stringify(r));
});

test('8D carries the sound from one ear to the other', async () => {
  const r = await run(async () => {
    const o = await go(tone(500, 10), { orbit: 100 });
    const at = (s) => db(rms(o, 1, s - 0.2, s + 0.2), rms(o, 0, s - 0.2, s + 0.2));
    return { right: at(0.25 / 0.115), left: at(0.75 / 0.115) };
  });
  assert.ok(r.right > 12 && r.left < -12, JSON.stringify(r));
});

test('nothing clips, even with everything pushed', async () => {
  const peak = await run(async () => {
    const o = await go(tone(60, 1.5, { amp: 0.9 }), { bass: 12, volume: 200, reverb: 100, drive: 100 });
    let p = 0; for (const v of o.getChannelData(0).subarray(9600)) p = Math.max(p, Math.abs(v)); return p;
  });
  assert.ok(peak <= 1.02, `${peak}`);
});

test('every preset renders sound, without blowing up the level', async () => {
  const bad = await run(async () => {
    const out = [];
    const t = tone(220, 2); const n = tone(1300, 2, { r: -0.4 });
    for (let c = 0; c < 2; c++) { const a = t.getChannelData(c), b = n.getChannelData(c); for (let i = 0; i < a.length; i++) a[i] += b[i]; }
    for (const p of SB.PRESETS) { const o = await go(t, p.mix); const d = db(rms(o, 0, 0.8, 1.4) + rms(o, 1, 0.8, 1.4), rms(t, 0, 0.8, 1.4) + rms(t, 1, 0.8, 1.4)); if (!(d > -9 && d < 5)) out.push([p.id, d]); }
    return out;
  });
  assert.deepEqual(bad, []);
});
