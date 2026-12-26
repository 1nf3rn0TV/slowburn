// The trim bar: the shape of your song, with a handle at each end of the part
// you keep. Take a handle, or take the middle and slide the whole cut.

import { run, spring } from '../../src/core/glide.js';

const MIN = 1; // seconds
const EDGE = 15; // width of a handle, in px
const TALL = 72; // height of the wave
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const tenth = (v) => Math.round(v * 10) / 10;
const clock = (s, d = 1) => `${Math.floor(s / 60)}:${(s % 60).toFixed(d).padStart(d ? 4 : 2, '0')}`;
export const lengthOf = (s) => (s < 60 ? `${s.toFixed(1)} s` : clock(s));

/** @param {{ onDone: (which: 'start' | 'end' | 'both') => void }} o */
export function trim(el, o) {
  const $ = (c) => el.querySelector(c);
  const box = $('.cut-box');
  const canvas = $('canvas');
  const g = canvas.getContext('2d');
  const tip = $('.sl-tip');
  const ends = [...el.querySelectorAll('[role=slider]')];
  const reset = $('.cut-reset');
  let song = null;
  let whole = 0;
  let from = 0;
  let to = 0;
  let play = -1;
  let wide = 0;
  let bars = [];
  let held = null; // { what, grab, x }
  const a = spring(0, 760, 46);
  const b = spring(0, 760, 46);
  const grow = spring(0, 26, 10.4);
  const grip = [spring(0, 420, 24), spring(0, 420, 24)];
  const pop = spring(0, 330, 19);

  const X = (t) => EDGE + (t / whole) * (wide - EDGE * 2);
  const T = (x) => ((x - EDGE) / (wide - EDGE * 2)) * whole;

  function measure() {
    const n = Math.max(1, Math.floor((wide - EDGE * 2) / 5));
    const d = Array.from({ length: song.numberOfChannels }, (_, c) => song.getChannelData(c));
    const each = song.length / n;
    bars = Array.from({ length: n }, (_, i) => {
      let sum = 0;
      let count = 0;
      for (let k = Math.floor(i * each); k < (i + 1) * each; k += 13) {
        const v = d[count % d.length][k] ?? 0;
        sum += v * v;
        count++;
      }
      return Math.sqrt(sum / Math.max(1, count));
    });
    const top = Math.max(1e-4, ...bars);
    bars = bars.map((v) => (v / top) ** 0.85);
  }

  function draw() {
    if (!song || !wide) return;
    const dpr = Math.min(3, devicePixelRatio || 1);
    const W = Math.round(wide * dpr);
    const H = Math.round((TALL + 24) * dpr);
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, wide, TALL + 24);
    const l = X(a.x);
    const r = X(b.x);
    g.fillStyle = '#ffffff0d';
    g.beginPath();
    g.roundRect(EDGE - 4, 0, wide - EDGE * 2 + 8, TALL, 12);
    g.fill();
    g.fillStyle = '#ff3b4124';
    g.fillRect(l, 0, r - l, TALL);

    const gap = (wide - EDGE * 2) / bars.length;
    const now = X(Math.max(0, play));
    const head = play < 0 || now < l - 0.5 || now > r + 0.5 ? -1 : now;
    bars.forEach((v, i) => {
      const x = EDGE + (i + 0.5) * gap;
      const up = clamp(grow.x * 1.7 - (i / bars.length) * 0.7, 0, 1.2);
      const h = Math.max(3, v * (TALL - 20) * up);
      const kept = clamp((x - l) / gap + 0.5, 0, 1) * clamp((r - x) / gap + 0.5, 0, 1);
      const done = head < 0 ? 0 : clamp((head - x) / gap + 0.5, 0, 1) * kept;
      const mix = (p, q, s) => (p + (q - p) * kept) * (1 - done) + s * done;
      g.fillStyle = `rgb(${mix(255, 255, 255)} ${mix(240, 74, 226)} ${mix(240, 78, 222)} / ${mix(0.26, 1, 1)})`;
      g.beginPath();
      g.roundRect(x - 1.5, (TALL - h) / 2, 3, h, 1.5);
      g.fill();
    });

    g.fillStyle = '#ff3b41';
    g.fillRect(l - 1, 0, r - l + 2, 2);
    g.fillRect(l - 1, TALL - 2, r - l + 2, 2);
    [[l, -1], [r, 1]].forEach(([x, side], i) => {
      const k = grip[i].x;
      const w = EDGE + 3 * k;
      const over = 3 * k;
      g.fillStyle = `rgb(255 ${59 + 60 * k} ${65 + 50 * k})`;
      g.beginPath();
      g.roundRect(side < 0 ? x - w : x, -over + over, w, TALL, side < 0 ? [11, 0, 0, 11] : [0, 11, 11, 0]);
      g.fill();
      g.fillStyle = '#fff';
      g.beginPath();
      g.roundRect(x + (side * w) / 2 - 1.25, TALL / 2 - 9 - 4 * k, 2.5, 18 + 8 * k, 1.25);
      g.fill();
    });
    if (head >= 0) {
      g.fillStyle = '#fff';
      g.beginPath();
      g.roundRect(head - 1, 5, 2, TALL - 10, 1);
      g.fill();
    }

    // The ruler, with as many labels as fit.
    const by = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1200].find((s) => X(s) - X(0) >= 58) ?? 1800;
    g.font = '700 11.5px Nunito, sans-serif';
    g.textBaseline = 'alphabetic';
    for (let t = 0; t <= whole; t += by) {
      const x = X(t);
      g.fillStyle = '#ffffff59';
      g.fillRect(x - 0.5, TALL + 5, 1, 4);
      const text = clock(t, 0);
      const half = g.measureText(text).width / 2;
      if (x + half > wide) break;
      g.fillStyle = '#cdc5c6';
      g.fillText(text, Math.max(0, x - half), TALL + 21);
    }
    ends[0].style.transform = `translate3d(${l - EDGE}px, 0, 0)`;
    ends[1].style.transform = `translate3d(${r}px, 0, 0)`;
    const p = Math.max(0, pop.x);
    const over = held?.what === 'end' ? r + EDGE / 2 : held?.what === 'start' ? l - EDGE / 2 : tipAt;
    tipAt = over;
    tip.style.transform = `translate3d(${over}px, 0, 0) translateX(-50%) scale(${p})`;
    tip.style.opacity = clamp(p * 2.4, 0, 1);
  }
  let tipAt = 0;

  const step = (dt) => {
    const busy = [a, b, grow, pop, ...grip].map((s) => s.step(dt)).some(Boolean);
    draw();
    return busy;
  };

  function say() {
    a.to = from;
    b.to = to;
    $('.cut-span').textContent = `${clock(from)} to ${clock(to)}`;
    $('.cut-len').textContent = lengthOf(to - from);
    [from, to].forEach((v, i) => {
      ends[i].setAttribute('aria-valuemin', i ? tenth(from + MIN) : 0);
      ends[i].setAttribute('aria-valuemax', i ? tenth(whole) : tenth(to - MIN));
      ends[i].setAttribute('aria-valuenow', tenth(v));
      ends[i].setAttribute('aria-valuetext', clock(v));
    });
    reset.toggleAttribute('data-on', from > 0 || to < whole);
    reset.disabled = !(from > 0 || to < whole);
    if (held && held.what !== 'both') tip.firstElementChild.textContent = clock(held.what === 'start' ? from : to);
    run(step);
  }
  // The very end stays exact, so an untouched song is never shortened.
  const setFrom = (v) => (from = clamp(tenth(v), 0, Math.max(0, to - MIN)));
  const setTo = (v) => (to = v >= whole - 0.05 ? whole : clamp(tenth(v), Math.min(whole, from + MIN), whole));
  function slide(v) {
    const long = to - from;
    from = clamp(tenth(v), 0, whole - long);
    to = from + long;
  }

  box.addEventListener('pointerdown', (e) => {
    if (e.button || !song) return;
    const x = e.clientX - box.getBoundingClientRect().left;
    const l = X(from);
    const r = X(to);
    const near = Math.abs(x - (l - EDGE / 2)) < Math.abs(x - (r + EDGE / 2)) ? 'start' : 'end';
    const reach = e.pointerType === 'touch' ? 20 : 11;
    const inside = x > l + reach / 2 && x < r - reach / 2;
    const what = inside && (from > 0 || to < whole) ? 'both' : near;
    held = { what, grab: what === 'both' ? T(x) - from : 0, x };
    // On a handle, keep the distance to the hand. Elsewhere the handle comes to it.
    if (what !== 'both') {
      const edge = what === 'start' ? l : r;
      const mid = edge + (what === 'start' ? -EDGE / 2 : EDGE / 2);
      held.grab = Math.abs(x - mid) <= reach ? T(x) - T(edge) : 0;
      ends[what === 'start' ? 0 : 1].focus({ preventScroll: true, focusVisible: false });
      pop.to = 1;
      if (pop.x < 0.05) tipAt = mid;
    }
    grip[0].to = what === 'end' ? 0 : 1;
    grip[1].to = what === 'start' ? 0 : 1;
    box.setPointerCapture(e.pointerId);
    box.dataset.held = what;
    move(e);
    e.preventDefault();
  });
  function move(e) {
    if (!held) return;
    const t = T(e.clientX - box.getBoundingClientRect().left) - held.grab;
    if (held.what === 'start') setFrom(t);
    else if (held.what === 'end') setTo(t);
    else slide(t);
    say();
  }
  box.addEventListener('pointermove', move);
  const drop = () => {
    if (!held) return;
    const { what } = held;
    held = null;
    delete box.dataset.held;
    grip[0].to = grip[1].to = pop.to = 0;
    run(step);
    o.onDone(what);
  };
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) box.addEventListener(t, drop);
  ends.forEach((h, i) => h.addEventListener('keydown', (e) => {
    const by = { ArrowLeft: -0.1, ArrowDown: -0.1, ArrowRight: 0.1, ArrowUp: 0.1, PageDown: -5, PageUp: 5, Home: -1e9, End: 1e9 }[e.key];
    if (!by) return;
    e.preventDefault();
    const much = by * (e.shiftKey && Math.abs(by) < 1 ? 10 : 1);
    if (i) setTo(to + much);
    else setFrom(from + much);
    say();
    clearTimeout(h.wait);
    h.wait = setTimeout(() => o.onDone(i ? 'end' : 'start'), 350);
  }));
  reset.addEventListener('click', () => {
    from = 0;
    to = whole;
    say();
    o.onDone('both');
  });
  new ResizeObserver(([r]) => {
    if (r.contentRect.width === wide) return;
    wide = r.contentRect.width;
    if (song && wide) measure();
    draw();
  }).observe(box);

  return {
    load(buffer) {
      song = buffer;
      whole = buffer.duration;
      from = 0;
      to = whole;
      a.jump(from);
      b.jump(to);
      grow.jump(0);
      grow.to = 1;
      play = -1;
      el.hidden = false;
      wide = box.clientWidth;
      measure();
      say();
    },
    /** Where the song is right now, for the white line. */
    at(t) {
      play = t;
      if (song) run(step);
    },
    get from() { return from; },
    get to() { return to; },
    get held() { return !!held; },
    get cut() { return from > 0 || to < whole; },
  };
}

/** The kept part as its own buffer. Cut edges fade for 6 ms so they don't click. */
export function slice(buffer, from, to) {
  const { sampleRate, numberOfChannels, length } = buffer;
  const a = Math.round(from * sampleRate);
  const z = Math.min(length, Math.round(to * sampleRate));
  if (a <= 0 && z >= length) return buffer;
  const out = new AudioBuffer({ length: z - a, numberOfChannels, sampleRate });
  const n = Math.min(Math.round(sampleRate * 0.006), (z - a) >> 1);
  for (let c = 0; c < numberOfChannels; c++) {
    const d = buffer.getChannelData(c).slice(a, z);
    for (let i = 0; i < n; i++) {
      if (a > 0) d[i] *= i / n;
      if (z < length) d[d.length - 1 - i] *= i / n;
    }
    out.copyToChannel(d, c);
  }
  return out;
}
