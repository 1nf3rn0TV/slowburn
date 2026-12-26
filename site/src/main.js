import { createGraph, render } from '../../src/core/engine.js';
import { NEUTRAL, PRESETS, needsGraph, sameMix } from '../../src/core/mix.js';
import { createPanel } from '../../src/core/panel.js';
import { marker } from '../../src/core/glide.js';
import { wav } from '../../src/core/wav.js';
import { backdrop } from './backdrop.js';

const root = document.documentElement.dataset.root;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

// Which browser is this? Point the main button at the right file.
const ua = navigator.userAgent;
const mine = /firefox/i.test(ua) ? 'firefox' : /edg\//i.test(ua) ? 'edge' : 'chrome';
const label = { chrome: 'Chrome', edge: 'Edge', firefox: 'Firefox' }[mine];
for (const a of $$('[data-get]')) {
  a.href = $(`[data-link-${mine}]`)?.getAttribute(`data-link-${mine}`) ?? a.href;
  $('[data-name]', a).textContent = label;
}
$(`[data-browser=${mine}]`)?.setAttribute('data-mine', '');

// Sections rise in once, as they are reached.
const seen = new IntersectionObserver((es) => es.forEach((e) => {
  if (!e.isIntersecting) return;
  e.target.dataset.in = '';
  seen.unobserve(e.target);
}), { rootMargin: '0px 0px -12% 0px' });
$$('.rise').forEach((e) => seen.observe(e));

// The nav's pill rests on the page you are on and leans to the one you point at.
const links = $('.nav-links');
if (links) {
  const pill = marker(links, $('.nav-pill'));
  const home = $('[aria-current]', links);
  let back = 0;
  const rest = () => pill.go(home);
  document.fonts.ready.then(rest);
  addEventListener('resize', rest);
  links.addEventListener('pointerover', (e) => {
    const a = e.target.closest('a');
    if (!a) return;
    clearTimeout(back);
    pill.go(a);
  });
  links.addEventListener('pointerleave', () => (back = setTimeout(rest, 240)));
}

// Shortcut keys on the page go down when the real ones do.
const caps = { AltLeft: 'alt', AltRight: 'alt', ShiftLeft: 'shift', ShiftRight: 'shift', KeyS: 's', KeyP: 'p', Comma: 'comma', Period: 'period' };
for (const type of ['keydown', 'keyup']) addEventListener(type, (e) => {
  const k = caps[e.code];
  if (k) $$(`[data-cap=${k}]`).forEach((c) => c.toggleAttribute('data-down', type === 'keydown'));
});
addEventListener('blur', () => $$('[data-down]').forEach((c) => c.removeAttribute('data-down')));

for (const b of $$('[data-copy]')) b.addEventListener('click', async () => {
  await navigator.clipboard.writeText(b.dataset.copy);
  b.dataset.done = '';
  setTimeout(() => delete b.dataset.done, 1600);
});

let sky = null;
const lift = async () => {
  sky = await backdrop($('.sky'));
  demoSpeed();
};
// A phone gets the page first and the smoke once it has settled.
const idle = () => ('requestIdleCallback' in window ? requestIdleCallback(lift, { timeout: 1200 }) : setTimeout(lift, 300));
let demoSpeed = () => {};
if (matchMedia('(pointer: coarse)').matches) addEventListener('load', () => setTimeout(idle, 2500));
else idle();

// The demo: the extension's own panel and engine on a song that plays here.
const host = $('#demo');
if (host) demo(host);

