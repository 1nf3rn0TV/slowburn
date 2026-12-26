import { createGraph, render } from '../../src/core/engine.js';
import { NEUTRAL, PRESETS, needsGraph, sameMix } from '../../src/core/mix.js';
import { createPanel } from '../../src/core/panel.js';
import { marker } from '../../src/core/glide.js';
import { stars } from '../../src/core/stars.js';
import { wav } from '../../src/core/wav.js';
import SONGS from '../songs.json';
import { backdrop } from './backdrop.js';
import { mist } from './mist.js';
import { lengthOf, slice, trim } from './trim.js';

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

const rate = JSON.parse(document.body.dataset.rate)[mine];
$('[data-stars]')?.append(stars(rate));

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
  audio.preload = 'none';
  const songs = SONGS.map((s) => ({ ...s, art: `${root}songs/${s.id}.webp`, src: `${root}songs/${s.id}.m4a`, length: 90, prev: true, next: true }));
  let song = maker ? null : songs[0];
  if (song) audio.src = song.src;
  let cut = null; // the maker's trim bar
  let ctx, graph, ear, bins;
  const start = PRESETS.find((p) => p.id === el.dataset.preset);
  const keep = (k, v) => { try { v === undefined || localStorage.setItem(k, JSON.stringify(v)); return JSON.parse(localStorage.getItem(k)); } catch { return null; } };

  const panel = createPanel(el, {
    on: !!start,
    mix: start?.mix ?? NEUTRAL,
    rate,
    saved: (keep('slowburn:mixes') ?? []).filter((x) => x?.name && x.mix),
    onSaved: (list) => keep('slowburn:mixes', list),
    onChange: () => {
      apply();
      show();
      if (song && audio.paused && panel.on) play();
    },
    onDo(what, to) {
      if (what === 'toggle') audio.paused ? play() : audio.pause();
      else if (what === 'seek') audio.currentTime = cut ? Math.min(cut.to - 0.2, Math.max(cut.from, to)) : to;
      else if (what === 'next') turn(1);
      // Like every player: back to the start first, then to the song before.
      else if (what === 'prev') audio.currentTime > 3 ? (audio.currentTime = 0) : turn(-1);
    },
  });
  function turn(by) {
    const go = !audio.paused || audio.ended;
    song = songs[(songs.indexOf(song) + by + songs.length) % songs.length];
    audio.src = song.src;
    now();
    if (go) play();
  }
  audio.addEventListener('ended', () => {
    if (!cut) return turn(1);
    audio.currentTime = cut.from;
    play();
  });
  // Around the cut, over and over, except while a handle is in the hand.
  function around() {
    if (!cut || cut.held || !song) return;
    if (audio.currentTime < cut.from - 0.25 || audio.currentTime >= cut.to - 0.01) audio.currentTime = cut.from;
  }
  audio.addEventListener('timeupdate', () => audio.paused || around());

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
    panel.now(song && { ...song, playing: !audio.paused, time: audio.currentTime, length: audio.duration || song.length, effects: 'full' }, 'Drop a song to start');
    if (song) cut?.at(audio.currentTime);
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
      if (cut) {
        around();
        cut.at(audio.currentTime);
      }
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
  // The picture on show, and the way to the next one.
  let showing = 'original';
  const frame = $('.spec');
  let veil = null; // the mist, once its shader is ready
  let asked = false;
  let near = false; // is the picture on screen?
  if (frame) new IntersectionObserver((es) => (near = es.at(-1).isIntersecting)).observe(frame);
  let rest = 0;
  function look(id) {
    if (id === showing) return;
    showing = id;
    const { title } = rows.find((r) => r.dataset.sound === id).dataset;
    const name = $('.spec-name');
    if (name.textContent !== title) {
      name.textContent = title;
      name.animate([{ opacity: 0, transform: 'translate3d(0, 12px, 0)' }, { opacity: 1, transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.22, 1, .36, 1)' });
    }
    clearTimeout(rest);
    frame.dataset.state = 'busy';
    const next = Object.assign(new Image(960, 420), { src: `${root}spectra/${id}.webp`, alt: `Spectrogram of Night Owl, ${title}` });
    next.decode().then(() => showing === id && swap(next, id), () => showing === id && settle());
  }
  function settle() {
    frame.dataset.state = 'done';
    rest = setTimeout(() => delete frame.dataset.state, 1400);
  }
  function swap(next, id) {
    const olds = $$('.spec img'); // more than one while a fade is still under way
    const old = olds.at(-1);
    const canvas = $('.spec canvas');
    if (!near && !('on' in canvas.dataset)) {
      next.dataset.lit = '';
      old.after(next);
      olds.forEach((i) => i.remove());
      return settle();
    }
    if (!veil) {
      old.after(next);
      next.getBoundingClientRect(); // so that the fade starts from nothing
      next.dataset.lit = '';
      setTimeout(() => olds.forEach((i) => i.remove()), 600);
      return settle();
    }
    veil.to(old, next, () => {
      next.dataset.lit = '';
      const before = $$('.spec img');
      before.at(-1).after(next);
      before.forEach((i) => i.remove());
      requestAnimationFrame(() => requestAnimationFrame(() => showing === id && delete canvas.dataset.on));
      if (showing === id) settle();
    });
    canvas.dataset.on = '';
  }
  // The pictures a hand is heading for are fetched on the way.
  rows.forEach((r) => r.addEventListener('pointerenter', () => (new Image().src = `${root}spectra/${r.dataset.sound}.webp`), { once: true }));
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
    if (!es.at(-1).isIntersecting) return;
    document.fonts.ready.then(show);
    // Readied while nobody waits, so the first press has nothing to prepare.
    if (asked) return;
    asked = true;
    (window.requestIdleCallback ?? setTimeout)(async () => (veil = await mist($('.spec canvas'))));
  }, { rootMargin: '400px' }).observe(list);

  if (!maker) return;

  // The maker: your own file, in and out, without leaving this tab.
  const drop = $('.drop');
  const input = $('.drop input');
  const save = $('.make-save');
  const note = $('.make-note');
  let buffer = null;
  const bar = trim($('.cut'), {
    onDone(which) {
      // Hear the edge that moved: the start from the start, the end in its last moments.
      audio.currentTime = which === 'end' ? Math.max(bar.from, bar.to - 2.5) : bar.from;
      if (audio.paused) play();
    },
  });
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
    cut = bar;
    bar.load(buffer);
    drop.dataset.full = '';
    $('.drop b').textContent = 'Pick another song';
    save.disabled = false;
    note.textContent = 'Trim it if you like, pick a sound, then download.';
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
    note.textContent = bar.cut ? `Rendering your ${lengthOf(bar.to - bar.from)} cut...` : 'Rendering the full song...';
    await new Promise((r) => setTimeout(r, 60));
    try {
      const { mix, on } = panel;
      const out = await render(slice(buffer, bar.from, bar.to), on ? mix : NEUTRAL);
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
