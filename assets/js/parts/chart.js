// Astrolabe's sky, as a flat chart: rings around a goal, the ideas as stars, and a line from each to what it rests on. It
// knows nothing about answers. It is told how each star looks and draws it, and flies where it is sent. The colours, the
// sizes and the marks are the app's own (js/sky.js there), redrawn for a plain canvas.

const NIGHT = "#12286f";
const SOFT = [185, 198, 238];
const LINE = [127, 147, 210];
const FAINT = [59, 84, 168];
const EMBER = [255, 168, 119];
const WHITE = [255, 255, 255];
const RIM = 1.168; // the outer circle, in chart units; the ideas lie within 1
const FLASH = 1500;

const rgb = (c, a = 1) => `rgb(${c[0]} ${c[1]} ${c[2]} / ${a})`;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const mix = (a, b, t) => a + (b - a) * t;
const blend = (a, b, t) => a.map((v, i) => Math.round(mix(v, b[i], t)));
const smooth = (x, a, b) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const calm = matchMedia("(prefers-reduced-motion: reduce)");

/** A soft round light, drawn once and then stretched to size. */
const glows = new Map();
function glow(colour) {
  const key = colour.join();
  if (glows.has(key)) return glows.get(key);
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const p = c.getContext("2d");
  const g = p.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (let i = 0; i <= 16; i++) g.addColorStop(i / 16, rgb(colour, Math.exp((-i / 16) * 4.2) * (1 - (i / 16) ** 3)));
  p.fillStyle = g;
  p.fillRect(0, 0, 128, 128);
  glows.set(key, c);
  return c;
}

/**
 * looks(id) says what a star is: { kind: "lit" | "fading" | "now" | "ahead" | "goal", r, needed, bright }. r is its radius
 * in pixels on the app's own screen, and bright, from 0 to 1, how much of its light is left.
 */