function demo(el) {
  const maker = el.dataset.demo === 'maker';
  const audio = new Audio();
  audio.loop = !maker;
  audio.preload = 'none';
  let song = maker ? null : { title: 'Pilot Light', artist: 'The demo song, made for this page', art: `${root}cover.svg`, src: `${root}pilot-light.m4a` };
  if (song) audio.src = song.src;
  let ctx, graph, ear, bins;
  const start = PRESETS.find((p) => p.id === el.dataset.preset);
  const keep = (k, v) => { try { v === undefined || localStorage.setItem(k, JSON.stringify(v)); return JSON.parse(localStorage.getItem(k)); } catch { return null; } };

  const panel = createPanel(el, {
    on: !!start,
    mix: start?.mix ?? NEUTRAL,
    saved: (keep('slowburn:mixes') ?? []).filter((x) => x?.name && x.mix),
    onSaved: (list) => keep('slowburn:mixes', list),
    onChange: () => {
      apply();
      show();
      if (song && audio.paused && panel.on) play();
    },
    onDo(what, to) {
      if (what === 'toggle') audio.paused ? play() : audio.pause();
      else if (what === 'seek') audio.currentTime = to;
    },
  });

  function apply() {
    const { mix, on } = panel;
    audio.playbackRate = on ? mix.speed : 1;
    audio.preservesPitch = on ? mix.keep : true;
    graph?.apply(mix, on);
    sky?.speed(on ? mix.speed : 1);
  }
  demoSpeed = () => sky?.speed(panel.on ? panel.mix.speed : 1);
  async function play() {
    if (!ctx) {
      ctx = new AudioContext();
      graph = createGraph(ctx);
      ear = ctx.createAnalyser();
      ear.fftSize = 512;
      ear.smoothingTimeConstant = 0.6;
      bins = new Uint8Array(ear.frequencyBinCount);
      ctx.createMediaElementSource(audio).connect(graph.input);
      graph.output.connect(ctx.destination);
      graph.output.connect(ear);
    }
    ctx.resume();
    await audio.play().catch(() => {});
    apply();
  }
  function now() {
    panel.now(song && { ...song, playing: !audio.paused, time: audio.currentTime, length: audio.duration || song.length || 36.9, effects: 'full' }, 'Drop a song to start');
  }
  for (const e of ['play', 'pause', 'loadedmetadata', 'seeked', 'ended']) audio.addEventListener(e, () => { now(); graph?.setPlaying(!audio.paused); if (audio.paused) sky?.loud(0); else watch(); });
  setInterval(() => audio.paused || now(), 500);

  let watching = false;
  function watch() {
    if (watching) return;
    watching = true;
    let skip = 0;
    const look = () => {
      if (audio.paused) return void (watching = false);
      if (++skip % 3 === 0) {
        ear.getByteFrequencyData(bins);
        const l = [[1, 3], [3, 7], [7, 18], [18, 48], [48, 120]].map(([a, b]) => bins.subarray(a, b).reduce((s, v) => s + v, 0) / (b - a) / 255);
        panel.levels(l);
        sky?.loud(l[0]);
      }
      requestAnimationFrame(look);
    };
    look();
  }
  now();

  // The wall of sounds shares the demo's state.
  const list = $('.sounds-list');
  const rows = $$('[data-sound]');
  const lit = list && marker(list, $('.sounds-pick'));
  function show() {
    if (!list?.checkVisibility({ contentVisibilityAuto: true })) return;
    const { mix, on } = panel;
    const cur = on ? PRESETS.find((p) => sameMix(p.mix, mix)) : null;
    const id = cur?.id ?? (on && needsGraph(mix) ? null : 'original');
    if (!id) return lit.go(null);
    rows.forEach((r) => r.setAttribute('aria-pressed', r.dataset.sound === id));
    lit.go(rows.find((r) => r.dataset.sound === id));
    look(id);
  }
  let front = 0;
  let showing = 'original';
  const frames = $$('.spec img');
  function look(id) {
    if (id === showing) return;
    showing = id;
    const next = frames[front ^ 1];
    next.src = `${root}spectra/${id}.webp`;
    next.decode().catch(() => {}).then(() => {
      if (showing !== id) return;
      next.dataset.lit = '';
      delete frames[front].dataset.lit;
      front ^= 1;
      $('.spec figcaption b').textContent = rows.find((r) => r.dataset.sound === id).dataset.title;
    });
  }
  rows.forEach((r) => r.addEventListener('click', () => {
    const p = PRESETS.find((x) => x.id === r.dataset.sound);
    if (p) panel.pick(p.id);
    else {
      panel.set({ on: false, mix: NEUTRAL });
      apply();
      show();
    }
    if (audio.paused) play();
  }));
  // The list is measured when it is about to be seen, not while the page loads,
  // and catches up each time it comes back.
  if (list) new IntersectionObserver((es) => {
    if (es.at(-1).isIntersecting) document.fonts.ready.then(show);
  }, { rootMargin: '400px' }).observe(list);

  if (!maker) return;

  // The maker: your own file, in and out, without leaving this tab.
  const drop = $('.drop');
  const input = $('.drop input');
  const save = $('.make-save');
  const note = $('.make-note');
  let buffer = null;
  async function take(file) {
    if (!file) return;
    note.textContent = 'Reading your song...';
    try {
      buffer = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(await file.arrayBuffer());
    } catch {
      note.textContent = "That file isn't audio this browser can read. Try an mp3, m4a, wav, ogg or flac.";
      return;
    }
    if (song) URL.revokeObjectURL(song.src);
    song = { title: file.name.replace(/\.[^.]+$/, ''), artist: 'Your file. It stays on this device', art: '', src: URL.createObjectURL(file), length: buffer.duration };
    audio.src = song.src;
    drop.dataset.full = '';
    $('.drop b').textContent = 'Pick another song';
    save.disabled = false;
    note.textContent = 'Pick a sound, then download the result.';
    now();
    play();
  }
  input.addEventListener('change', () => take(input.files[0]));
  for (const e of ['dragover', 'dragleave', 'drop']) addEventListener(e, (ev) => {
    ev.preventDefault();
    drop.toggleAttribute('data-over', e === 'dragover');
    if (e === 'drop') take(ev.dataTransfer.files[0]);
  });
  save.addEventListener('click', async () => {
    if (!buffer) return;
    save.disabled = true;
    save.dataset.busy = '';
    note.textContent = 'Rendering the full song...';
    await new Promise((r) => setTimeout(r, 60));
    try {
      const { mix, on } = panel;
      const out = await render(buffer, on ? mix : NEUTRAL);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(wav(out));
      a.download = `${song.title} (${(on && PRESETS.find((p) => sameMix(p.mix, mix))?.name) || 'my mix'}).wav`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      note.textContent = `Saved as ${a.download}`;
    } catch {
      note.textContent = 'This song is too long for the memory this tab has. Try a shorter one.';
    }
    save.disabled = false;
    delete save.dataset.busy;
  });
}
