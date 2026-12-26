// Everything that glides. One animation loop for the whole panel, and it stops
// by itself when nothing is moving.

import { drawSlider } from './lens.js';

/** Our own fixed markup into an element, parsed inertly. Never given page text. */
export function fillWith(el, markup) {
  el.replaceChildren(...new DOMParser().parseFromString(markup, 'text/html').body.childNodes);
}

const running = new Set();
let frame = 0;
let last = 0;

function tick(t) {
  const dt = Math.min(0.034, Math.max(0.001, (t - last) / 1000));
  last = t;
  for (const fn of running) if (fn(dt) === false) running.delete(fn);
  frame = running.size ? requestAnimationFrame(tick) : 0;
}

export function run(fn) {
  running.add(fn);
  if (!frame) {
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }
}

/** A value on a spring. `step` returns true while it is still moving. */
export function spring(x = 0, stiffness = 210, damping = 21) {
  const s = {
    x,
    v: 0,
    to: x,
    step(dt) {
      for (let n = Math.ceil(dt / 0.006), h = dt / n; n > 0; n--) {
        s.v += (stiffness * (s.to - s.x) - damping * s.v) * h;
        s.x += s.v * h;
      }
      if (Math.abs(s.to - s.x) < 0.0004 && Math.abs(s.v) < 0.004) {
        s.x = s.to;
        s.v = 0;
        return false;
      }
      return true;
    },
    jump(v) {
      s.x = s.to = v;
      s.v = 0;
    },
  };
  return s;
}

const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

const sizes = [8, 4, 2].map((by) => ({ by, g: document.createElement('canvas').getContext('2d') }));

/**
 * An icon that swells under the pointer without wobbling. Browsers round lines
 * this thin by up to a quarter of a pixel, differently at every size, so a
 * growing icon jitters. Here each frame is drawn eight times too big and
 * halved three times, which leaves every edge where it belongs.
 */
export function swell(el, svg, size = 1.15) {
  const lines = [...svg.querySelectorAll('path:not([stroke=none])')].map((p) => new Path2D(p.getAttribute('d')));
  const canvas = document.createElement('canvas');
  canvas.className = 'ic';
  canvas.setAttribute('aria-hidden', 'true');
  svg.replaceWith(canvas);
  const own = canvas.getContext('2d');
  const s = spring(1, 300, 17);
  const paint = () => {
    const n = canvas.width;
    if (!n) return;
    let from = null;
    for (const { by, g } of [...sizes, { by: 1, g: own }]) {
      const m = n * by;
      if (g !== own) g.canvas.width = g.canvas.height = m; // also wipes it
      else g.clearRect(0, 0, m, m);
      if (from) g.drawImage(from, 0, 0, m, m);
      else {
        const k = (m / 26) * (20 / 24) * s.x; // 26 px of canvas round a 20 px icon
        g.setTransform(k, 0, 0, k, m / 2 - 12 * k, m / 2 - 12 * k);
        g.strokeStyle = '#fff';
        g.lineWidth = 2;
        g.lineCap = 'round';
        g.lineJoin = 'round';
        for (const l of lines) g.stroke(l);
      }
      from = g.canvas;
    }
  };
  const step = (dt) => {
    const busy = s.step(dt);
    paint();
    return busy;
  };
  const go = (to) => {
    s.to = to;
    run(step);
  };
  el.addEventListener('pointerenter', () => go(size));
  el.addEventListener('pointerleave', () => go(1));
  new ResizeObserver(([r]) => {
    canvas.width = canvas.height = Math.round(r.contentRect.width * devicePixelRatio);
    paint();
  }).observe(canvas, { box: 'device-pixel-content-box' });
}

const SPILL = 24; // room round the track for a held or stretched knob
const GIVE = 16; // how far, in px, a track stretches past its end
const AHEAD = 0.032; // seconds of pointer travel the knob runs ahead of the hand

/**
 * The slider. The value follows the hand at once; what you see chases it with a
 * lerp aimed slightly ahead of the pointer, lands on a spring, and gives a
 * little past either end. The knob is clear glass; held, it grows and lights
 * up, and a bubble with the value pops out.
 *
 * @param {{ label: string, min: number, max: number, step: number, def?: number, origin?: number,
 *   value?: number, fmt: (v: number) => string, bare?: boolean, onInput?: (v: number) => void, onDone?: (v: number) => void }} o
 */
