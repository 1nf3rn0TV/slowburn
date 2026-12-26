// The sound. Native Web Audio nodes only: no worklet, no wasm, nothing that a
// site's content policy can block. A stage that is not in use is unplugged, so
// a mix costs only what it uses.

import { NEUTRAL } from './mix.js';

const RAMP = 0.035;
const SWAP = 0.09;

/** Small seeded noise, so a room always sounds the same (and tests can rely on it). */
function noise(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2147483648 - 1;
  };
}

export const roomSeconds = (room) => 0.6 + 6 * (room / 100) ** 1.35;

/** A room as an impulse response: a few early bounces, then a tail that darkens as it dies. */
export function impulse(ctx, room) {
  const sr = ctx.sampleRate;
  const secs = roomSeconds(room);
  const len = Math.floor(sr * secs);
  const buf = ctx.createBuffer(2, len, sr);
  const swell = 0.006 + 0.03 * (room / 100);
  for (let ch = 0; ch < 2; ch++) {
    const rnd = noise(7919 + ch * 104729);
    const d = buf.getChannelData(ch);
    let low = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const k = t / secs;
      const bright = 0.62 * (1 - k) ** 2 + 0.05;
      low += bright * (rnd() - low);
      d[i] = low * Math.pow(10, -3 * k) * Math.min(1, t / swell);
    }
    for (let n = 0; n < 7; n++) {
      const at = Math.floor(sr * (0.007 + (0.012 + 0.05 * (room / 100)) * (n + (rnd() + 1) / 2)));
      if (at < len) d[at] += rnd() * 0.55 * 0.8 ** n;
    }
  }
  return buf;
}

/** Six seconds of record surface: a bed of soft hiss and scattered ticks. */
function surface(ctx) {
  const sr = ctx.sampleRate;
  const buf = ctx.createBuffer(2, sr * 6, sr);
  const rnd = noise(4242);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let low = 0;
    for (let i = 0; i < d.length; i++) {
      low += 0.18 * (rnd() - low);
      d[i] = low * 0.02;
    }
  }
  for (let n = 0; n < 78; n++) {
    const at = Math.floor(((rnd() + 1) / 2) * (sr * 6 - 400));
    const loud = 0.05 + 0.34 * ((rnd() + 1) / 2) ** 5;
    const side = (rnd() + 1) / 2;
    const dull = 0.72 + 0.2 * ((rnd() + 1) / 2);
    let v = loud;
    for (let i = 0; i < 260; i++) {
      const s = v * rnd();
      buf.getChannelData(0)[at + i] += s * (1 - side * 0.6);
      buf.getChannelData(1)[at + i] += s * (0.4 + side * 0.6);
      v *= dull;
    }
  }
  return buf;
}

function driveCurve(amount) {
  const n = 2048;
  const k = 1 + 7 * amount;
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    c[i] = Math.tanh(x * k) / Math.tanh(k);
  }
  return c;
}

/**
 * Builds the whole effect chain on any AudioContext, live or offline.
 *
 *   input > vocals/width > bass, treble > muffle > drive > wobble > pitch > tremolo
 *         > dry + room + echo > orbit > (+ crackle) > volume > limiter > output
 *
 * @param {BaseAudioContext} ctx
 */
