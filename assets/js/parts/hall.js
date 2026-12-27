// The hall that Lattice's robots work in, seen through a window at night. It is the simulator's warehouse to scale: ten
// metres by eight, walls a metre high, one block of shelves and three steps of five centimetres. The robots carry the
// light, and what stands in its way throws its shadow, so an aisle that is closed is dark behind the barrier.
//
// What there is to see comes in as a plain description (see `look`), is built into faces, and is drawn by WebGL. Without
// WebGL the same faces are painted flat, one after another.

const SIZE = 1.6; // how much larger than life the robots are drawn
const ROOM = { west: -4.9, east: 4.9, north: 3.9, south: -3.9, high: 1 };
const SHELVES = { x: 2, y: 0, long: 0.35, deep: 0.9, foot: 0, top: 1, turn: 0 };
const STEPS = [2, 2.4, 2.8];
export const SIGN = { bay: { x: 0, y: 3.86, z: 0.62 }, upper: { x: 4.66, y: -2, z: 0.92 } };
const MIDDLE = [0.9, 0.3, 0];
const EYE = [-5.2, -11.6, 18.4]; // from the middle of the floor
// What has to be in the window, whatever its shape: the bay's sign, the west aisle, the steps and the sign at their end.
const FRAME = [[-0.7, 4.1, 1.1], [-2.75, 2.3, 0], [-1.5, -2.4, 0], [2, -3.25, 0], [4.95, -3.1, 0.15], [4.95, -2, 1.2], [4.9, 1.5, 1]];

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => a.map((n) => n / Math.hypot(...a));

/** How high the floor is under a robot at x, on the steps or before them. */
export const ground = (x, y) => (y > -3 && y < -1 ? STEPS.reduce((up, from) => up + 0.05 * Math.min(1, Math.max(0, (x - from + 0.12) / 0.24)), 0) : 0);

/* ---------- The faces ---------- */

const PLAIN = 0;
const FLOOR = 1;
const STRIPES = 2;
const LIT = 3;
const ROBOT = 4; // so near its own lamp that it would be burnt out

/** A list of faces, each of four corners or more, with its color and what it is made of. */
function shapes() {
  const faces = [];
  /** A box about a middle, with half its length along each of three directions. */
  const box = (at, a, b, c, color, kind = PLAIN) => {
    for (const [n, s, t] of [[a, b, c], [b, c, a], [c, a, b]]) {
      for (const way of [1, -1]) {
        const middle = add(at, n, way);
        const [l, h] = [Math.hypot(...s), Math.hypot(...t)];
        const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => ({ at: add(add(middle, s, u * way), t, v), on: [u * l, v * h] }));
        faces.push({ corners, normal: unit(n.map((m) => m * way)), color, kind });
      }
    }
  };
  /** A round or many-sided block along an axis. */
  const round = (at, axis, radius, sides, color, { kind = PLAIN, from = 0 } = {}) => {
    const [along, away] = [unit(axis), Math.abs(unit(axis)[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]];
    const u = unit(cross(along, away));
    const v = cross(along, u);
    const spoke = (i) => {
      const angle = from + (i / sides) * 2 * Math.PI;
      return add(u.map((n) => n * Math.cos(angle)), v, Math.sin(angle));
    };
    for (const way of [1, -1]) faces.push({ corners: Array.from({ length: sides }, (_, i) => ({ at: add(add(at, axis, way), spoke(i * way), radius), on: [0, 0] })), normal: along.map((n) => n * way), color, kind });
    for (let i = 0; i < sides; i++) {
      const [p, q] = [spoke(i), spoke(i + 1)];
      const edge = [[p, -1], [q, -1], [q, 1], [p, 1]].map(([s, way]) => ({ at: add(add(at, axis, way), s, radius), on: [0, 0] }));
      faces.push({ corners: edge, normal: unit(add(p, q)), color, kind });
    }
  };
  /** Something flat on the floor, from one place to another. */
  const strip = (from, to, half, z, color, kind = PLAIN) => {
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    const long = Math.hypot(dx, dy);
    const [sx, sy] = [(-dy / long) * half, (dx / long) * half];
    faces.push({ corners: [[from, -1], [to, -1], [to, 1], [from, 1]].map(([p, s]) => ({ at: [p[0] + sx * s, p[1] + sy * s, z], on: [0, 0] })), normal: [0, 0, 1], color, kind });
  };
  return { faces, box, round, strip };
}