export function initChart(canvas, { topic, path }) {
  const pen = canvas.getContext("2d");
  const { ideas, rings, links, groups, goal } = topic;
  const at = Object.fromEntries(ideas.map((d) => [d.id, [d.x, -d.y]]));
  const deepest = Math.max(...ideas.map((d) => d.depth));
  const born = Object.fromEntries(ideas.map((d) => [d.id, (d.depth / deepest) * 0.8]));
  const ticks = Object.fromEntries(Object.entries(groups).flatMap(([group, [, from, to]]) => {
    const mine = ideas.filter((d) => d.group === group).sort((p, q) => p.depth - q.depth || (p.id < q.id ? -1 : 1));
    return mine.map((d, k) => [d.id, ((from + ((to - from) * (k + 0.5)) / mine.length) * Math.PI) / 180]);
  }));
  const dust = Array.from({ length: 150 }, (_, i) => {
    const h = Math.abs(Math.sin(i * 78.233) * 43758.5453) % 1;
    const a = i * 2.399963;
    const r = Math.sqrt((i + 0.5) / 150) * 2.7;
    return [r * Math.cos(a), r * Math.sin(a), 0.35 + 0.6 * h * h, 0.12 + 0.36 * h];
  });

  let size = null; // of the canvas, in CSS pixels
  let looks = () => ({ kind: "ahead", r: 1.9, bright: 1 });
  let way = []; // the way to the goal, as points
  let named = []; // whose names are written beside them
  let chosen = null;
  let near = null; // the star under the pointer
  let flash = null; // the star that has just been lit, and when
  let rise = calm.matches ? 1 : 0; // light travels in from the first idea
  let wayOn = 0;
  let cam = { x: 0, y: 0, k: 1, sx: 0, sy: 0 }; // what is in the middle, how large, and where on the canvas the middle is
  let goingTo = null;
  let quiet = []; // where words stand: [x, y, x2, y2, strength], and the sky goes down behind them
  let frame = 0;
  let then = 0;
  let awake = 0; // until when it keeps moving by itself
  let watched = false;
  let clock = 0;

  const toScreen = ([x, y]) => [cam.sx + (x - cam.x) * cam.k, cam.sy + (y - cam.y) * cam.k];
  /** Stars grow more slowly than the chart they are on. */
  const starry = () => 0.86 * Math.sqrt(cam.k / 172);

  /* ----- Drawing ----- */

  const ring = (x, y, r, w, colour, a) => {
    pen.beginPath();
    pen.arc(x, y, r, 0, Math.PI * 2);
    pen.lineWidth = w;
    pen.strokeStyle = rgb(colour, a);
    pen.stroke();
  };
  const disc = (x, y, r, style) => {
    pen.beginPath();
    pen.arc(x, y, r, 0, Math.PI * 2);
    pen.fillStyle = style;
    pen.fill();
  };
  const light = (x, y, r, colour, a) => {
    pen.globalAlpha = a;
    pen.drawImage(glow(colour), x - r, y - r, r * 2, r * 2);
    pen.globalAlpha = 1;
  };

  function frameOf() {
    const [cx, cy] = toScreen([0, 0]);
    const fine = clamp(cam.k / 172, 0.7, 1.4);
    for (const [i, r] of rings.entries()) if (i % 2 === 0) ring(cx, cy, r * cam.k, 0.9, FAINT, 0.95 * smooth(rise, 0.5 - r * 0.5, 0.8));
    ring(cx, cy, cam.k, 1, LINE, 0.95 * smooth(rise, 0, 0.3));
    ring(cx, cy, RIM * cam.k, 1, LINE, 0.95 * smooth(rise, 0.05, 0.35));
    // A mark on the rim for each idea, in the colour of its star.
    for (const d of ideas) {
      const { kind, bright = 1 } = looks(d.id);
      const on = kind === "lit" || kind === "fading" || kind === "now";
      const a = ticks[d.id];
      const [c, s] = [Math.cos(a), Math.sin(a)];
      pen.beginPath();
      pen.moveTo(cx + c * 1.03 * cam.k, cy + s * 1.03 * cam.k);
      pen.lineTo(cx + c * 1.066 * cam.k, cy + s * 1.066 * cam.k);
      pen.lineWidth = (on ? 2 : 1) * fine;
      pen.strokeStyle = rgb(kind === "fading" ? EMBER : on ? WHITE : LINE, smooth(rise, born[d.id], born[d.id] + 0.1) * (on ? mix(0.35, 1, bright) : 1));
      pen.stroke();
    }
    // The names of the groups, letter by letter along the rim, and the right way up at the foot of it.
    const tall = clamp(0.076 * cam.k, 10.5, 17);
    pen.font = `500 ${tall}px Commissioner, "Segoe UI", sans-serif`;
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    const reach = 1.116 * cam.k;
    for (const [name, from, to] of Object.values(groups)) {
      const middle = (((from + to) / 2) * Math.PI) / 180;
      const down = Math.sin(middle) > 0;
      const wide = [...name].map((c) => pen.measureText(c).width + 0.3);
      let gone = -wide.reduce((a, b) => a + b, 0) / 2;
      const letters = [];
      for (const [i, c] of [...name].entries()) {
        const a = middle + ((down ? -1 : 1) * (gone + wide[i] / 2)) / reach;
        gone += wide[i];
        letters.push([c, cx + Math.cos(a) * reach, cy + Math.sin(a) * reach, a]);
      }
      // A name that words would cut in two goes altogether.
      const seen = 1 - smooth(Math.max(...letters.map(([, x, y]) => under(x, y))), 0.72, 0.94);
      if (seen < 0.01) continue;
      pen.fillStyle = rgb(WHITE, smooth(rise, 0.4, 0.8) * seen);
      for (const [c, x, y, a] of letters) {
        if (x < -20 || y < -20 || x > size.w + 20 || y > size.h + 20) continue;
        pen.save();
        pen.translate(x, y);
        pen.rotate(a + (down ? -Math.PI / 2 : Math.PI / 2));
        pen.fillText(c, 0, 0);
        pen.restore();
      }
    }
  }

  /** How far the sky is gone at a point, behind the words that stand there: from 0 to 1. */
  const under = (x, y) => Math.max(0, ...quiet.map(([x1, y1, x2, y2, much]) => much * clamp(x1 === x2 ? (y - y1) / (y2 - y1) : (x - x1) / (x2 - x1), 0, 1)));

  const lit = (id) => ["lit", "fading"].includes(looks(id).kind);

  function lines() {
    const on = new Set(way.stops?.map((id, i) => way.stops[i - 1] + id));
    for (const [p, q] of links) {
      if (on.has(p + q)) continue;
      const a = smooth(rise, born[q] - 0.06, born[q]);
      if (!a) continue;
      const both = lit(p) && lit(q);
      const [from, to] = [toScreen(at[p]), toScreen(at[q])];
      pen.beginPath();
      pen.moveTo(...from);
      pen.lineTo(...to);
      pen.setLineDash(both ? [] : [2.4, 3.1]);
      pen.lineWidth = both ? 1.05 : 0.95;
      const left = both ? Math.min(looks(p).bright ?? 1, looks(q).bright ?? 1) : 1;
      pen.strokeStyle = both ? rgb(SOFT, 0.62 * a * mix(0.35, 1, left)) : rgb(LINE, 0.62 * a);
      pen.stroke();
    }
    pen.setLineDash([]);
    if (way.length < 2 || !wayOn) return;
    // The way to the goal, with a light that walks along it.
    const points = way.map(toScreen);
    const upTo = Math.max(1, Math.round((points.length - 1) * wayOn));
    const walked = awake > clock && !calm.matches ? ((clock / 5200) % 1) * 1.25 : 2;
    for (let i = 1; i <= upTo; i++) {
      const behind = walked - i / points.length;
      pen.beginPath();
      pen.moveTo(...points[i - 1]);
      pen.lineTo(...points[i]);
      pen.lineWidth = 1.6;
      pen.strokeStyle = rgb(WHITE, 0.66 + 0.34 * (behind > 0 ? Math.exp(-behind * 9) : 0));
      pen.stroke();
    }
    if (walked < 1 && wayOn === 1) disc(...points[Math.round((points.length - 1) * walked)], 2.1, "#fff");
  }

  function star(d) {
    const up = smooth(rise, born[d.id], born[d.id] + 0.2);
    if (!up) return;
    const { kind, r: own, needed, bright = 1 } = looks(d.id);
    const [x, y] = toScreen(at[d.id]);
    if (x < -60 || y < -60 || x > size.w + 60 || y > size.h + 60) return;
    const by = starry() * (d.id === near && kind !== "goal" ? 1.18 : 1);
    const r = own * by * (0.4 + 0.6 * up);
    pen.globalAlpha = 1;
    if (kind === "lit" || kind === "fading") {
      const warm = kind === "fading" ? 1 : 0;
      const beat = warm && awake > clock && !calm.matches ? 1 - 0.3 * (0.5 + 0.5 * Math.sin(clock / 210 + d.i * 40) * Math.sin(clock / 340 + d.i * 23)) ** 2 : 1;
      const colour = blend(WHITE, EMBER, warm);
      const core = warm ? r * 0.62 + 0.6 : r;
      light(x, y, core * 3.6 + 5, colour, 0.5 * bright * beat * up);
      disc(x, y, core, rgb(blend([44, 66, 142], colour, mix(0.3, 1, bright)), beat * up));
      if (warm) ring(x, y, core + 3.3 * by, 1.15, EMBER, mix(0.3, 1, bright) * up);
    } else if (kind === "now") {
      light(x, y, r * 4 + 6, WHITE, 0.2 * up);
      disc(x, y, r, NIGHT);
      ring(x, y, r, 1.6, WHITE, up);
      pen.lineWidth = 1.6;
      pen.beginPath();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        pen.moveTo(x + dx * (r + 2.4 * by), y + dy * (r + 2.4 * by));
        pen.lineTo(x + dx * (r + 7 * by), y + dy * (r + 7 * by));
      }
      pen.stroke();
    } else if (kind === "goal") {
      light(x, y, r * 2.8, WHITE, 0.2 * up);
      disc(x, y, r, NIGHT);
      ring(x, y, r, 1.3, WHITE, up);
      ring(x, y, r * 0.54, 1.3, WHITE, up);
    } else {
      disc(x, y, r, NIGHT);
      ring(x, y, r, 1.1, needed ? SOFT : LINE, up);
    }
    if (d.id === chosen && kind !== "now" && kind !== "goal") ring(x, y, r + 8 * by, 1, WHITE, 0.5);
  }

  /** A star that has just been lit: four rays and a wide light, for a moment. */
  function flare() {
    const t = clamp((clock - flash.since) / FLASH, 0, 1);
    const much = calm.matches ? 0 : (1 - t) ** 2 * smooth(t, 0, 0.06);
    if (!much) return;
    const [x, y] = toScreen(at[flash.id]);
    light(x, y, 26 + 46 * (1 - much), WHITE, 0.9 * much);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const far = 34 + 74 * smooth(t, 0, 0.25);
      const ray = pen.createLinearGradient(x, y, x + dx * far, y + dy * far);
      ray.addColorStop(0, rgb(WHITE, much));
      ray.addColorStop(1, rgb(WHITE, 0));
      pen.beginPath();
      pen.moveTo(x + dy * 2, y + dx * 2);
      pen.lineTo(x + dx * far, y + dy * far);
      pen.lineTo(x - dy * 2, y - dx * 2);
      pen.fillStyle = ray;
      pen.fill();
    }
  }

  /** Names stand to the right of their star, or to the left or below where that is taken. */
  function names() {
    const tall = clamp(12.5 * Math.sqrt(cam.k / 172), 11, 15);
    pen.font = `500 ${tall}px Commissioner, "Segoe UI", sans-serif`;
    pen.textBaseline = "middle";
    pen.textAlign = "left";
    const taken = ideas.map((d) => {
      const [x, y] = toScreen(at[d.id]);
      const r = looks(d.id).r * starry() + 2;
      return [x - r, y - r, x + r, y + r];
    });
    // The rim has marks and names of its own.
    const [cx, cy] = toScreen([0, 0]);
    const clear = (b) => [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]].every(([x, y]) => Math.hypot(x - cx, y - cy) < 1.02 * cam.k || Math.hypot(x - cx, y - cy) > 1.19 * cam.k);
    const free = (b) => clear(b) && b[0] > 4 && b[2] < size.w - 4 && b[1] > 2 && b[3] < size.h - 2 && taken.every((t) => t[0] > b[2] || t[2] < b[0] || t[1] > b[3] || t[3] < b[1]);
    for (const id of new Set([near, chosen, ...named].filter(Boolean))) {
      const { kind, r } = looks(id);
      const [x, y] = toScreen(at[id]);
      const wide = pen.measureText(topic.names[id]).width;
      const off = r * starry() + (kind === "now" ? 11 : kind === "fading" ? 8 : 6.5);
      const box = (bx, by) => [bx - 2, by - tall * 0.6, bx + wide + 2, by + tall * 0.6];
      const spots = [box(x + off, y), box(x - off - wide, y), box(x - wide / 2, y + off + tall * 0.6), box(x - wide / 2, y - off - tall * 0.6)];
      const spot = spots.find(free) ?? (id === near || id === chosen ? spots[0] : null);
      if (!spot) continue;
      taken.push(spot);
      pen.fillStyle = rgb(kind === "fading" ? [255, 195, 160] : kind === "ahead" ? SOFT : WHITE, smooth(rise, 0.75, 1));
      pen.lineJoin = "round";
      pen.lineWidth = 3;
      pen.strokeStyle = "rgb(18 40 111 / 0.8)";
      const [bx, by] = [spot[0] + 2, (spot[1] + spot[3]) / 2];
      pen.strokeText(topic.names[id], bx, by);
      pen.fillText(topic.names[id], bx, by);
    }
  }

  function draw() {
    if (!size) return;
    const { w, h, ratio } = size;
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.fillStyle = NIGHT;
    pen.fillRect(0, 0, w, h);
    for (const [x, y, r, a] of dust) {
      const [sx, sy] = [cam.sx + (x - cam.x * 0.6) * cam.k * 0.72, cam.sy + (y - cam.y * 0.6) * cam.k * 0.72];
      if (sx > 0 && sy > 0 && sx < w && sy < h) disc(sx, sy, r, rgb(SOFT, a * smooth(rise, 0, 0.4)));
    }
    frameOf();
    lines();
    for (const d of ideas) if (d.id !== goal) star(d);
    star(ideas.find((d) => d.id === goal));
    if (flash) flare();
    names();
    for (const [x1, y1, x2, y2, much] of quiet) {
      if (much < 0.01) continue;
      const g = pen.createLinearGradient(x1, y1, x2, y2);
      g.addColorStop(0, rgb([18, 40, 111], 0));
      g.addColorStop(1, rgb([18, 40, 111], 0.965 * much));
      pen.fillStyle = g;
      pen.fillRect(x1 === x2 ? 0 : x1, y1 === y2 ? 0 : y1, w, h);
    }
  }

  /* ----- Time ----- */

  function move(now) {
    frame = 0;
    const step = then ? Math.min(now - then, 64) : 16;
    then = now;
    clock = now;
    if (rise < 1) rise = calm.matches ? 1 : Math.min(1, rise + step / 1900);
    else if (wayOn < 1) wayOn = calm.matches ? 1 : Math.min(1, wayOn + step / 1100);
    if (goingTo) {
      const t = calm.matches ? 1 : clamp((goingTo.t += step / goingTo.ms), 0, 1);
      const e = t * t * t * (t * (6 * t - 15) + 10);
      const { from, to } = goingTo;
      const k = from.k * (to.k / from.k) ** e;
      // The place it goes to moves in a straight line on the canvas, whatever the scale does meanwhile.
      const start = [from.sx + (to.x - from.x) * from.k, from.sy + (to.y - from.y) * from.k];
      cam = { k, x: to.x, y: to.y, sx: mix(start[0], to.sx, e), sy: mix(start[1], to.sy, e) };
      quiet = to.quiet.map((q, i) => (from.quiet[i] ? q.map((v, j) => mix(from.quiet[i][j], v, e)) : q));
      if (t === 1) {
        const { done } = goingTo;
        cam = { ...to };
        goingTo = null;
        done();
      }
    }
    if (flash && clock - flash.since > FLASH) flash = null;
    draw();
    if (watched && (goingTo || flash || rise < 1 || wayOn < 1 || (awake > now && !calm.matches))) wake();
    else then = 0;
  }
  const wake = () => (frame ||= requestAnimationFrame(move));
  /** It moves by itself for a while after somebody was there, and then it rests. */
  const stay = (ms = 45000) => {
    awake = performance.now() + ms;
    wake();
  };

  new IntersectionObserver(([entry]) => {
    watched = entry.isIntersecting;
    if (watched) stay();
  }, { threshold: 0.2 }).observe(canvas);

  return {
    /** Fits the canvas to its place. Say where the middle of the view should be afterwards. */
    fit() {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!w || !h) return false;
      const ratio = Math.min(devicePixelRatio || 1, 2.5);
      if (size && size.w === w && size.h === h && size.ratio === ratio) return false;
      size = { w, h, ratio };
      [canvas.width, canvas.height] = [Math.round(w * ratio), Math.round(h * ratio)];
      return true;
    },
    get size() {
      return size;
    },
    dress(how, { stops = [], names: whose = [], fresh = false } = {}) {
      looks = how;
      named = whose;
      if (String(stops) !== String(way.stops ?? [])) {
        way = stops.length > 1 ? path(stops.map((id) => at[id]), 120, 0.044) : [];
        way.stops = stops;
        if (fresh) wayOn = 0;
      }
      wake();
    },
    choose(id) {
      chosen = id;
      wake();
    },
    /** Goes to a star, or to the whole chart, and says when it is there. */
    fly(id, { k, x, y, quiet: words = [], ms = 1100 }) {
      const [ax, ay] = id ? at[id] : [0, 0];
      const to = { x: ax, y: ay, k, sx: x, sy: y, quiet: words };
      return new Promise((done) => {
        goingTo?.done();
        goingTo = null;
        if (!ms || calm.matches || cam.k === 1) {
          cam = { ...to };
          quiet = words;
          wake();
          done();
        } else {
          goingTo = { from: { ...cam, quiet }, to, t: 0, ms, done };
          stay();
        }
      });
    },
    flash(id) {
      flash = { id, since: performance.now() };
      stay();
      return new Promise((done) => setTimeout(done, calm.matches ? 0 : FLASH * 0.62));
    },
    /** The star at a place on the canvas, if there is one close enough. */
    find(x, y, reach = 22) {
      let best = null;
      let most = reach;
      for (const d of ideas) {
        const [sx, sy] = toScreen(at[d.id]);
        const far = Math.hypot(sx - x, sy - y);
        if (far < most) [best, most] = [d.id, far];
      }
      return best;
    },
    point(id) {
      if (id === near) return;
      near = id;
      stay();
    },
    /** Everything at once, for a still. */
    settle() {
      rise = wayOn = 1;
      draw();
    },
    draw,
    stay,
  };
}