export function createGraph(ctx) {
  const live = typeof ctx.resume === 'function' && !('startRendering' in ctx);
  const gain = (v = 1) => {
    const n = ctx.createGain();
    n.gain.value = v;
    return n;
  };
  const chain = (...nodes) => {
    for (let i = 1; i < nodes.length; i++) nodes[i - 1].connect(nodes[i]);
    return nodes[nodes.length - 1];
  };
  const to = (param, v, tc = RAMP) => {
    if (!live) param.value = v;
    else {
      param.cancelScheduledValues(ctx.currentTime);
      param.setTargetAtTime(v, ctx.currentTime, tc);
    }
  };
  const osc = (hz, cos = false) => {
    const o = ctx.createOscillator();
    if (cos) o.setPeriodicWave(ctx.createPeriodicWave(new Float32Array([0, 1]), new Float32Array([0, 0]), { disableNormalization: true }));
    o.frequency.value = hz;
    o.start();
    return o;
  };

  /**
   * A stage you can plug in and out without a click: a dry path and a wet path
   * that cross over, the wet one built on first use and unhooked once silent.
   */
  function stage(build) {
    const inn = gain();
    const out = gain();
    const dry = gain();
    const wet = gain(0);
    chain(inn, dry, out);
    let fx = null;
    let on = false;
    let timer = 0;
    return {
      in: inn,
      out,
      set(active, ...args) {
        if (active && !fx) {
          fx = build();
          fx.out.connect(wet);
        }
        if (active !== on) {
          on = active;
          clearTimeout(timer);
          if (on) {
            inn.connect(fx.in);
            wet.connect(out);
            fx.start?.();
          } else if (live) {
            timer = setTimeout(() => {
              inn.disconnect(fx.in);
              wet.disconnect();
              fx.stop?.();
            }, SWAP * 6000);
          }
          to(dry.gain, on ? 0 : 1, SWAP / 3);
          to(wet.gain, on ? 1 : 0, SWAP / 3);
        }
        if (active) fx.set?.(...args);
      },
    };
  }

  // Mid and side: the voice usually sits in the middle, the width at the sides.
  const image = stage(() => {
    const inn = gain();
    inn.channelCount = 2;
    inn.channelCountMode = 'explicit';
    const split = ctx.createChannelSplitter(2);
    const merge = ctx.createChannelMerger(2);
    const mid = gain(0.5);
    const side = gain(0.5);
    const flip = gain(-1);
    const midOut = gain();
    const sideOut = gain();
    const sideFlip = gain(-1);
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 130;
    const lowOut = gain(0);
    inn.connect(split);
    split.connect(mid, 0);
    split.connect(mid, 1);
    split.connect(side, 0);
    split.connect(flip, 1);
    flip.connect(side);
    mid.connect(midOut);
    chain(mid, low, lowOut);
    side.connect(sideOut);
    for (const m of [midOut, lowOut]) {
      m.connect(merge, 0, 0);
      m.connect(merge, 0, 1);
    }
    sideOut.connect(merge, 0, 0);
    chain(sideOut, sideFlip).connect(merge, 0, 1);
    return {
      in: inn,
      out: merge,
      set(vocals, width) {
        to(midOut.gain, 1 - vocals);
        to(lowOut.gain, vocals);
        to(sideOut.gain, 1 + width * 1.2 + vocals * 0.7);
      },
    };
  });

  const bass = ctx.createBiquadFilter();
  bass.type = 'lowshelf';
  bass.frequency.value = 110;
  const treble = ctx.createBiquadFilter();
  treble.type = 'highshelf';
  treble.frequency.value = 5200;

  const muffle = stage(() => {
    const a = ctx.createBiquadFilter();
    const b = ctx.createBiquadFilter();
    a.type = b.type = 'lowpass';
    a.Q.value = -5.3; // a Butterworth pair, in the dB that lowpass Q is given in
    b.Q.value = 2.3;
    a.frequency.value = b.frequency.value = 18000;
    a.connect(b);
    return {
      in: a,
      out: b,
      set(x) {
        const hz = 16000 * (240 / 16000) ** x;
        to(a.frequency, hz);
        to(b.frequency, hz);
      },
    };
  });

  const drive = stage(() => {
    const shape = ctx.createWaveShaper();
    shape.oversample = '2x';
    const trim = gain();
    shape.connect(trim);
    return {
      in: shape,
      out: trim,
      set(x) {
        shape.curve = driveCurve(x);
        to(trim.gain, 1 / (1 + 1.6 * x));
      },
    };
  });

  const wobble = stage(() => {
    const d = ctx.createDelay(0.05);
    d.delayTime.value = 0.012;
    const wow = gain(0);
    const flutter = gain(0);
    chain(osc(0.55), wow).connect(d.delayTime);
    chain(osc(5.8), flutter).connect(d.delayTime);
    return {
      in: d,
      out: d,
      set(x) {
        to(wow.gain, 0.0045 * x);
        to(flutter.gain, 0.0003 * x);
      },
    };
  });

  // Pitch on its own: two read heads slide along a short delay and hand over to
  // each other under a sine window. One gain sets how fast they slide.
  const shift = stage(() => {
    const T = 0.1;
    const len = Math.round(ctx.sampleRate * T);
    const inn = gain();
    const out = gain();
    const taps = [0, 0.5].map((phase) => {
      const ramp = ctx.createBuffer(1, len, ctx.sampleRate);
      const win = ctx.createBuffer(1, len, ctx.sampleRate);
      const r = ramp.getChannelData(0);
      const w = win.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const p = (i / len + phase) % 1;
        r[i] = p;
        w[i] = Math.sin(Math.PI * p);
      }
      const d = ctx.createDelay(0.25);
      const depth = gain(0);
      const fade = gain(0);
      const heads = [ramp, win].map((b) => {
        const s = ctx.createBufferSource();
        s.buffer = b;
        s.loop = true;
        return s;
      });
      heads[0].connect(depth).connect(d.delayTime);
      heads[1].connect(fade.gain);
      chain(inn, d, fade, out);
      return { d, depth, heads };
    });
    const at = ctx.currentTime + (live ? 0.02 : 0);
    for (const t of taps) for (const h of t.heads) h.start(at);
    return {
      in: inn,
      out,
      set(semitones) {
        const slide = (2 ** (semitones / 12) - 1) * T;
        for (const t of taps) {
          to(t.d.delayTime, Math.max(0, slide) + 0.004);
          to(t.depth.gain, -slide);
        }
      },
    };
  });

  const tremolo = stage(() => {
    const g = gain();
    const depth = gain(0);
    chain(osc(5.2), depth).connect(g.gain);
    return {
      in: g,
      out: g,
      set(x) {
        to(depth.gain, 0.42 * x);
        to(g.gain, 1 - 0.42 * x);
      },
    };
  });

  const orbit = stage(() => {
    const pan = ctx.createStereoPanner();
    const back = ctx.createBiquadFilter();
    back.type = 'highshelf';
    back.frequency.value = 2600;
    const near = gain();
    const side = gain(0);
    const shade = gain(0);
    const swell = gain(0);
    const HZ = 0.115;
    chain(osc(HZ), side).connect(pan.pan);
    const front = osc(HZ, true);
    chain(front, shade).connect(back.gain);
    chain(front, swell).connect(near.gain);
    chain(back, near, pan);
    return {
      in: back,
      out: pan,
      set(x) {
        to(side.gain, 0.95 * x);
        to(shade.gain, 4.5 * x);
        to(back.gain, -4.5 * x);
        to(swell.gain, 0.12 * x);
      },
    };
  });

  // Room and echo hang off the side of the dry signal.
  const sum = gain();
  const dry = gain();
  const roomIn = gain();
  const roomOut = gain(0);
  let room = null;
  let roomFor = -1;
  let roomTimer = 0;
  let roomOn = false;
  let unplug = 0;
  roomOut.connect(sum);

  function hangRoom(size) {
    const next = { conv: ctx.createConvolver(), out: gain(0) };
    next.conv.buffer = impulse(ctx, size);
    chain(roomIn, next.conv, next.out, roomOut);
    to(next.out.gain, 1, 0.06);
    const old = room;
    room = next;
    roomFor = size;
    if (old) {
      to(old.out.gain, 0, 0.06);
      setTimeout(() => {
        roomIn.disconnect(old.conv);
        old.conv.disconnect();
        old.out.disconnect();
      }, 500);
    }
  }

  const echo = stageSend(() => {
    const d = ctx.createDelay(1.5);
    d.delayTime.value = 0.34;
    const back = gain(0.36);
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 3200;
    chain(d, tone, back, d);
    return { in: d, out: tone };
  });

  /** Like a stage, but it adds to the signal instead of replacing it. */
  function stageSend(build) {
    const level = gain(0);
    let fx = null;
    let on = false;
    let timer = 0;
    return {
      out: level,
      set(from, x) {
        const active = x > 0;
        if (active && !fx) {
          fx = build();
          fx.out.connect(level);
        }
        if (active !== on) {
          on = active;
          clearTimeout(timer);
          if (on) from.connect(fx.in);
          else if (live) timer = setTimeout(() => from.disconnect(fx.in), 400);
        }
        to(level.gain, x);
      },
    };
  }

  const dust = gain(0);
  let needle = null;
  let dustTimer = 0;

  const volume = gain();
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -2;
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.16;
  // The compressor turns itself up by (full-range gain) ^ 0.6. Take that back.
  const trim = gain(10 ** ((-2 + 2 / 20) * 0.6 / 20));

  const input = gain();
  const output = gain();
  const bypass = gain(1);
  const send = gain(0);
  chain(input, bypass, output);
  chain(send, image.in);
  chain(image.out, bass, treble, muffle.in);
  chain(muffle.out, drive.in);
  chain(drive.out, wobble.in);
  chain(wobble.out, shift.in);
  chain(shift.out, tremolo.in);
  const post = tremolo.out;
  chain(post, dry, sum);
  echo.out.connect(sum);
  chain(sum, orbit.in);
  chain(orbit.out, volume);
  chain(dust, volume);
  chain(volume, limiter, trim);

  let on = false;
  let offTimer = 0;
  let mix = NEUTRAL;
  let playing = true;

  function plug(active) {
    if (active === on) return;
    on = active;
    clearTimeout(offTimer);
    if (on) {
      input.connect(send);
      trim.connect(output);
    } else if (live) {
      offTimer = setTimeout(() => {
        input.disconnect(send);
        trim.disconnect(output);
      }, 600);
    }
    to(bypass.gain, on ? 0 : 1, SWAP / 3);
    to(send.gain, on ? 1 : 0, SWAP / 3);
    to(trim.gain, on ? 10 ** ((-2 + 2 / 20) * 0.6 / 20) : 0, SWAP / 3);
  }

  function spin() {
    const want = on && playing && mix.crackle > 0;
    clearTimeout(dustTimer);
    if (want && !needle) {
      needle = ctx.createBufferSource();
      needle.buffer = surface(ctx);
      needle.loop = true;
      needle.connect(dust);
      needle.start();
    }
    to(dust.gain, want ? (mix.crackle / 100) * 0.9 : 0, 0.08);
    if (!want && needle && live) {
      dustTimer = setTimeout(() => {
        needle.stop();
        needle.disconnect();
        needle = null;
      }, 700);
    }
  }

  return {
    input,
    output,
    /** @param {typeof NEUTRAL} m  @param {boolean} active */
    apply(m, active = true) {
      mix = m;
      plug(active);
      if (!active) return spin();
      const u = (id) => m[id] / 100;
      image.set(m.vocals > 0 || m.width > 0, u('vocals'), u('width'));
      to(bass.gain, m.bass);
      to(treble.gain, m.treble);
      muffle.set(m.muffle > 0, u('muffle'));
      drive.set(m.drive > 0, u('drive'));
      wobble.set(m.wobble > 0, u('wobble'));
      shift.set(Math.abs(m.pitch) > 0.01, m.pitch);
      tremolo.set(m.tremolo > 0, u('tremolo'));
      orbit.set(m.orbit > 0, u('orbit'));

      const wet = u('reverb');
      if (wet > 0) {
        clearTimeout(unplug);
        if (!roomOn) {
          roomOn = true;
          post.connect(roomIn);
        }
        if (!room) hangRoom(m.room);
        else if (roomFor !== m.room) {
          clearTimeout(roomTimer);
          roomTimer = setTimeout(() => hangRoom(mix.room), 110);
        }
      } else if (roomOn && live) {
        roomOn = false;
        unplug = setTimeout(() => post.disconnect(roomIn), 400);
      }
      to(roomOut.gain, wet ** 1.15 * 1.35);
      to(dry.gain, 1 - 0.5 * wet);
      echo.set(post, u('echo') * 0.7);
      to(volume.gain, u('volume'));
      spin();
    },
    /** Crackle is a record, so it stops when the music does. */
    setPlaying(v) {
      if (v === playing) return;
      playing = v;
      spin();
    },
  };
}

/** Semitones a tape moves when it runs at `speed`. */
export const tapeSemitones = (speed) => 12 * Math.log2(speed);

/** Renders a decoded song through a mix, faster than real time. For the maker page. */
export async function render(buffer, m, { tail = true, Offline = globalThis.OfflineAudioContext } = {}) {
  const extra = tail && m.reverb > 0 ? roomSeconds(m.room) * 0.7 : tail && m.echo > 0 ? 1.5 : 0;
  const sr = buffer.sampleRate;
  const ctx = new Offline(2, Math.ceil((buffer.duration / m.speed + extra) * sr), sr);
  const graph = createGraph(ctx);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = m.speed;
  src.connect(graph.input);
  graph.output.connect(ctx.destination);
  const pitch = m.keep ? m.pitch - tapeSemitones(m.speed) : m.pitch;
  graph.apply({ ...m, pitch: Math.max(-14, Math.min(14, pitch)) }, true);
  src.start();
  return ctx.startRendering();
}
