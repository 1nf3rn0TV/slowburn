// The Slowburn panel. The popup and the website mount this same file, so what
// you try on the site is what you install.

import { icon } from './icons.js';
import { field, fillWith, marker, slider, swell, tooltips } from './glide.js';
import { stars } from './stars.js';
import { NEUTRAL, PARAMS, PARAM, PRESETS, cleanMix, isNeutral, sameMix } from './mix.js';

export const MARK = `<svg class="mark" viewBox="0 0 32 32" aria-hidden="true"><path d="M20.5 5a11 11 0 1 1 0 22 14.6 14.6 0 0 0 0-22Z" fill="#5c0407"/><path d="M15.6 5a11 11 0 1 1 0 22 14.6 14.6 0 0 0 0-22Z" fill="#a80a10"/><circle cx="11.5" cy="16" r="9.5" fill="#ff2830"/></svg>`;

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** A line that says what a saved mix does: "0.82x, reverb 36%". */
export function describe(m) {
  const bits = PARAMS.filter((p) => p.id !== 'room' && Math.abs(m[p.id] - p.def) > 1e-6).map((p) => (p.id === 'speed' ? p.fmt(m.speed) : `${p.label.toLowerCase()} ${p.fmt(m[p.id])}`));
  return bits.length > 3 ? `${bits.slice(0, 3).join(', ')} and ${bits.length - 3} more` : bits.join(', ') || 'No change';
}

/**
 * @param {HTMLElement} root
 * @param {{ on?: boolean, mix?: object, saved?: {name: string, mix: object}[], rate?: Parameters<typeof stars>[0],
 *   onChange: (s: {on: boolean, mix: object}) => void, onSaved?: (list: object[]) => void, onDo?: (what: string, to?: number) => void }} o
 */
