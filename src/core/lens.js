// The glass knob. A slider is one small canvas: the track, and on it a lens
// that bends whatever it covers. Browsers can't all refract a page background,
// so the bending is worked out here, pixel by pixel, which looks the same in
// every one of them. Red, green and blue bend by different amounts, and that
// is where the coloured edge comes from.

const clamp = (v, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
const HOT = [255, 58, 65];
const DEEP = [215, 13, 20];
const spare = document.createElement('canvas');
const lensInk = spare.getContext('2d', { willReadFrequently: true });
let pixels = null;

/** How much of a pixel at (x, y) lies inside a bar with round ends. */
function inside(x, y, a, b, h, sharp) {
  const e = Math.min(h, (b - a) / 2); // a very short bar has smaller corners
  const dx = Math.max(a + e - x, x - b + e, 0);
  const dy = Math.max(Math.abs(y) - h + e, 0);
  return clamp(0.5 - (Math.sqrt(dx * dx + dy * dy) - e) * sharp);
}

/**
 * @param {CanvasRenderingContext2D} g
 * @param {number} dpr
 * @param {{ mid: number, x0: number, x1: number, bar: number, from: number, to: number, white: boolean,
 *   at: number, w: number, h: number, hold: number }} s  All in CSS pixels, measured from the canvas's own corner.
 */
export function drawSlider(g, dpr, s) {
  const { mid, x0, x1, bar, from, to, at, w, h, hold } = s;
  const half = bar / 2;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, g.canvas.width, g.canvas.height);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = '#ffffff2b';
  g.beginPath();
  g.roundRect(x0, mid - half, x1 - x0, bar, half);
  g.fill();
  if (to - from > 0.5) {
    const ink = g.createLinearGradient(0, mid - half, 0, mid + half);
    ink.addColorStop(0, s.white ? '#fff' : `rgb(${HOT})`);
    ink.addColorStop(1, s.white ? '#e9e2e3' : `rgb(${DEEP})`);
    g.save();
    g.clip();
    g.fillStyle = ink;
    g.beginPath();
    g.roundRect(from, mid - half, to - from, bar, half);
    g.fill();
    g.restore();
  }

  // The lens lifts off the track: its shadow first, then a hole where it sits.
  const hole = () => {
    g.beginPath();
    g.roundRect(at - w, mid - h, w * 2, h * 2, h);
  };
  g.save();
  g.shadowColor = `rgb(0 0 0 / ${0.5 + 0.12 * hold})`;
  g.shadowBlur = (7 + 9 * hold) * dpr;
  g.shadowOffsetY = (2 + 3 * hold) * dpr;
  hole();
  g.fill();
  g.restore();
  g.globalCompositeOperation = 'destination-out';
  hole();
  g.fill();
  g.globalCompositeOperation = 'source-over';

  const left = Math.floor((at - w - 1) * dpr);
  const top = Math.floor((mid - h - 1) * dpr);
  const W = Math.ceil((at + w + 1) * dpr) - left;
  const H = Math.ceil((mid + h + 1) * dpr) - top;
  if (!pixels || pixels.width < W || pixels.height < H) {
    spare.width = Math.max(W, 128);
    spare.height = Math.max(H, 96);
    pixels = lensInk.createImageData(spare.width, spare.height);
  }
  const { data, width } = pixels;
  const flat = w - h; // half the straight part of the pill
  const bend = 1.06 + 0.1 * hold;
  const split = 0.15 + 0.13 * hold; // how far apart the colours land
  const zoom = 1 / ((h / half) * (0.51 + 0.1 * hold)); // the track fills the glass, whatever their sizes
  const sharp = dpr * 0.8;
  const body = 0.06 + 0.07 * hold;
  const rim = 0.26 + 0.3 * hold;
  const cast = 0.2;
  const out = [0, 0, 0];
  const cover = [0, 0, 0];
  for (let j = 0; j < H; j++) {
    const y = (top + j + 0.5) / dpr - mid;
    for (let i = 0; i < W; i++) {
      const x = (left + i + 0.5) / dpr - at;
      const n = (j * width + i) * 4;
      const qx = x > flat ? x - flat : x < -flat ? x + flat : 0;
      const far = Math.sqrt(qx * qx + y * y);
      const deep = h - far; // distance in from the edge
      const seen = clamp(deep * dpr + 0.5);
      if (!seen) {
        data[n + 3] = 0;
        continue;
      }
      const nx = far ? qx / far : 0;
      const ny = far ? y / far : 0;
      // A rounded edge: flat glass in the middle, steeper and steeper outwards.
      const u = clamp(deep / (h * 0.82));
      const lean = (1 - Math.sqrt(1 - (1 - u) * (1 - u))) * h * bend;
      // Light from the upper left, and its echo on the far side.
      const facing = -(nx * 0.5 + ny * 0.87);
      const shine = facing > 0 ? facing ** 2.4 : 0.62 * (-facing) ** 3;
      const light = body * (0.72 + 0.5 * clamp(0.5 - y / (2 * h))) + hold * 0.1 * (1 - u);
      const shade = cast * (1 - u) ** 3 * (1 - 0.5 * hold);
      let most = 0;
      for (let c = 0; c < 3; c++) {
        const k = lean * (1 + (c - 1) * split);
        const sx = at + (x - nx * k) * zoom;
        const sy = (y - ny * k) * zoom;
        const track = inside(sx, sy, x0, x1, half, sharp);
        const lit = track && to - from > 0.5 ? track * inside(sx, sy, from, to, half, sharp) : 0;
        const t = clamp(0.5 + sy / bar);
        const ink = s.white ? 1 : (HOT[c] + (DEEP[c] - HOT[c]) * t) / 255;
        const grey = 0.17 * (track - lit);
        let col = grey + lit * ink;
        let a = grey + lit;
        col *= 1 - shade;
        a = shade + a * (1 - shade);
        col = light + col * (1 - light);
        a = light + a * (1 - light);
        const off = (deep - (0.62 + 0.3 * c)) / 0.58;
        const edge = (rim + 0.78 * shine) * Math.exp(-off * off);
        out[c] = Math.min(1, col + edge);
        cover[c] = Math.min(1, a + edge);
        most = Math.max(most, cover[c], out[c]);
      }
      // One see-through value has to serve three colours: keep the largest and
      // give each colour its share of it.
      for (let c = 0; c < 3; c++) data[n + c] = most ? (out[c] / most) * 255 : 0;
      data[n + 3] = most * seen * 255;
    }
  }
  lensInk.putImageData(pixels, 0, 0, 0, 0, W, H);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(spare, 0, 0, W, H, left, top, W, H);
}
