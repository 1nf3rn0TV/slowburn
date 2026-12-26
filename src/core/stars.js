// Five stars that lean towards the pointer. The whole row is one link, so a
// press anywhere on it opens the page where a review can be written.

import { fillWith, run, spring } from './glide.js';
import { icon } from './icons.js';

export const REPO = 'https://github.com/1nf3rn0TV/slowburn';
const WORDS = ['Not for me', "It's okay", 'Good', 'Great', 'Love it'];

/** @param {{ href: string, where: string, note: string }} o */
export function stars({ href, where, note }) {
  const el = document.createElement('a');
  el.className = 'rate';
  el.href = href;
  el.target = '_blank';
  el.rel = 'noopener';
  el.draggable = false;
  el.setAttribute('aria-label', `Rate Slowburn on ${where}`);
  fillWith(el, `<span class="rate-row" aria-hidden="true">${icon('star').repeat(5)}<span class="sl-tip"><b></b></span></span><span class="rate-note"></span>`);
  el.lastElementChild.textContent = note;
  const row = el.firstElementChild;
  const tip = row.querySelector('.sl-tip');
  const word = tip.firstElementChild;
  const all = [...row.querySelectorAll('svg')].map((svg) => ({ svg, up: spring(0, 400, 19) }));
  const x = spring(0, 340, 27);
  const pop = spring(0, 330, 18);
  let on = false;
  let at = 0; // where the pointer is, counted in stars

  function step(dt) {
    let busy = false;
    const cell = row.offsetWidth / 5;
    all.forEach(({ svg, up }, i) => {
      up.to = on ? Math.exp(-((at - i - 0.5) ** 2) / 1.2) : 0;
      busy = up.step(dt) || busy;
      // Drawn at twice its size and shown at half, so it stays sharp when it grows.
      svg.style.transform = `translate3d(0, ${-0.3 * cell * up.x}px, 0) scale(${0.5 * (1 + 0.36 * up.x)})`;
    });
    pop.to = on ? 1 : 0;
    busy = [x.step(dt), pop.step(dt)].some(Boolean) || busy;
    const p = Math.max(0, pop.x);
    tip.style.transform = `translate3d(${x.x}px, 0, 0) translateX(-50%) rotate(${Math.max(-12, Math.min(12, x.v * 0.02))}deg) scale(${p})`;
    tip.style.opacity = Math.min(1, p * 2.4);
    return busy;
  }
  function lean(to) {
    const was = on;
    on = to != null;
    if (on) at = Math.max(0.02, Math.min(4.98, to));
    const n = on ? Math.ceil(at) : 0;
    all.forEach(({ svg }, i) => svg.toggleAttribute('data-lit', i < n));
    if (on) {
      word.textContent = WORDS[n - 1];
      x.to = ((n - 0.5) * row.offsetWidth) / 5;
      if (!was && pop.x < 0.05) x.jump(x.to);
    }
    run(step);
  }
  const where5 = (e) => {
    const r = row.getBoundingClientRect();
    return ((e.clientX - r.left) / r.width) * 5;
  };
  el.addEventListener('pointermove', (e) => lean(where5(e)));
  el.addEventListener('pointerdown', (e) => {
    lean(where5(e));
    all.forEach(({ up }, i) => i < Math.ceil(at) && (up.v += 9 - Math.abs(at - i - 0.5) * 1.4));
  });
  for (const t of ['pointerleave', 'pointercancel', 'blur']) el.addEventListener(t, () => lean(null));
  el.addEventListener('focus', () => el.matches(':focus-visible') && lean(4.5));
  step(0.001);
  return el;
}