export function slider(o) {
  const el = document.createElement('div');
  el.className = `sl${o.bare ? ' sl-bare' : ''}`;
  fillWith(el, `${o.bare ? '' : '<div class="sl-head"><span class="sl-label"></span><span class="sl-value"></span></div>'}
    <div class="sl-hit" role="slider" tabindex="0"><canvas class="sl-ink" aria-hidden="true"></canvas><div class="sl-tip" aria-hidden="true"><b></b></div></div>`);
  const $ = (c) => el.querySelector(c);
  const hit = $('.sl-hit');
  const canvas = $('.sl-ink');
  const ink = canvas.getContext('2d');
  const KNOB = o.bare ? 22 : 30;
  const TALL = o.bare ? 14 : 20;
  const BAR = o.bare ? 4 : 8;
  const tip = $('.sl-tip');
  const tipText = $('.sl-tip b');
  const shown = $('.sl-value');
  if (!o.bare) $('.sl-label').textContent = o.label;
  hit.setAttribute('aria-label', o.label);
  hit.setAttribute('aria-valuemin', o.min);
  hit.setAttribute('aria-valuemax', o.max);

  let { min, max } = o;
  const toX = (v) => (max > min ? (v - min) / (max - min) : 0);
  const snap = (v) => clamp(Math.round((v - min) / o.step) * o.step + min, min, max);
  const tidy = (v) => Math.round(v * 1000) / 1000;

  let value = o.value ?? o.def ?? min;
  let width = 0;
  let height = 0;
  let held = false;
  let rect = null;
  let aim = toX(value);
  let speed = 0;
  let lastX = 0;
  let lastT = 0;
  let popAt = 0;
  let closing = 0;
  const pos = spring(aim, 190, 21);
  const grab = spring(0, 420, 24);
  const pop = spring(0, 460, 21);
  const tilt = spring(0, 260, 17);
  const give = spring(0, 300, 20);

  const label = () => {
    const text = o.fmt(value);
    if (shown) shown.textContent = text;
    tipText.textContent = text;
    hit.setAttribute('aria-valuenow', tidy(value));
    hit.setAttribute('aria-valuetext', text);
    el.toggleAttribute('data-moved', o.def != null && Math.abs(value - o.def) > 1e-6);
  };

  function draw() {
    if (!width) return;
    const dpr = Math.min(3, devicePixelRatio || 1);
    const W = Math.round((width + SPILL * 2) * dpr);
    const H = Math.round((height + SPILL * 2) * dpr);
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
    }
    const x = clamp(pos.x, -0.02, 1.02);
    const at = KNOB / 2 + x * (width - KNOB);
    const zero = o.origin == null ? 0 : KNOB / 2 + toX(o.origin) * (width - KNOB);
    const pull = give.x;
    const hold = clamp(grab.x, 0, 1.2);
    const rush = clamp(Math.abs(pos.v) * 0.045, 0, 0.2);
    const big = 1 + 0.36 * grab.x;
    const knob = at + pull;
    // The fill ends under the knob, but an empty slider has none: over the first
    // tenth it catches up from the very edge.
    const end = knob - (KNOB / 2) * (1 - clamp(x * 10));
    drawSlider(ink, dpr, {
      mid: SPILL + height / 2,
      x0: SPILL + Math.min(0, pull),
      x1: SPILL + width + Math.max(0, pull),
      bar: BAR * (1 + 0.5 * grab.x) * (1 - (Math.abs(pull) / GIVE) * 0.24),
      from: SPILL + (o.origin == null ? Math.min(0, pull) : Math.min(knob, zero)),
      to: SPILL + (o.origin == null ? end : Math.max(knob, zero)),
      white: !!o.bare,
      at: SPILL + knob,
      w: (KNOB / 2) * big * (1 + rush),
      h: (TALL / 2) * big * (1 - rush * 0.7),
      hold,
    });
    const p = Math.max(0, pop.x);
    tip.style.transform = `translate3d(${knob}px, 0, 0) translateX(-50%) rotate(${tilt.x}deg) scale(${p * (1 + rush)}, ${p * (1 - rush * 0.5)})`;
    tip.style.opacity = clamp(p * 2.4 - 0.3);
  }

  function step(dt) {
    let busy = false;
    if (held) {
      speed *= Math.exp(-dt * 14);
      const target = clamp(aim + clamp(speed * AHEAD, -0.05, 0.05));
      const before = pos.x;
      pos.x += (target - pos.x) * (1 - Math.exp(-dt * 26));
      pos.v = (pos.x - before) / dt;
      pos.to = aim;
      busy = true;
    } else busy = pos.step(dt) || busy;
    tilt.to = clamp(-pos.v * 9, -22, 22);
    busy = grab.step(dt) || busy;
    busy = pop.step(dt) || busy;
    busy = tilt.step(dt) || busy;
    busy = give.step(dt) || busy;
    draw();
    return busy;
  }
  const wake = () => run(step);

  function bubble(open) {
    clearTimeout(closing);
    if (open) {
      if (!pop.to) popAt = performance.now();
      pop.to = 1;
      wake();
    } else {
      // It lives long enough to be read, however short the touch was.
      closing = setTimeout(() => {
        pop.to = 0;
        wake();
      }, Math.max(180, 620 - (performance.now() - popAt)));
    }
  }

  function put(v, tell = true) {
    const next = tidy(snap(v));
    if (next === value) return;
    value = next;
    label();
    if (tell) o.onInput?.(value);
  }

  function follow(e) {
    const inner = rect.width - KNOB;
    const raw = (e.clientX - rect.left - KNOB / 2) / inner;
    const now = e.timeStamp;
    if (now > lastT) speed = speed * 0.5 + ((raw - lastX) / ((now - lastT) / 1000)) * 0.5;
    lastX = raw;
    lastT = now;
    aim = clamp(raw);
    const over = (raw - aim) * inner;
    give.to = Math.sign(over) * GIVE * (1 - Math.exp(-Math.abs(over) / 70));
    if (o.def != null) {
      const home = toX(o.def);
      if (Math.abs(aim - home) * inner < 5) aim = home; // a soft notch at the default
    }
    put(min + aim * (max - min));
    wake();
  }

  hit.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    hit.setPointerCapture(e.pointerId);
    rect = hit.getBoundingClientRect();
    held = true;
    speed = 0;
    lastX = (e.clientX - rect.left - KNOB / 2) / (rect.width - KNOB);
    lastT = e.timeStamp;
    grab.to = 1;
    el.dataset.held = '';
    bubble(true);
    follow(e);
  });
  hit.addEventListener('pointermove', (e) => held && follow(e));
  const drop = () => {
    if (!held) return;
    held = false;
    delete el.dataset.held;
    grab.to = 0;
    give.to = 0;
    pos.to = toX(value);
    pos.v = clamp(pos.v, -2.5, 2.5);
    bubble(false);
    wake();
    o.onDone?.(value);
  };
  hit.addEventListener('pointerup', drop);
  hit.addEventListener('pointercancel', drop);
  hit.addEventListener('dblclick', () => {
    if (o.def == null) return;
    put(o.def);
    pos.to = toX(value);
    wake();
    o.onDone?.(value);
  });
  hit.addEventListener('keydown', (e) => {
    const big = (max - min) / 10;
    const by = { ArrowRight: o.step, ArrowUp: o.step, ArrowLeft: -o.step, ArrowDown: -o.step, PageUp: big, PageDown: -big }[e.key];
    const to = e.key === 'Home' ? min : e.key === 'End' ? max : by == null ? null : value + by * (e.shiftKey ? 5 : 1);
    if (to == null) return;
    e.preventDefault();
    put(to);
    pos.to = toX(value);
    bubble(true);
    bubble(false);
    o.onDone?.(value);
  });

  new ResizeObserver(([r]) => {
    ({ width, height } = r.contentRect);
    draw();
  }).observe(hit);
  label();

  return {
    el,
    get value() {
      return value;
    },
    get held() {
      return held;
    },
    /** Glides to a new value without calling back. */
    set(v, wait = 0) {
      if (held) return;
      value = tidy(snap(v));
      label();
      const go = () => {
        if (held) return;
        pos.to = toX(value);
        wake();
      };
      wait ? setTimeout(go, wait) : go();
    },
    range(lo, hi) {
      if (lo === min && hi === max) return;
      min = lo;
      max = hi;
      hit.setAttribute('aria-valuemax', hi);
      pos.jump(toX(value));
      draw();
    },
  };
}

