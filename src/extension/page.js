// Runs inside the page itself (world: MAIN), because players such as Spotify's
// and SoundCloud's never put their <audio> in the document. It finds whatever
// is playing, sets its speed, and routes it through the engine when a mix needs
// more than speed. It talks to bridge.js with plain strings over DOM events and
// holds no extension privileges.

import { createGraph } from '../core/engine.js';
import { NEUTRAL, cleanMix, needsGraph } from '../core/mix.js';

const FLAG = Symbol.for('slowburn');
if (!window[FLAG]) {
  Object.defineProperty(window, FLAG, { value: true });
  start();
}

function start() {
  const Media = HTMLMediaElement.prototype;
  const rateProp = Object.getOwnPropertyDescriptor(Media, 'playbackRate');
  const nativePlay = Media.play;
  const Ctx = window.AudioContext;
  const nativeTap = Ctx?.prototype.createMediaElementSource;

  const decks = new WeakMap();
  const live = new Set();
  const skip = {};
  let mix = NEUTRAL;
  let on = false;
  let ctx = null;

  const crossSite = (el) => {
    const src = el.currentSrc || el.src;
    if (!src || el.srcObject || /^(blob|data|mediasource):/.test(src)) return false;
    try {
      return new URL(src, location.href).origin !== location.origin;
    } catch {
      return false;
    }
  };

  class Deck {
    constructor(el) {
      this.el = el;
      this.pageRate = rateProp.get.call(el);
      this.held = false;
      this.graph = null;
      this.effects = 'off';
      this.probe = null;
      const again = () => this.sync();
      for (const e of ['play', 'playing', 'pause', 'ended', 'volumechange', 'loadedmetadata']) el.addEventListener(e, again);
      el.addEventListener('emptied', () => {
        this.pageRate = el.defaultPlaybackRate;
        this.probe = null;
        this.sync();
      });
      el.addEventListener('ratechange', () => this.held && this.rate());
    }

    get audible() {
      return !this.el.muted && this.el.volume > 0;
    }

    get playing() {
      return !this.el.paused && !this.el.ended;
    }

    /** The site keeps its own speed menu: what it sets is multiplied by ours. */
    rate() {
      const want = Math.min(16, Math.max(0.0625, this.pageRate * mix.speed));
      if (Math.abs(rateProp.get.call(this.el) - want) > 1e-4) rateProp.set.call(this.el, want);
      if (this.el.preservesPitch !== mix.keep) this.el.preservesPitch = mix.keep;
    }

    hold() {
      if (this.held) return;
      this.held = true;
      this.pageRate = rateProp.get.call(this.el);
      Object.defineProperty(this.el, 'playbackRate', {
        configurable: true,
        enumerable: true,
        get: () => this.pageRate,
        set: (v) => {
          this.pageRate = Number(v);
          this.rate();
        },
      });
    }

    release() {
      if (!this.held) return;
      this.held = false;
      delete this.el.playbackRate;
      rateProp.set.call(this.el, this.pageRate);
      this.el.preservesPitch = true;
    }

    sync() {
      if (this.playing) live.add(this);
      const active = on && this.audible;
      if (active && Math.abs(mix.speed - 1) > 1e-6) {
        this.hold();
        this.rate();
      } else this.release();

      if (this.graph) {
        this.graph.apply(mix, active);
        this.graph.setPlaying(this.playing);
        this.effects = 'full';
      } else if (active && needsGraph(mix) && this.playing) this.wire();
    }

    async wire() {
      if (this.wiring || !nativeTap) return;
      this.wiring = true;
      try {
        if (crossSite(this.el) && !this.el.crossOrigin && !(await this.unlock())) {
          this.effects = 'speed';
          return;
        }
        ctx ??= new Ctx();
        if (ctx.state !== 'running') {
          // Hooking up a sleeping context would mute the song, so wait for it.
          this.effects = 'waiting';
          await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 400))]).catch(() => {});
          if (ctx.state !== 'running') return void wakeLater();
        }
        if (this.graph) return;
        const source = nativeTap.call(ctx, this.el);
        this.graph = createGraph(ctx);
        source.connect(this.graph.input);
        this.graph.output.connect(ctx.destination);
        this.effects = 'full';
        this.sync();
      } catch {
        this.effects = 'speed';
      } finally {
        this.wiring = false;
      }
    }

    /**
     * A file from another domain plays as silence through Web Audio unless its
     * server allows it. Ask first; if it does, reload it with permission.
     */
    unlock() {
      const { el } = this;
      const src = el.currentSrc || el.src;
      if (this.probe?.src === src) return this.probe.done;
      const done = (async () => {
        try {
          const r = await fetch(src, { headers: { Range: 'bytes=0-1' }, credentials: 'omit' });
          r.body?.cancel();
          if (!r.ok) return false;
        } catch {
          return false;
        }
        if ((el.currentSrc || el.src) !== src) return false;
        const at = el.currentTime;
        el.crossOrigin = 'anonymous';
        el.src = src;
        el.currentTime = at;
        await nativePlay.call(el).catch(() => {});
        return true;
      })();
      this.probe = { src, done };
      return done;
    }
  }

  function wakeLater() {
    const go = () => {
      for (const e of ['pointerdown', 'keydown']) removeEventListener(e, go, true);
      ctx.resume().then(syncAll);
    };
    for (const e of ['pointerdown', 'keydown']) addEventListener(e, go, true);
  }

  function track(el) {
    if (!(el instanceof HTMLMediaElement)) return null;
    let d = decks.get(el);
    if (!d) decks.set(el, (d = new Deck(el)));
    return d;
  }

  function syncAll() {
    for (const el of document.querySelectorAll('video, audio')) track(el);
    for (const d of live) d.sync();
  }

  // Players that live outside the document still have to call play().
  Media.play = function play(...args) {
    track(this);
    return nativePlay.apply(this, args);
  };
  document.addEventListener('play', (e) => track(e.target)?.sync(), true);

  // A site with its own visualiser wants to tap the same element, and only one
  // tap is allowed. Slide the engine in between so both keep working.
  if (nativeTap) {
    Ctx.prototype.createMediaElementSource = function createMediaElementSource(el) {
      const d = track(el);
      if (d?.graph && !d.shared) {
        const relay = ctx.createMediaStreamDestination();
        d.graph.output.disconnect();
        d.graph.output.connect(relay);
        d.shared = true;
        return this.createMediaStreamSource(relay.stream);
      }
      const node = nativeTap.call(this, el);
      if (d) {
        const graph = createGraph(this);
        AudioNode.prototype.connect.call(node, graph.input);
        node.connect = (...a) => graph.output.connect(...a);
        node.disconnect = (...a) => graph.output.disconnect(...a);
        d.graph = graph;
        d.shared = true;
        d.sync();
      }
      return node;
    };
  }

  // Next and previous, for the popup, are whatever the site gave the media keys.
  const session = window.MediaSession?.prototype;
  const nativeHandler = session?.setActionHandler;
  if (nativeHandler) {
    session.setActionHandler = function setActionHandler(action, fn) {
      if (action === 'nexttrack' || action === 'previoustrack') skip[action] = fn;
      return nativeHandler.call(this, action, fn);
    };
  }

  function current() {
    let best = null;
    for (const d of live) {
      if (!d.el.isConnected && !d.playing && live.size > 1 && d.el.ended) live.delete(d);
      else if (d.audible && (!best || (d.playing && !best.playing) || (d.playing === best.playing && d.el.duration > best.el.duration))) best = d;
    }
    return best;
  }

  function report() {
    const d = current();
    if (!d) return null;
    const meta = navigator.mediaSession?.metadata;
    const art = [...(meta?.artwork ?? [])].sort((a, b) => parseInt(b.sizes || 0, 10) - parseInt(a.sizes || 0, 10))[0]?.src;
    return {
      playing: d.playing,
      title: meta?.title || document.title,
      artist: meta?.artist || location.hostname.replace(/^www\./, ''),
      art: art || '',
      time: d.el.currentTime,
      length: Number.isFinite(d.el.duration) ? d.el.duration : 0,
      effects: d.effects,
      next: !!skip.nexttrack,
      prev: !!skip.previoustrack,
    };
  }

  let ear = null;
  function levels() {
    const d = current();
    if (!d?.graph || d.shared || !d.playing) return null;
    ear ??= { node: Object.assign(ctx.createAnalyser(), { fftSize: 512, smoothingTimeConstant: 0.6 }), on: null };
    if (ear.on !== d) {
      ear.on?.graph.output.disconnect(ear.node);
      d.graph.output.connect(ear.node);
      ear.on = d;
    }
    const bins = new Uint8Array(ear.node.frequencyBinCount);
    ear.node.getByteFrequencyData(bins);
    return [[1, 3], [3, 7], [7, 18], [18, 48], [48, 120]].map(([a, b]) => {
      let s = 0;
      for (let i = a; i < b; i++) s += bins[i];
      return Math.round((s / (b - a) / 255) * 100) / 100;
    });
  }

  const say = (type, data) => document.dispatchEvent(new CustomEvent('slowburn:page', { detail: JSON.stringify({ type, data }) }));

  document.addEventListener('slowburn:ask', (e) => {
    let m;
    try {
      m = JSON.parse(e.detail);
    } catch {
      return;
    }
    if (m.type === 'mix') {
      mix = cleanMix(m.mix);
      on = m.on === true;
      syncAll();
    } else if (m.type === 'state') say('state', report());
    else if (m.type === 'levels') say('levels', levels());
    else if (m.type === 'do') {
      const d = current();
      if (m.what === 'toggle' && d) d.playing ? d.el.pause() : nativePlay.call(d.el).catch(() => {});
      else if (m.what === 'seek' && d && Number.isFinite(m.to)) d.el.currentTime = m.to;
      else if (m.what === 'next') skip.nexttrack?.({ action: 'nexttrack' });
      else if (m.what === 'prev') skip.previoustrack?.({ action: 'previoustrack' });
      say('state', report());
    }
  });
  say('hello');
}
