// A "mix" is one flat object of numbers. Everything (popup, page, site, tests)
// speaks this shape, so a saved preset is just a mix with a name.

const pct = (v) => `${Math.round(v)}%`;
const signed = (unit) => (v) => {
  const n = Math.round(v * 10) / 10;
  return `${n > 0 ? '+' : ''}${n}${unit}`;
};

/** Every dial, in the order the mixer shows them. */
export const PARAMS = [
  { id: 'speed', group: 'Time', label: 'Speed', min: 0.5, max: 1.5, step: 0.01, def: 1, origin: 1, fmt: (v) => `${v.toFixed(2)}x` },
  { id: 'pitch', group: 'Time', label: 'Pitch', min: -12, max: 12, step: 0.5, def: 0, origin: 0, fmt: signed(' st') },
  { id: 'reverb', group: 'Space', label: 'Reverb', min: 0, max: 100, step: 1, def: 0, fmt: pct },
  { id: 'room', group: 'Space', label: 'Room size', min: 0, max: 100, step: 1, def: 50, fmt: pct },
  { id: 'echo', group: 'Space', label: 'Echo', min: 0, max: 100, step: 1, def: 0, fmt: pct },
  { id: 'orbit', group: 'Space', label: '8D orbit', min: 0, max: 100, step: 1, def: 0, fmt: pct },
  { id: 'width', group: 'Space', label: 'Width', min: 0, max: 100, step: 1, def: 0, fmt: pct },
  { id: 'bass', group: 'Tone', label: 'Bass', min: -12, max: 12, step: 0.5, def: 0, origin: 0, fmt: signed(' dB') },
  { id: 'treble', group: 'Tone', label: 'Treble', min: -12, max: 12, step: 0.5, def: 0, origin: 0, fmt: signed(' dB') },
  { id: 'muffle', group: 'Tone', label: 'Muffle', min: 0, max: 100, step: 1, def: 0, fmt: pct },
  { id: 'drive', group: 'Tone', label: 'Drive', min: 0, max: 100, step: 1, def: 0, fmt: pct },
  { id: 'vocals', group: 'Tone', label: 'Vocal cut', min: 0, max: 100, step: 1, def: 0, fmt: pct },
  { id: 'wobble', group: 'Texture', label: 'Tape wobble', min: 0, max: 100, step: 1, def: 0, fmt: pct },
  { id: 'crackle', group: 'Texture', label: 'Vinyl crackle', min: 0, max: 100, step: 1, def: 0, fmt: pct },
  { id: 'tremolo', group: 'Texture', label: 'Tremolo', min: 0, max: 100, step: 1, def: 0, fmt: pct },
  { id: 'volume', group: 'Output', label: 'Volume', min: 0, max: 200, step: 1, def: 100, origin: 100, fmt: pct },
];

export const PARAM = Object.fromEntries(PARAMS.map((p) => [p.id, p]));

/** `keep` holds the original key while the speed changes. */
export const NEUTRAL = Object.freeze({
  ...Object.fromEntries(PARAMS.map((p) => [p.id, p.def])),
  keep: false,
});

const preset = (id, name, icon, hint, mix) => ({ id, name, icon, hint, mix: { ...NEUTRAL, ...mix } });

export const PRESETS = [
  preset('slowed', 'Slowed', 'moon', 'Slowed + reverb, the classic', { speed: 0.82, reverb: 36, room: 56, bass: 3 }),
  preset('deep', 'Super slowed', 'zzz', 'Half asleep, in a huge room', { speed: 0.7, reverb: 48, room: 74, bass: 4, treble: -2, muffle: 10 }),
  preset('daycore', 'Daycore', 'sun-low', 'Slower and deeper, no reverb', { speed: 0.86, bass: 2 }),
  preset('nightcore', 'Nightcore', 'bolt', 'Fast, bright and high', { speed: 1.28, treble: 2, reverb: 6, room: 30 }),
  preset('spedup', 'Sped up', 'player-track-next', 'A lighter push than nightcore', { speed: 1.15 }),
  preset('orbit', '8D', 'headphones', 'Circles your head. Wear headphones', { orbit: 88, reverb: 20, room: 48, width: 20 }),
  preset('muffled', 'Muffled', 'door', 'The party next door', { muffle: 74, bass: 4, reverb: 14, room: 28 }),
  preset('bass', 'Bass boost', 'device-speaker', 'Low end first', { bass: 9, drive: 8 }),
  preset('lofi', 'Lo-fi', 'vinyl', 'Worn tape, dusty record', { speed: 0.93, muffle: 32, wobble: 38, crackle: 42, drive: 14, treble: -2 }),
  preset('vapor', 'Vaporwave', 'sunset-2', 'An empty mall, 1994', { speed: 0.76, reverb: 32, room: 66, echo: 20, wobble: 24, width: 30 }),
  preset('underwater', 'Underwater', 'ripple', 'Heard from below the surface', { speed: 0.92, muffle: 86, wobble: 52, reverb: 42, room: 62 }),
  preset('karaoke', 'Karaoke', 'microphone-2', 'Pulls the centre vocal down', { vocals: 100 }),
];

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Any untrusted object in, a complete and in-range mix out. */
export function cleanMix(raw) {
  const out = { ...NEUTRAL };
  if (raw && typeof raw === 'object') {
    for (const p of PARAMS) {
      const v = Number(raw[p.id]);
      if (raw[p.id] != null && Number.isFinite(v)) out[p.id] = clamp(v, p.min, p.max);
    }
    out.keep = raw.keep === true;
  }
  return out;
}

export const sameMix = (a, b) => a.keep === b.keep && PARAMS.every((p) => Math.abs(a[p.id] - b[p.id]) < 1e-6);

/** Room size and a lone "keep key" change nothing you can hear by themselves. */
export function needsGraph(m) {
  return PARAMS.some((p) => p.id !== 'speed' && p.id !== 'room' && Math.abs(m[p.id] - p.def) > 1e-6);
}

export const isNeutral = (m) => !needsGraph(m) && Math.abs(m.speed - 1) < 1e-6;