const CONCRETE = [0.36, 0.37, 0.4];
const WALL = [0.5, 0.51, 0.54];
const METAL = [0.3, 0.32, 0.36];
const RED = [0.78, 0.03, 0.025];
const DARK = [0.05, 0.055, 0.065];

function hall({ faces, box, round, strip }, aisles) {
  const { west, east, north, south, high } = ROOM;
  strip([-24, 0], [24, 0], 24, 0, CONCRETE, FLOOR);
  box([0, north + 0.1, high / 2], [east + 0.2, 0, 0], [0, 0.1, 0], [0, 0, high / 2], WALL);
  for (const x of [west - 0.1, east + 0.1]) box([x, (north + south) / 2 - 2, high / 2], [0.1, 0, 0], [0, (north - south) / 2 + 2, 0], [0, 0, high / 2], WALL);
  box([SHELVES.x, SHELVES.y, 0.5], [SHELVES.long, 0, 0], [0, SHELVES.deep, 0], [0, 0, 0.5], METAL);
  STEPS.forEach((from, i) => box([(from + east) / 2, -2, 0.025 + i * 0.05], [(east - from) / 2, 0, 0], [0, 1, 0], [0, 0, 0.025], [0.5, 0.53, 0.55]));
  for (const [from, to] of aisles) strip(from, to, 0.025, 0.004, [0.62, 0.6, 0.5]);
  strip([STEPS[2] + 0.1, -2], [4.3, -2], 0.025, 0.154, [0.62, 0.6, 0.5]);
  round([SIGN.bay.x, SIGN.bay.y, SIGN.bay.z], [0, 0.02, 0], 0.34, 8, RED, { from: Math.PI / 8 });
  round([SIGN.upper.x, SIGN.upper.y, SIGN.upper.z], [0.012, 0, 0], 0.27, 8, RED, { from: Math.PI / 8 });
  box([SIGN.upper.x + 0.03, SIGN.upper.y, 0.5], [0.02, 0, 0], [0, 0.02, 0], [0, 0, 0.36], [0.7, 0.7, 0.7]);
  return faces;
}

const ahead = (turn) => [[Math.cos(turn), Math.sin(turn), 0], [-Math.sin(turn), Math.cos(turn), 0]];
const by = (v, k) => v.map((n) => n * k * SIZE);

/** The rover: a chassis on two wheels, with the laser on top and the camera in front. */
function rover({ box, round }, { x, y, turn, lamp }) {
  const [front, side] = ahead(turn);
  const at = (f, s, z) => add(add([x, y, z * SIZE], front, f * SIZE), side, s * SIZE);
  const dark = { kind: ROBOT };
  box(at(0, 0, 0.16), by(front, 0.2), by(side, 0.125), [0, 0, 0.05 * SIZE], [0.09, 0.4, 0.7], ROBOT);
  box(at(-0.02, 0, 0.222), by(front, 0.155), by(side, 0.1), [0, 0, 0.014 * SIZE], [0.62, 0.65, 0.68], ROBOT);
  for (const s of [-0.15, 0.15]) {
    round(at(0.02, s, 0.09), by(side, 0.022), 0.09 * SIZE, 18, DARK, dark);
    round(at(0.02, s, 0.09), by(side, 0.026), 0.04 * SIZE, 12, [0.5, 0.52, 0.55], dark);
  }
  round(at(-0.15, 0, 0.045), by(side, 0.02), 0.045 * SIZE, 10, DARK, dark);
  round(at(0, 0, 0.262), [0, 0, 0.026 * SIZE], 0.062 * SIZE, 18, DARK, dark);
  round(at(0, 0, 0.305), [0, 0, 0.018 * SIZE], 0.054 * SIZE, 18, lamp > 0 ? [1, 0.88, 0.64] : DARK, { kind: lamp > 0 ? LIT : ROBOT });
  box(at(0.165, 0, 0.262), by(front, 0.022), by(side, 0.05), [0, 0, 0.026 * SIZE], DARK, ROBOT);
}

