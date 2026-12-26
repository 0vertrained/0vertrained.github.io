// A word in plaster: its height, the shade gathered round its foot, and where it stands, worked out on the CPU
// from the shape of the letters and handed to the graphics card as a picture (scene.js lights it). Drawing the
// letters is quick. Shaping them takes a tenth of a second, so plaster-worker.js does it where it can.

const INF = 1e20;

function edt1d(f, n, d, v, z) {
  let k = 0;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
  }
}

/** Squared distance from each cell to the nearest zero in `grid`, in place (Felzenszwalb and Huttenlocher). */
function distanceTransform(grid, w, h) {
  const n = Math.max(w, h);
  const f = new Float64Array(n);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = grid[y * w + x];
    edt1d(f, h, d, v, z);
    for (let y = 0; y < h; y++) grid[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) f[x] = grid[row + x];
    edt1d(f, w, d, v, z);
    for (let x = 0; x < w; x++) grid[row + x] = d[x];
  }
}

function blur(values, w, h, radius, passes = 2) {
  const line = new Float32Array(Math.max(w, h));
  const span = radius * 2 + 1;
  for (let pass = 0; pass < passes; pass++) {
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let sum = 0;
      for (let x = -radius; x <= radius; x++) sum += values[row + Math.min(w - 1, Math.max(0, x))];
      for (let x = 0; x < w; x++) {
        line[x] = sum / span;
        sum += values[row + Math.min(w - 1, x + radius + 1)] - values[row + Math.max(0, x - radius)];
      }
      values.set(line.subarray(0, w), row);
    }
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let y = -radius; y <= radius; y++) sum += values[Math.min(h - 1, Math.max(0, y)) * w + x];
      for (let y = 0; y < h; y++) {
        line[y] = sum / span;
        sum += values[Math.min(h - 1, y + radius + 1) * w + x] - values[Math.max(0, y - radius) * w + x];
      }
      for (let y = 0; y < h; y++) values[y * w + x] = line[y];
    }
  }
}

export const FAMILY = '"Archivo Relief", "Archivo", sans-serif';
const TRACKING = 0.04;

/**
 * Draws `text` with capitals `cap` pixels high, or smaller where it would then be wider than `maxWidth`. Returns how
 * far each pixel is covered (`alpha`) and by which letter (`owner`), with the picture's size, the height of the
 * capitals, and where one letter ends and the next begins, all in the canvas's own pixels.
 */
export function drawWord(text, { cap: wanted, maxWidth }) {
  const canvas = document.createElement("canvas");
  let ctx = canvas.getContext("2d", { willReadFrequently: true });
  const setFont = (px) => {
    ctx.font = `900 ${px}px ${FAMILY}`;
    if ("fontStretch" in ctx) ctx.fontStretch = "ultra-expanded";
    if ("letterSpacing" in ctx) ctx.letterSpacing = `${TRACKING * px}px`;
    ctx.textBaseline = "alphabetic";
  };
  setFont(1000);
  const probe = ctx.measureText(text);
  const size = Math.min((wanted * 1000) / probe.actualBoundingBoxAscent, (maxWidth * 1000) / probe.width);
  setFont(size);
  const cap = ctx.measureText(text).actualBoundingBoxAscent;
  // The spacing after the last letter is no part of the word.
  const spacing = "letterSpacing" in ctx ? TRACKING * size : 0;
  const width = ctx.measureText(text).width - spacing;
  const margin = Math.ceil(size * 0.24);
  const w = Math.ceil(width) + margin * 2;
  const h = Math.ceil(cap) + margin * 2;
  canvas.width = w;
  canvas.height = h;
  ctx = canvas.getContext("2d", { willReadFrequently: true });
  setFont(size);
  ctx.fillStyle = "#fff";
  ctx.fillText(text, margin, margin + cap);
  const cuts = [0];
  for (let i = 1; i < text.length; i++) cuts.push(margin + ctx.measureText(text.slice(0, i)).width - spacing / 2);
  cuts.push(w);

  const n = w * h;
  const alpha = new Uint8Array(n);
  const drawn = ctx.getImageData(0, 0, w, h).data;
  for (let i = 0; i < n; i++) alpha[i] = drawn[i * 4 + 3];
  // Whose each pixel is: the letter whose stretch of the word it stands in, or the one that leans over into it.
  const owner = new Uint8Array(n);
  for (let k = 0; k < text.length; k++) {
    const from = Math.floor(cuts[k]);
    const to = Math.min(w, Math.ceil(cuts[k + 1]));
    for (let y = 0; y < h; y++) owner.fill(k, y * w + from, y * w + to);
  }
  for (let k = 0; k < text.length; k++) {
    const own = ctx.measureText(text[k]).width;
    const at = margin + ctx.measureText(text.slice(0, k + 1)).width - own;
    ctx.clearRect(0, 0, w, h);
    ctx.fillText(text[k], at, margin + cap);
    const from = Math.max(0, Math.floor(at) - 2);
    const across = Math.min(w - from, Math.ceil(own) + 4);
    const alone = ctx.getImageData(from, 0, across, h).data;
    for (let y = 0; y < h; y++) for (let x = 0; x < across; x++) if (alone[(y * across + x) * 4 + 3]) owner[y * w + from + x] = k;
  }
  return { text, w, h, margin, width, cap, size, cuts, alpha, owner };
}

/**
 * Shapes a drawn word: `data`, four numbers a pixel (height, shade, coverage, and which letter it is part of), and
 * how far the letters stand out from the wall (`relief`).
 */
export function shapeWord({ alpha, owner, ...word }) {
  const { w, h, size } = word;
  const n = w * h;
  const inside = new Float32Array(n);
  const outside = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const on = alpha[i] >= 128;
    inside[i] = on ? INF : 0;
    outside[i] = on ? 0 : INF;
  }
  distanceTransform(inside, w, h);
  distanceTransform(outside, w, h);

  const relief = size * 0.085;
  const bevel = size * 0.075;
  const heights = new Float32Array(n);
  const data = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const a = alpha[i] / 255;
    let signed = a >= 0.5 ? Math.sqrt(inside[i]) - 0.5 : 0.5 - Math.sqrt(outside[i]);
    if (a > 0 && a < 1) signed = a - 0.5;
    let shade;
    if (signed > 0) {
      const shoulder = Math.sin((Math.min(signed / bevel, 1) * Math.PI) / 2);
      const crown = Math.min(signed / (bevel * 4), 1);
      heights[i] = relief * (0.92 * shoulder + 0.08 * crown);
      shade = 0.1 * (1 - shoulder);
    } else {
      shade = 0.45 * Math.exp(signed / (bevel * 0.8));
    }
    data[i * 4 + 1] = shade;
    data[i * 4 + 2] = a;
  }
  blur(heights, w, h, Math.max(1, Math.round(size * 0.006)));
  for (let i = 0; i < n; i++) {
    data[i * 4] = heights[i];
    data[i * 4 + 3] = owner[i];
  }
  // Where the letters are, a cell for every third pixel, for whatever needs to know without the graphics card.
  const mask = { step: 3, w: Math.ceil(w / 3), h: Math.ceil(h / 3), cells: null };
  mask.cells = new Uint8Array(mask.w * mask.h);
  for (let y = 0; y < mask.h; y++) {
    for (let x = 0; x < mask.w; x++) mask.cells[y * mask.w + x] = data[(Math.min(h - 1, y * 3 + 1) * w + Math.min(w - 1, x * 3 + 1)) * 4 + 2] > 0.02 ? 1 : 0;
  }
  return { ...word, data, relief, mask };
}