/**
 * One marker that travels between items, stretching along the way. There is
 * never a second one fading in somewhere else.
 */
export function marker(box, el) {
  const x = spring(0, 260, 23);
  const y = spring(0, 260, 23);
  const w = spring(0, 260, 26);
  const h = spring(0, 260, 26);
  const see = spring(0, 220, 26);
  let placed = false;
  const draw = () => {
    const rx = clamp(Math.abs(x.v) / 5200, 0, 0.16);
    const ry = clamp(Math.abs(y.v) / 5200, 0, 0.16);
    el.style.width = `${Math.max(0, w.x)}px`;
    el.style.height = `${Math.max(0, h.x)}px`;
    el.style.transform = `translate3d(${x.x}px, ${y.x}px, 0) scale(${1 + rx - ry * 0.6}, ${1 + ry - rx * 0.6})`;
    el.style.opacity = clamp(see.x);
  };
  const step = (dt) => {
    const busy = [x, y, w, h, see].map((s) => s.step(dt)).some(Boolean);
    draw();
    return busy;
  };
  return {
    /** Moves to an item, or fades out with `null`. */
    go(item) {
      see.to = item ? 1 : 0;
      if (item) {
        const to = { x: item.offsetLeft, y: item.offsetTop, w: item.offsetWidth, h: item.offsetHeight };
        if (!to.w) return;
        x.to = to.x;
        y.to = to.y;
        w.to = to.w;
        h.to = to.h;
        if (!placed || see.x < 0.02) {
          x.jump(to.x);
          y.jump(to.y);
          w.jump(to.w);
          h.jump(to.h);
          placed = true;
        }
      } else placed = false;
      run(step);
    },
  };
}