/** The quadruped. Its body goes where the recording has it. The gait is drawn, since that recording leaves out the joints. */
function go1({ box, round }, { x, y, z, turn, walked, gait, lamp }) {
  const [front, side] = ahead(turn);
  const stand = 0.29 + 0.006 * gait * Math.sin(walked * 40);
  const at = (f, s, up) => add(add([x, y, z + up * SIZE], front, f * SIZE), side, s * SIZE);
  const body = [0.56, 0.58, 0.6];
  box(at(0, 0, stand + 0.012), by(front, 0.17), by(side, 0.06), [0, 0, 0.05 * SIZE], body, ROBOT);
  box(at(0, 0, stand + 0.066), by(front, 0.115), by(side, 0.036), [0, 0, 0.008 * SIZE], DARK, ROBOT);
  box(at(0.245, 0, stand + 0.03), by(front, 0.045), by(side, 0.045), [0, 0, 0.036 * SIZE], DARK, ROBOT);
  round(at(0.245, 0, stand + 0.078), [0, 0, 0.012 * SIZE], 0.03 * SIZE, 14, lamp > 0 ? [0.72, 1, 0.93] : DARK, { kind: lamp > 0 ? LIT : ROBOT });
  for (const f of [0.185, -0.185]) round(at(f, 0, stand), by(side, 0.118), 0.042 * SIZE, 14, DARK, { kind: ROBOT });
  for (const [f, s, phase] of [[0.185, 0.118, 0], [0.185, -0.118, 0.5], [-0.185, 0.118, 0.5], [-0.185, -0.118, 0]]) {
    round(at(f, s, stand), by(side, 0.03), 0.05 * SIZE, 14, body, { kind: ROBOT });
    // Half of each stride the foot stands and is left behind, and half of it swings forward.
    const step = (((walked / 0.34 + phase) % 1) + 1) % 1;
    const swings = step > 0.5;
    const along = gait * 0.075 * (swings ? 4 * step - 3 : 1 - 4 * step);
    const foot = [along, gait * (swings ? 0.07 * Math.sin((step - 0.5) * 2 * Math.PI) : 0) - stand];
    const [reach, lean] = [Math.min(0.42, Math.hypot(...foot)), Math.atan2(foot[0], -foot[1])];
    const bend = Math.acos(reach / 0.426);
    const knee = [Math.sin(lean - bend) * 0.213, -Math.cos(lean - bend) * 0.213];
    for (const [from, to, half] of [[[0, 0], knee, 0.024], [knee, foot, 0.014]]) {
      const [p, q] = [at(f + from[0], s, stand + from[1]), at(f + to[0], s, stand + to[1])];
      const link = add(q, p, -1);
      box(add(p, link, 0.5), link.map((n) => n / 2), by(side, half), by(unit(cross(side, link)), half), from[0] ? DARK : body, ROBOT);
    }
  }
}

function barrier({ box }, { x, y, z: foot = 0, turn, long, deep, high, up }) {
  const [front, side] = ahead(turn);
  const at = (f, z) => add([x, y, z + foot + up], front, f);
  const top = high - 0.28;
  box(at(0, top + 0.13), front.map((n) => (n * long) / 2), [0, 0, 0.15], side.map((n) => -(n * deep) / 4), [0.9, 0.34, 0.07], STRIPES);
  box(at(0, 0.27), front.map((n) => (n * long) / 2), [0, 0, 0.12], side.map((n) => -(n * deep) / 4), [0.9, 0.34, 0.07], STRIPES);
  for (const f of [-long / 2 + 0.1, long / 2 - 0.1]) {
    box(at(f, high / 2), front.map((n) => n * 0.03), side.map((n) => n * 0.03), [0, 0, high / 2], METAL);
    box(at(f, 0.025), front.map((n) => n * 0.05), side.map((n) => (n * deep) * 1.3), [0, 0, 0.025], METAL);
  }
}