export function createPanel(root, o) {
  let on = !!o.on;
  let mix = cleanMix(o.mix);
  let saved = o.saved ?? [];
  let state = null;

  root.classList.add('sb');
  fillWith(root, `
    <div class="sb-amb" aria-hidden="true"><canvas width="64" height="64"></canvas><canvas width="64" height="64"></canvas></div>
    <header class="sb-top">
      <span class="sb-brand">${MARK}<span>slowburn</span></span>
      <button class="sw" role="switch" aria-label="Slowburn on or off"><i></i></button>
    </header>
    <div class="sb-now glass" data-empty>
      <div class="sb-art"><span class="sb-art-none">${icon('music')}</span><img alt="" hidden></div>
      <div class="sb-meta"><p class="sb-title"></p><p class="sb-sub"></p></div>
      <div class="sb-bars" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
      <div class="sb-seek"><span class="sb-t0">0:00</span><span class="sb-t1">0:00</span></div>
      <div class="sb-ctl">
        <button class="rb" data-do="prev" aria-label="Previous">${icon('player-skip-back')}</button>
        <button class="rb rb-play" data-do="toggle" aria-label="Play">${icon('player-play', 'i-play')}${icon('player-pause', 'i-pause')}</button>
        <button class="rb" data-do="next" aria-label="Next">${icon('player-skip-forward')}</button>
      </div>
    </div>
    <div class="sb-tabs glass" role="tablist"><i class="pill"></i>
      <button role="tab" data-tab="0">Presets</button><button role="tab" data-tab="1">Mixer</button><button role="tab" data-tab="2">Saved</button>
    </div>
    <div class="sb-panes"><div class="sb-rail">
      <section class="sb-pane" role="tabpanel" aria-label="Presets"><div class="grid"><i class="pick"></i></div><div class="quick"></div></section>
      <section class="sb-pane" role="tabpanel" aria-label="Mixer"><div class="scroll mixer"></div></section>
      <section class="sb-pane" role="tabpanel" aria-label="Saved"><div class="scroll saved"></div></section>
    </div></div>
    <div class="toast" role="status"><span></span><button type="button">Undo</button></div>`);
  const $ = (c) => root.querySelector(c);
  const $$ = (c) => [...root.querySelectorAll(c)];

  // Presets
  const grid = $('.grid');
  const pick = marker(grid, $('.pick'));
  const tiles = PRESETS.map((p) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tile';
    b.dataset.tip = p.hint;
    fillWith(b, `${icon(p.icon)}<span>${p.name}</span>`);
    swell(b, b.firstElementChild);
    b.addEventListener('click', () => {
      const same = on && sameMix(mix, p.mix);
      change(same ? NEUTRAL : p.mix, !same);
    });
    grid.append(b);
    return b;
  });

  // Sliders. A dial can appear twice (quick row and mixer); both stay in step.
  const dials = new Map(PARAMS.map((p) => [p.id, []]));
  const dial = (id) => {
    const p = PARAM[id];
    const s = slider({ ...p, value: mix[id], onInput: (v) => change({ ...mix, [id]: v }, true, s) });
    dials.get(id).push(s);
    return s.el;
  };
  $('.quick').append(...['speed', 'reverb', 'bass'].map(dial));

  const mixer = $('.mixer');
  for (const name of [...new Set(PARAMS.map((p) => p.group))]) {
    const g = document.createElement('div');
    g.className = 'grp glass';
    fillWith(g, `<h3>${name}</h3>`);
    g.append(...PARAMS.filter((p) => p.group === name).map((p) => dial(p.id)));
    if (name === 'Time') {
      const row = document.createElement('div');
      row.className = 'row';
      fillWith(row, '<span><b>Keep the key</b><small>Change speed without changing pitch</small></span><button class="sw sw-sm keep" role="switch" aria-label="Keep the key"><i></i></button>');
      g.append(row);
    }
    mixer.append(g);
  }
  const reset = document.createElement('button');
  reset.type = 'button';
  reset.className = 'line-btn';
  fillWith(reset, `${icon('rotate')}Reset everything`);
  reset.addEventListener('click', () => {
    const before = { on, mix };
    change(NEUTRAL, on);
    toast('Back to normal', () => change(before.mix, before.on));
  });
  mixer.append(reset);
  $('.keep').addEventListener('click', () => change({ ...mix, keep: !mix.keep }, true));

  // Saved
  const box = $('.saved');
  const name = field({ placeholder: 'Name this mix', label: 'Name for the current mix', onEnter: save });
  const saveRow = document.createElement('div');
  saveRow.className = 'save glass';
  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'save-btn';
  saveBtn.textContent = 'Save';
  saveBtn.addEventListener('click', () => save(name.input.value.trim()));
  saveRow.append(name.el, saveBtn);
  const now = document.createElement('p');
  now.className = 'save-now';
  const list = document.createElement('div');
  list.className = 'mine';
  box.append(saveRow, now, list);
  if (o.rate) box.append(stars(o.rate));

  function save(title) {
    if (isNeutral(mix)) return toast('Move a slider first, then save it');
    const used = new Set(saved.map((s) => s.name));
    let n = saved.length + 1;
    while (!title && used.has(`Mix ${n}`)) n++;
    const entry = { name: title || `Mix ${n}`, mix: { ...mix } };
    setSaved([entry, ...saved.filter((s) => s.name !== entry.name)]);
    name.input.value = '';
    name.place();
    toast(`Saved ${entry.name}`);
  }
  function setSaved(next) {
    saved = next;
    o.onSaved?.(saved);
    drawSaved();
  }
  function drawSaved() {
    list.replaceChildren(...saved.map((s) => {
      const row = document.createElement('div');
      row.className = 'mix glass';
      fillWith(row, `<button type="button" class="mix-use"><b></b><small></small></button><button type="button" class="rb mix-del">${icon('trash')}</button>`);
      row.querySelector('b').textContent = s.name;
      row.querySelector('small').textContent = describe(s.mix);
      row.toggleAttribute('data-on', on && sameMix(s.mix, mix));
      row.querySelector('.mix-use').addEventListener('click', () => change(s.mix, true));
      const del = row.querySelector('.mix-del');
      del.setAttribute('aria-label', `Delete ${s.name}`);
      del.addEventListener('click', () => {
        const before = saved;
        setSaved(saved.filter((x) => x !== s));
        toast(`Deleted ${s.name}`, () => setSaved(before));
      });
      return row;
    }));
    if (!saved.length) fillWith(list, `<div class="none">${icon('bookmark')}<p>Your own mixes live here.<br>Set some sliders, give it a name, save.</p></div>`);
  }

  // Tabs
  const tabs = $$('[role=tab]');
  const pill = marker($('.sb-tabs'), $('.pill'));
  const panes = $$('.sb-pane');
  function tab(n) {
    tabs.forEach((t, i) => {
      t.setAttribute('aria-selected', i === n);
      t.tabIndex = i === n ? 0 : -1;
    });
    panes.forEach((p, i) => (p.inert = i !== n));
    pill.go(tabs[n]);
    $('.sb-rail').style.transform = `translate3d(${(-100 * n) / 3}%, 0, 0)`;
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => tab(i));
    t.addEventListener('keydown', (e) => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!d) return;
      const n = (i + d + 3) % 3;
      tab(n);
      tabs[n].focus();
    });
  });

  // Toast
  const toastEl = $('.toast');
  let toastTimer = 0;
  let undo = null;
  function toast(text, back) {
    clearTimeout(toastTimer);
    undo = back;
    toastEl.firstElementChild.textContent = text;
    toastEl.lastElementChild.hidden = !back;
    toastEl.dataset.open = '';
    toastTimer = setTimeout(() => delete toastEl.dataset.open, back ? 4200 : 2200);
  }
  toastEl.lastElementChild.addEventListener('click', () => {
    undo?.();
    delete toastEl.dataset.open;
  });

  // Now playing
  const seek = slider({ label: 'Position in the song', min: 0, max: 1, step: 0.1, value: 0, fmt: clock, bare: true, onDone: (v) => o.onDo?.('seek', v), onInput: (v) => ($('.sb-t0').textContent = clock(v)) });
  $('.sb-t0').after(seek.el);
  for (const b of $$('[data-do]')) b.addEventListener('click', () => o.onDo?.(b.dataset.do));
  const sheets = $$('.sb-amb canvas');
  const img = $('.sb-art img');
  let art = null;
  let top = 0;
  img.addEventListener('load', () => {
    img.hidden = false;
    // The room takes the colour of the cover: one small blurred copy, drawn
    // once, that only ever turns and fades.
    top ^= 1;
    const c = sheets[top].getContext('2d');
    c.filter = 'blur(5px) saturate(1.5)';
    const s = Math.max(64 / img.naturalWidth, 64 / img.naturalHeight) * 1.25;
    c.drawImage(img, 32 - (img.naturalWidth * s) / 2, 32 - (img.naturalHeight * s) / 2, img.naturalWidth * s, img.naturalHeight * s);
    sheets[top].dataset.lit = '';
    delete sheets[top ^ 1].dataset.lit;
  });
  img.addEventListener('error', () => (img.hidden = true));

  function setNow(s, why = 'Nothing playing in this tab') {
    state = s;
    const card = $('.sb-now');
    card.toggleAttribute('data-empty', !s);
    card.toggleAttribute('data-playing', !!s?.playing);
    $('.sb-title').textContent = s ? s.title : why;
    const stuck = on && s && { speed: 'Speed only: this site blocks audio effects', waiting: 'Click the page once to start the effects' }[s.effects];
    $('.sb-sub').textContent = stuck || (s ? s.artist : 'Press play on a song, then pick a sound.');
    $('.sb-sub').toggleAttribute('data-warn', !!stuck);
    if ((s?.art ?? '') !== art) {
      art = s?.art ?? '';
      if (art) img.src = art;
      else {
        img.hidden = true;
        img.removeAttribute('src');
        for (const c of sheets) delete c.dataset.lit;
      }
    }
    $('[data-do=prev]').disabled = !s?.prev;
    $('[data-do=next]').disabled = !s?.next;
    $('.rb-play').disabled = !s;
    $('.rb-play').setAttribute('aria-label', s?.playing ? 'Pause' : 'Play');
    if (s?.length && !seek.held) {
      seek.range(0, s.length);
      seek.set(s.time);
      $('.sb-t0').textContent = clock(s.time);
    }
    $('.sb-t1').textContent = s?.length ? clock(s.length) : 'Live';
    if (!s?.playing) setLevels(null);
  }
  const bars = $$('.sb-bars i');
  function setLevels(l) {
    const card = $('.sb-now');
    card.toggleAttribute('data-heard', !!l);
    bars.forEach((b, i) => (b.style.transform = l ? `scaleY(${0.14 + 0.86 * Math.min(1, l[i] * 1.15)})` : ''));
  }

  function paint(from) {
    root.toggleAttribute('data-off', !on);
    $('.sb-top .sw').setAttribute('aria-checked', on);
    $('.keep').setAttribute('aria-checked', mix.keep);
    const n = on ? PRESETS.findIndex((p) => sameMix(p.mix, mix)) : -1;
    tiles.forEach((t, i) => t.setAttribute('aria-pressed', i === n));
    pick.go(n < 0 ? null : tiles[n]);
    let wait = 0;
    for (const [id, all] of dials) for (const s of all) if (s !== from && Math.abs(s.value - mix[id]) > 1e-9) s.set(mix[id], from ? 0 : (wait += 14));
    now.textContent = isNeutral(mix) ? 'Nothing to save yet.' : `Current mix: ${describe(mix)}`;
    [...list.children].forEach((r, i) => saved[i] && r.toggleAttribute('data-on', on && sameMix(saved[i].mix, mix)));
    if (state) setNow(state);
  }
  function change(next, turnOn = on, from) {
    mix = cleanMix(next);
    on = turnOn;
    paint(from);
    o.onChange({ on, mix });
  }
  $('.sb-top .sw').addEventListener('click', () => change(!on && isNeutral(mix) ? PRESETS[0].mix : mix, !on));

  tooltips(root);
  drawSaved();
  setNow(null);
  paint();
  tab(0);
  new ResizeObserver(() => {
    tab(tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true'));
    paint();
  }).observe(grid);

  return {
    now: setNow,
    levels: setLevels,
    /** Takes a change made elsewhere (a shortcut, another window). */
    set(s) {
      on = s.on;
      mix = cleanMix(s.mix);
      paint();
    },
    pick: (id) => change(PRESETS.find((p) => p.id === id).mix, true),
    get mix() {
      return mix;
    },
    get on() {
      return on;
    },
    toast,
  };
}