/**
 * One tooltip for a whole box. It pops, glides from item to item, leans into
 * the turn, and stays long enough that brushing past never makes it flicker.
 */
export function tooltips(box, attr = 'data-tip') {
  const el = document.createElement('div');
  el.className = 'tipb';
  el.setAttribute('aria-hidden', 'true');
  fillWith(el, '<span></span><i></i>');
  box.append(el);
  const text = el.firstChild;
  const tail = el.lastChild;
  const x = spring(0, 240, 22);
  const y = spring(0, 240, 22);
  const pop = spring(0, 420, 20);
  const lean = spring(0, 260, 16);
  let over = null;
  let timer = 0;
  let since = 0;
  const step = (dt) => {
    lean.to = clamp(x.v * 0.016, -14, 14);
    const busy = [x, y, pop, lean].map((s) => s.step(dt)).some(Boolean);
    const p = Math.max(0, pop.x);
    el.style.transform = `translate3d(${x.x}px, ${y.x}px, 0) translate(-50%, -100%) rotate(${lean.x}deg) scale(${p})`;
    el.style.opacity = clamp(p * 2.2 - 0.2);
    return busy;
  };
  const show = (item) => {
    text.textContent = item.getAttribute(attr);
    const b = box.getBoundingClientRect();
    const r = item.getBoundingClientRect();
    const half = el.offsetWidth / 2 + 8;
    const mid = r.left - b.left + r.width / 2;
    const at = clamp(mid, half, Math.max(half, b.width - half));
    const tx = clamp(mid - at, -half + 24, half - 24);
    tail.style.transform = `translateX(${tx}px) rotate(45deg)`;
    x.to = at;
    y.to = r.top - b.top - 9;
    if (pop.x < 0.05) {
      x.jump(x.to);
      y.jump(y.to);
    }
    if (!pop.to) since = performance.now();
    pop.to = 1;
    run(step);
  };
  const hide = () => {
    pop.to = 0;
    run(step);
  };
  box.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    const item = e.target.closest?.(`[${attr}]`);
    if (item === over) return;
    over = item;
    clearTimeout(timer);
    if (item) timer = setTimeout(() => show(item), pop.to ? 70 : 260);
    else if (pop.to) timer = setTimeout(hide, Math.max(160, 520 - (performance.now() - since)));
  });
  box.addEventListener('pointerleave', () => {
    over = null;
    clearTimeout(timer);
    if (pop.to) timer = setTimeout(hide, Math.max(160, 520 - (performance.now() - since)));
  });
  box.addEventListener('pointerdown', () => {
    clearTimeout(timer);
    hide();
  }, true);
}

/** A text field whose caret slides to where it is going. It blinks only at rest. */
export function field({ placeholder, label, max = 24, onEnter }) {
  const el = document.createElement('label');
  el.className = 'fld';
  fillWith(el, '<input type="text" spellcheck="false" autocomplete="off"><i class="fld-caret"></i><span class="fld-size" aria-hidden="true"></span>');
  const [input, caret, size] = el.children;
  input.placeholder = placeholder;
  input.maxLength = max;
  input.setAttribute('aria-label', label);
  const x = spring(0, 420, 38);
  const step = (dt) => {
    const busy = x.step(dt);
    caret.style.transform = `translate3d(${x.x}px, 0, 0)`;
    caret.toggleAttribute('data-rest', !busy);
    return busy;
  };
  const place = () => {
    size.textContent = input.value.slice(0, input.selectionDirection === 'backward' ? input.selectionStart : input.selectionEnd);
    x.to = Math.min(size.offsetWidth - input.scrollLeft, input.clientWidth);
    run(step);
  };
  for (const e of ['input', 'keydown', 'keyup', 'pointerdown', 'pointerup', 'focus', 'select', 'scroll']) input.addEventListener(e, () => requestAnimationFrame(place));
  input.addEventListener('keydown', (e) => e.key === 'Enter' && onEnter?.(input.value.trim()));
  return { el, input, place };
}