/* ---------- The eye ---------- */

/** Where a place in the hall is in the window, from an eye that may have moved a little to one side. The lowest part of
 *  the window, `foot` of its height, is left to the caption. */
export function sight(shape, [aside, over] = [0, 0], foot = 0) {
  const look = (from) => {
    const eye = add(MIDDLE, from);
    const forward = unit(add(MIDDLE, eye, -1));
    const right = unit(cross(forward, [0, 0, 1]));
    const up = cross(right, forward);
    return { eye, forward, right, up, see: (p) => [right, up, forward].map((way) => dot(add(p, eye, -1), way)) };
  };
  // The lens is chosen for an eye at rest, so that the hall doesn't swell and shrink as it moves.
  const rest = look(EYE);
  const flat = FRAME.map(rest.see).map(([x, y, deep]) => [x / deep, y / deep]);
  const [west, east] = [Math.min(...flat.map(([x]) => x)), Math.max(...flat.map(([x]) => x))];
  const [south, north] = [Math.min(...flat.map(([, y]) => y)), Math.max(...flat.map(([, y]) => y))];
  const zoom = Math.min((1.9 * shape) / (east - west), (1.9 - 2 * foot) / (north - south));
  const shift = [((east + west) / 2) * zoom / shape, ((north + south) / 2) * zoom - foot];

  const { eye, forward, right, up, see } = look(add(EYE, add(rest.right.map((n) => n * aside), rest.up, over)));
  const [near, far] = [8, 60];
  const depth = (far + near) / (far - near);
  const row = (way, k, more) => [0, 1, 2].map((i) => way[i] * k + forward[i] * more).concat(-dot(way, eye) * k - dot(forward, eye) * more);
  const deep = row(forward, 1, 0);
  const rows = [row(right, zoom / shape, -shift[0]), row(up, zoom, -shift[1]), deep.map((n, i) => n * depth - (i === 3 ? (2 * far * near) / (far - near) : 0)), deep];
  const matrix = new Float32Array(16);
  rows.forEach((r, i) => r.forEach((n, j) => (matrix[j * 4 + i] = n)));
  return {
    eye,
    matrix,
    zoom,
    see,
    /** From the window's left and top edge, as shares of its width and height. */
    place: (p) => {
      const [x, y, d] = see(p);
      return [0.5 + ((x / d) * zoom / shape - shift[0]) / 2, 0.5 - ((y / d) * zoom - shift[1]) / 2];
    },
  };
}

/* ---------- What is in the hall now ---------- */

function build(scene) {
  const made = shapes();
  hall(made, scene.aisles);
  for (const one of scene.barriers) if (one.up < 4) barrier(made, one);
  rover(made, scene.rover);
  if (scene.go1.there > 0) go1(made, scene.go1);
  return made.faces;
}

const LAMP = { rover: { high: 0.31 * SIZE, color: [1, 0.72, 0.42] }, go1: { high: 0.42 * SIZE, color: [0.5, 0.98, 0.86] } };

/** The two lamps, and what stands in their way. */
function lights({ rover: r, go1: g, barriers }) {
  const lamps = [
    { at: [r.x, r.y, LAMP.rover.high], color: LAMP.rover.color, power: r.lamp },
    { at: [g.x + 0.235 * SIZE * Math.cos(g.turn), g.y + 0.235 * SIZE * Math.sin(g.turn), g.z + LAMP.go1.high], color: LAMP.go1.color, power: g.lamp * g.there },
  ];
  const blocks = [SHELVES, ...barriers.filter((b) => b.up < 1).map((b) => ({ x: b.x, y: b.y, turn: b.turn, long: b.long / 2, deep: b.deep / 4, foot: (b.z ?? 0) + b.up, top: (b.z ?? 0) + b.high + b.up }))];
  blocks.push({ x: r.x, y: r.y, turn: r.turn, long: 0.2 * SIZE, deep: 0.14 * SIZE, foot: 0.06, top: 0.24 * SIZE, of: 0 });
  if (g.there > 0) blocks.push({ x: g.x, y: g.y, turn: g.turn, long: 0.25 * SIZE, deep: 0.06 * SIZE, foot: g.z + 0.24 * SIZE, top: g.z + 0.36 * SIZE, of: 1 });
  return { lamps, blocks: blocks.slice(0, BLOCKS) };
}

/* ---------- Drawn by the graphics card ---------- */

const BLOCKS = 7;

const VERTEX = `#version 300 es
in vec3 at; in vec3 normal; in vec3 color; in vec3 made;
uniform mat4 sight;
out vec3 P; out vec3 N; out vec3 C; out vec3 K;
void main() { P = at; N = normal; C = color; K = made; gl_Position = sight * vec4(at, 1.0); }`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec3 P; in vec3 N; in vec3 C; in vec3 K;
uniform vec3 eye, lampAt[2], lampIs[2], signAt[2], signIs[2], moon;
uniform vec4 stands[${BLOCKS}], reach[${BLOCKS}]; // x, y, and the way it faces; half its length and depth, foot and top
uniform int count;
uniform ivec2 carries; // the block that is each lamp's own robot
out vec4 color;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

// How much of a lamp can be seen past the blocks. In plan a block hides the stretch of the lamp between the outermost of
// its corners, seen from here; in height it has to reach the line of sight.
float seen(vec3 p, vec3 lamp, float wide, int own) {
  vec2 to = lamp.xy - p.xy;
  float far = length(to);
  vec2 way = to / max(far, 1e-4), side = vec2(-way.y, way.x);
  float open = 1.0;
  for (int i = 0; i < count; i++) {
    if (i == own) continue;
    vec2 mid = stands[i].xy - p.xy, u = stands[i].zw * reach[i].x, v = vec2(-stands[i].w, stands[i].z) * reach[i].y;
    vec2 q[4] = vec2[4](mid - u - v, mid + u - v, mid + u + v, mid - u + v);
    float low = 1e6, high = -1e6, first = 1e6, last = -1e6;
    for (int k = 0; k < 4; k++) {
      vec2 a = vec2(dot(q[k], way), dot(q[k], side)), b = vec2(dot(q[(k + 1) & 3], way), dot(q[(k + 1) & 3], side));
      if (max(a.x, b.x) < 0.01 || min(a.x, b.x) > far) continue;
      vec2 d = b - a;
      if (abs(d.x) > 1e-5) {
        float s = clamp((0.01 - a.x) / d.x, 0.0, 1.0), t = clamp((far - a.x) / d.x, 0.0, 1.0);
        vec2 from = a + d * min(s, t), end = a + d * max(s, t);
        a = from; b = end;
      }
      float m = a.y / max(a.x, 0.01) * far, n = b.y / max(b.x, 0.01) * far;
      low = min(low, min(m, n)); high = max(high, max(m, n));
      first = min(first, min(a.x, b.x)); last = max(last, max(a.x, b.x));
    }
    if (high < low) continue;
    float hidden = clamp((min(high, wide) - max(low, -wide)) / (2.0 * wide), 0.0, 1.0);
    float z0 = mix(p.z, lamp.z, first / far), z1 = mix(p.z, lamp.z, last / far);
    float over = smoothstep(reach[i].w - 0.03, reach[i].w + 0.05, min(z0, z1)), under = smoothstep(reach[i].z + 0.02, reach[i].z - 0.02, max(z0, z1));
    open *= 1.0 - hidden * hidden * (3.0 - 2.0 * hidden) * (1.0 - over) * (1.0 - under);
  }
  return open;
}

void main() {
  vec3 n = normalize(N), base = C, toEye = normalize(eye - P);
  bool isFloor = K.z > 0.5 && K.z < 1.5;
  float close = 1.0, gloss = 0.0;
  if (isFloor) {
    float worn = noise(P.xy * 1.3) * 0.5 + noise(P.xy * 5.1) * 0.3 + noise(P.xy * 23.0) * 0.2;
    vec2 joint = abs(fract(P.xy / 2.0 + vec2(0.5, 0.5)) - 0.5) * 2.0;
    vec2 fine = fwidth(P.xy);
    base *= 0.72 + 0.5 * worn;
    base *= 1.0 - 0.35 * max(1.0 - smoothstep(0.0, 0.012 + fine.x, joint.x), 1.0 - smoothstep(0.0, 0.012 + fine.y, joint.y));
    gloss = 0.35 + 0.5 * worn;
  }
  if (K.z > 1.5 && K.z < 2.5 && abs(n.z) < 0.5) {
    float stripe = fract((K.x + K.y) / 0.36);
    float soft = fwidth((K.x + K.y) / 0.36);
    base = mix(vec3(0.86, 0.85, 0.82), base, smoothstep(0.5 - soft, 0.5 + soft, stripe) * (1.0 - smoothstep(1.0 - soft, 1.0, stripe)));
  }
  if (K.z > 2.5 && K.z < 3.5) { color = vec4(pow(base, vec3(0.4545)), 1.0); return; }

  // Things that stand close by keep the sky's light away.
  for (int i = 0; i < count; i++) {
    vec2 q = P.xy - stands[i].xy;
    vec2 d = max(abs(vec2(dot(q, stands[i].zw), dot(q, vec2(-stands[i].w, stands[i].z)))) - reach[i].xy, 0.0);
    close *= 1.0 - 0.55 * exp(-length(d) * 5.0) * smoothstep(0.35, 0.0, P.z - reach[i].z) * step(0.5, n.z);
  }
  vec2 wall = vec2(4.9 - abs(P.x), 3.9 - P.y);
  float inside = step(0.0, min(wall.x, wall.y));
  close *= 1.0 - inside * 0.5 * exp(-min(wall.x, wall.y) * 2.6) * step(0.5, n.z);

  vec3 light = vec3(0.012, 0.017, 0.034) * (0.5 + 0.5 * n.z) * close;
  vec3 sheen = vec3(0.0);

  float up = dot(n, moon);
  if (up > 0.0) light += vec3(0.016, 0.026, 0.056) * up * seen(P + n * 0.01, P + moon * 24.0, 2.6, -1) * close;

  for (int i = 0; i < 2; i++) {
    if (lampIs[i].r + lampIs[i].b <= 0.0) continue;
    vec3 to = lampAt[i] - P;
    float d2 = dot(to, to), face = dot(n, to) / sqrt(d2);
    if (face <= 0.0) continue;
    float clear = seen(P + n * 0.012, lampAt[i], 0.07, carries[i]);
    // A lamp half a metre up only grazes a floor. In the hall the haze would carry it further, and so it does here.
    if (isFloor) face = face * 0.86 + 0.14;
    light += lampIs[i] * face * clear / (d2 + (K.z > 3.5 ? 2.0 : 0.55));
    if (gloss > 0.0) {
      vec3 h = normalize(normalize(to) + toEye);
      sheen += lampIs[i] * gloss * 0.5 * pow(max(dot(n, h), 0.0), 90.0) * clear / (sqrt(d2) + 0.4);
    }
  }
  for (int i = 0; i < 2; i++) {
    vec3 to = signAt[i] - P;
    float d2 = dot(to, to);
    light += signIs[i] * max(dot(n, to) / sqrt(d2), 0.0) / (d2 + 0.06) * smoothstep(2.6, 0.2, sqrt(d2));
  }

  vec3 c = base * light + sheen;
  c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14); // Narkowicz's fit of the ACES curve
  c = pow(clamp(c, 0.0, 1.0), vec3(0.4545));
  color = vec4(c + (hash(gl_FragCoord.xy * 0.731) - 0.5) / 160.0, 1.0);
}`;

const SPARK_VERTEX = `#version 300 es
in vec3 at; in vec4 color; in float size;
uniform mat4 sight; uniform float scale;
out vec4 C;
void main() { C = color; gl_Position = sight * vec4(at, 1.0); gl_PointSize = size * scale / gl_Position.w; }`;

const SPARK_FRAGMENT = `#version 300 es
precision mediump float;
in vec4 C; out vec4 color;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  // A glow adds to what is behind it, and a dot covers it.
  bool glow = C.a < 0.0;
  float a = glow ? -C.a * pow(max(1.0 - d, 0.0), 2.4) : C.a * smoothstep(1.0, 0.6, d);
  color = vec4(C.rgb * a, glow ? 0.0 : a);
}`;

function program(gl, vertex, fragment) {
  const made = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(made, shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader));
  }
  gl.linkProgram(made);
  if (!gl.getProgramParameter(made, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(made));
  return { made, at: (name) => gl.getUniformLocation(made, name), input: (name) => gl.getAttribLocation(made, name) };
}

function byCard(canvas, gl) {
  const solid = program(gl, VERTEX, FRAGMENT);
  const spark = program(gl, SPARK_VERTEX, SPARK_FRAGMENT);
  const inputs = (into, buffer, parts) => {
    const array = gl.createVertexArray();
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const stride = parts.reduce((sum, [, n]) => sum + n, 0) * 4;
    let from = 0;
    for (const [name, n] of parts) {
      gl.enableVertexAttribArray(into.input(name));
      gl.vertexAttribPointer(into.input(name), n, gl.FLOAT, false, stride, from);
      from += n * 4;
    }
    return array;
  };
  const buffers = [gl.createBuffer(), gl.createBuffer()];
  const solids = inputs(solid, buffers[0], [["at", 3], ["normal", 3], ["color", 3], ["made", 3]]);
  const sparks = inputs(spark, buffers[1], [["at", 3], ["color", 4], ["size", 1]]);

  return (scene, view) => {
    const corners = [];
    for (const { corners: all, normal, color, kind } of build(scene)) {
      for (let i = 1; i < all.length - 1; i++) for (const { at, on } of [all[0], all[i], all[i + 1]]) corners.push(...at, ...normal, ...color, ...on, kind);
    }
    const { lamps, blocks } = lights(scene);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0.012, 0.016, 0.034, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.useProgram(solid.made);
    gl.uniformMatrix4fv(solid.at("sight"), false, view.matrix);
    gl.uniform3fv(solid.at("eye"), view.eye);
    gl.uniform3fv(solid.at("moon"), unit([-0.35, 0.25, 0.95]));
    gl.uniform3fv(solid.at("lampAt"), lamps.flatMap((l) => l.at));
    gl.uniform3fv(solid.at("lampIs"), lamps.flatMap((l) => l.color.map((n) => n * n * l.power * 2.4)));
    gl.uniform3fv(solid.at("signAt"), [SIGN.bay.x, SIGN.bay.y - 0.42, SIGN.bay.z + 0.62, SIGN.upper.x - 0.42, SIGN.upper.y, SIGN.upper.z + 0.55]);
    gl.uniform3fv(solid.at("signIs"), scene.signs.flatMap((s) => [1, 0.74, 0.46].map((n) => n * (0.16 + s * 1.5))));
    gl.uniform4fv(solid.at("stands"), blocks.flatMap((b) => [b.x, b.y, Math.cos(b.turn), Math.sin(b.turn)]));
    gl.uniform4fv(solid.at("reach"), blocks.flatMap((b) => [b.long, b.deep, b.foot, b.top]));
    gl.uniform1i(solid.at("count"), blocks.length);
    gl.uniform2i(solid.at("carries"), ...[0, 1].map((n) => blocks.findIndex((b) => b.of === n)));
    gl.bindVertexArray(solids);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0]);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(corners), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, corners.length / 12);

    const glows = lamps.filter((l) => l.power > 0).map((l) => ({ at: l.at, color: l.color, glow: Math.min(1, l.power) * 0.5, size: 2.4 }));
    const [behind, over] = [scene.sparks.filter((s) => !s.over).concat(glows), scene.sparks.filter((s) => s.over)];
    const points = [...behind, ...over].flatMap(({ at, color, alpha = 1, glow, size }) => [...at, ...color, glow ? -glow : alpha, size]);
    if (!points.length) return;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.useProgram(spark.made);
    gl.uniformMatrix4fv(spark.at("sight"), false, view.matrix);
    gl.uniform1f(spark.at("scale"), (canvas.height * view.zoom) / 2);
    gl.bindVertexArray(sparks);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[1]);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.POINTS, 0, behind.length);
    // What the laser has met is shown through whatever stands before it.
    gl.disable(gl.DEPTH_TEST);
    gl.drawArrays(gl.POINTS, behind.length, over.length);
    gl.depthMask(true);
  };
}

/* ---------- Painted without it ---------- */

function byHand(canvas) {
  const pen = canvas.getContext("2d");
  const ink = (rgb, k = 1) => `rgb(${rgb.map((n) => Math.round(255 * Math.min(1, n * k) ** 0.4545)).join(" ")})`;
  return (scene, view) => {
    const { width, height } = canvas;
    const at = (p) => view.place(p).map((n, i) => n * (i ? height : width));
    const { lamps } = lights(scene);
    const [floor, ...faces] = build(scene);
    pen.fillStyle = ink([0.012, 0.016, 0.034]);
    pen.fillRect(0, 0, width, height);
    const draw = ({ corners }, fill) => {
      pen.fillStyle = fill;
      pen.beginPath();
      for (const { at: p } of corners) pen.lineTo(...at(p));
      pen.fill();
    };
    draw(floor, ink([0.03, 0.04, 0.07]));
    for (const { at: p, color, power } of lamps) {
      if (!power) continue;
      const [x, y] = at([p[0], p[1], 0]);
      const pool = pen.createRadialGradient(x, y, 0, x, y, width * 0.42);
      pool.addColorStop(0, `rgb(${color.map((n) => n * 235).join(" ")} / 0.7)`);
      pool.addColorStop(0.35, `rgb(${color.map((n) => n * 235).join(" ")} / 0.2)`);
      pool.addColorStop(1, "transparent");
      draw(floor, pool);
    }
    const middle = ({ corners }) => corners.reduce((sum, c) => add(sum, c.at, 1 / corners.length), [0, 0, 0]);
    faces.map((face) => ({ face, mid: middle(face) }))
      .filter(({ face, mid }) => dot(face.normal, add(view.eye, mid, -1)) > 0)
      .sort((a, b) => view.see(b.mid)[2] - view.see(a.mid)[2])
      .forEach(({ face, mid }) => {
        let light = 0.06 + 0.07 * Math.max(0, face.normal[2]);
        for (const { at: p, power } of lamps) {
          const to = add(p, mid, -1);
          light += (power * 1.6 * Math.max(0, dot(face.normal, unit(to)))) / (dot(to, to) + 0.6);
        }
        draw(face, ink(face.color, face.kind === LIT ? 1 : light));
      });
    pen.globalCompositeOperation = "lighter";
    for (const { at: p, color, alpha = 1, glow, size } of scene.sparks) {
      const [x, y] = at(p);
      pen.fillStyle = `rgb(${color.map((n) => n * 255).join(" ")} / ${glow ? glow * 0.3 : alpha})`;
      pen.beginPath();
      pen.arc(x, y, ((glow ? size / 4 : size) * height * view.zoom) / view.see(p)[2] / 4, 0, 7);
      pen.fill();
    }
    pen.globalCompositeOperation = "source-over";
  };
}

/** Opens the window. `draw` takes what is in the hall and where the eye is, and says where things are in the window. */
export function openHall(canvas) {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "low-power" });
  let paint = null;
  if (gl) {
    paint = byCard(canvas, gl);
    canvas.addEventListener("webglcontextlost", (event) => (event.preventDefault(), (paint = null)));
    canvas.addEventListener("webglcontextrestored", () => ((paint = byCard(canvas, gl)), canvas.dispatchEvent(new Event("again"))));
  } else paint = byHand(canvas);
  return {
    draw(scene, aside, { coarser = 1, foot = 0 } = {}) {
      const { clientWidth, clientHeight } = canvas;
      const sharp = Math.min(devicePixelRatio || 1, 2) / coarser;
      const [width, height] = [clientWidth, clientHeight].map((n) => Math.max(1, Math.round(n * sharp)));
      if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
      const view = sight(clientWidth / clientHeight || 1, aside, foot);
      paint?.(scene, view);
      return view.place;
    },
  };
}
