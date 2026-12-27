// One mission in Lattice's hall, with the reader as the person who has to approve it. The laser scan and the paths are the
// recorded ones (tools/lattice/floor.mjs). Which way to go, and whether there is one, is worked out on the spot by
// Lattice's own planner, whatever the reader closes.

import { ground, openHall, SIGN } from "./hall.js";
import { openPlanner } from "./planner.js";

const DIRECT = "bay_to_transfer";
const WEST = "west_bypass_to_transfer";
const STAIRS = "stairs_to_upper";
const HOLD = 46.8; // seconds the stopped rover's order had left to run, on record
const FASTER = { [DIRECT]: 5.2, [WEST]: 8, climb: 3.6 };
// In their two simulators the robots met almost in one spot. Larger than life they need more room, so the rover stops
// this far short of the end of its path, and the quadruped waits this far along its own.
const APART = { rover: 0.42, go1: 0.36 };
const REST = 0.16; // how bright the lamp of a robot is that only waits
const WARM = [1, 0.8, 0.52];
const COOL = [0.5, 1, 0.88];

const calm = matchMedia("(prefers-reduced-motion: reduce)");
const mix = (a, b, t) => a + (b - a) * t;
const soft = (t) => t * t * (3 - 2 * t);
const even = (t) => t;
const metres = (n) => `${n.toFixed(1)} m`;

/** Where a recorded robot was at a moment, and how far it had come. */
export function along(all, { skip = 0, short = 0 } = {}) {
  const walk = [0];
  for (let i = 1; i < all.length; i++) walk.push(walk[i - 1] + Math.hypot(all[i][1] - all[i - 1][1], all[i][2] - all[i - 1][2]));
  const path = all.filter((_, i) => walk[i] >= skip && walk[i] <= walk.at(-1) - short).map(([t, ...rest], _, [[first]]) => [t - first, ...rest]);
  const gone = [0];
  for (let i = 1; i < path.length; i++) gone.push(gone[i - 1] + Math.hypot(path[i][1] - path[i - 1][1], path[i][2] - path[i - 1][2]));
  const lasts = path.at(-1)[0];
  return {
    lasts,
    at(time) {
      const t = Math.min(Math.max(time, 0), lasts);
      const i = Math.max(1, path.findIndex(([when]) => when >= t));
      const [a, b] = [path[i - 1], path[i]];
      const u = (t - a[0]) / (b[0] - a[0] || 1);
      const walked = mix(gone[i - 1], gone[i], u);
      return { x: mix(a[1], b[1], u), y: mix(a[2], b[2], u), turn: mix(a[3], b[3], u), walked, share: walked / gone.at(-1) };
    },
  };
}

export async function initFloor(root) {
  const [record, ask] = await Promise.all([
    fetch(new URL("../../data/lattice-floor.json", import.meta.url)).then((r) => r.json()),
    fetch(new URL("../../wasm/lattice-planner.wasm", import.meta.url)).then(openPlanner),
  ]);
  const canvas = root.querySelector("[data-hall]");
  const said = root.querySelector("[data-said]");
  const act = root.querySelector("[data-act]");
  const leave = root.querySelector("[data-leave]");
  const closers = [...root.querySelectorAll("[data-close]")];

  const place = (id) => record.map.places.find((p) => p.id === id).pose;
  const runs = Object.fromEntries(Object.entries(record.runs).map(([aisle, { rover, go1 }]) => [aisle, { rover: along(rover, { short: APART.rover }), go1: along(go1, { skip: APART.go1 }) }]));
  const start = runs[WEST].rover.at(0);
  const wait = runs[WEST].go1.at(0);
  const { barrier } = record;
  const spots = {
    [DIRECT]: { ...barrier, turn: 0 },
    [WEST]: { ...barrier, x: -0.72, y: 0.4, turn: 0.61, long: 1.15 },
    [STAIRS]: { ...barrier, x: 2.62, y: -2, z: 0.1, turn: Math.PI / 2, long: 1.6 },
  };

  const scene = {
    aisles: record.map.segments.filter((s) => s.id !== STAIRS).map((s) => [s.from, s.to].map((id) => [place(id).x, place(id).y])),
    rover: { ...start, lamp: 1 },
    go1: { ...wait, z: 0, walked: 0, gait: 0, lamp: REST, there: 1 },
    barriers: Object.values(spots).map((s) => ({ ...s, up: 9 })),
    signs: [0, 0],
    sparks: [],
  };
  const stands = Object.fromEntries(Object.keys(spots).map((aisle, i) => [aisle, scene.barriers[i]]));

  const closed = new Set([DIRECT]);
  stands[DIRECT].up = 0;
  let here = true; // the quadruped
  let phase = "still";
  let plan = null;
  let turn = 0; // whichever began last is the one that goes on

  /* ---------- What moves ---------- */

  const hall = openHall(canvas);
  const acts = new Map(); // by name, so that a barrier on its way up can be called back down
  const eye = { want: [0, 0], at: [0, 0] };
  let where = null; // places in the window, as last drawn
  let foot = 0; // the share of the window that the caption stands in front of
  let inView = false;
  let frame = 0;
  let last = 0;
  let coarse = 1;
  let slow = 0;

  const wake = () => (frame ||= inView ? requestAnimationFrame(tick) : 0);
  function tick(now) {
    frame = 0;
    const gone = last ? now - last : 16;
    last = now;
    for (const [name, one] of [...acts]) {
      one.gone += Math.min(gone, 50);
      const t = Math.min(1, one.gone / one.lasts);
      one.each(one.ease(t));
      if (t < 1) continue;
      acts.delete(name);
      one.done();
    }
    const left = Math.hypot(eye.want[0] - eye.at[0], eye.want[1] - eye.at[1]);
    const near = 1 - Math.exp(-Math.min(gone, 50) / 160);
    eye.at = left < 0.004 ? [...eye.want] : eye.at.map((n, i) => mix(n, eye.want[i], near));
    const moving = acts.size > 0 || left >= 0.004;
    // A card that can't keep up draws less finely while things move, and finely again once they stand.
    slow = gone > 40 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 6 && coarse < 2.5) [coarse, slow] = [coarse * 1.35, 0];
    draw(moving ? coarse : 1);
    if (moving) wake();
    else last = 0;
  }

  function move(name, lasts, each, ease = soft) {
    if (calm.matches) {
      each(1);
      wake();
      return Promise.resolve();
    }
    return new Promise((done) => {
      acts.set(name, { gone: 0, lasts, each, ease, done });
      wake();
    });
  }

  const scan = { turned: 0, bright: 0 };
  const route = { dots: [], shown: 0, lit: 0, eaten: 0 };
  let photo = null;

  function draw(coarser) {
    const sparks = [];
    if (scan.bright > 0) {
      const { x, y, from, step, ranges } = record.scan;
      ranges.forEach((far, i) => {
        const behind = scan.turned * (ranges.length + 24) - i;
        if (behind < 0) return;
        const angle = from + i * step;
        const at = [x + far * Math.cos(angle), y + far * Math.sin(angle), 0.31];
        // Two of the walls are behind whoever looks through the window.
        if (at[0] < -4.6 || at[1] < -3.6) return;
        const stops = far < 1.4 && at[1] < 1.75;
        const fresh = Math.max(0, 1 - behind / 24);
        sparks.push({ at, color: stops ? [1, 0.36, 0.14] : [0.36, 0.86, 0.95], alpha: scan.bright * (stops ? 1 : 0.62 + 0.38 * fresh), size: (stops ? 0.075 : 0.09) + 0.06 * fresh, over: stops });
      });
      if (scan.turned < 1) {
        const i = Math.min(ranges.length - 1, Math.floor(scan.turned * (ranges.length + 24)));
        for (let r = 0.3; r < ranges[i]; r += 0.16) sparks.push({ at: [x + r * Math.cos(from + i * step), y + r * Math.sin(from + i * step), 0.31], color: [0.36, 0.86, 0.95], glow: 0.35, size: 0.44 });
      }
    }
    for (const { at, share, mine } of route.dots) {
      const rest = mine ? (share < route.eaten ? 0 : 1) : 1;
      const come = Math.min(1, Math.max(0, (route.shown * 1.25 - (mine ? share * 0.7 : 0.7 + share * 0.3)) * 6));
      if (rest * come <= 0) continue;
      const color = [1, 0.96, 0.88].map((n, i) => mix(n, (mine ? WARM : COOL)[i], route.lit));
      sparks.push({ at, color, alpha: come * (0.72 + 0.28 * route.lit), size: 0.1 + 0.045 * route.lit });
    }
    if (photo) sparks.push({ at: photo, color: [1, 0.95, 0.85], size: 0.3 }, { at: photo, color: WARM, glow: 0.9, size: 2.2 });
    scene.sparks = sparks;
    where = hall.draw(scene, eye.at, { coarser, foot });
  }

  /* ---------- What there is to say ---------- */

  function say(words) {
    if (said.textContent !== words) said.textContent = words;
  }
  /** The one button, for whatever is to be decided now. Without an order it can't be pressed, and says what goes on. */
  function offer(words, ready) {
    act.textContent = words;
    act.setAttribute("aria-disabled", String(!ready));
    act.hidden = !words;
  }

  /* ---------- The plan ---------- */

  function ways(shut, robots) {
    return ask({ map: record.map, request: record.request, candidates: robots, blocked_segments: [...shut] });
  }
  const straight = ways([], record.robots).Ok.distance_m;

  /** Asks the planner about the floor as it is, and lays out its answer. */
  function think() {
    const answer = ways(closed, record.robots.slice(0, here ? 2 : 1));
    plan = answer.Ok ?? null;
    Object.assign(route, { dots: [], shown: 0, lit: 0, eaten: 0 });
    if (!plan) return answer.Err;
    for (const mine of [true, false]) {
      const legs = plan.legs.filter((leg) => (leg.body_id === plan.source_body_id) === mine);
      const long = legs.reduce((sum, leg) => sum + leg.distance_m, 0);
      let gone = 0;
      for (const { from_pose: a, to_pose: b, distance_m } of legs) {
        const count = Math.round(distance_m / 0.17);
        for (let i = gone ? 1 : 0; i <= count; i++) {
          const [x, y] = [mix(a.x, b.x, i / count), mix(a.y, b.y, i / count)];
          route.dots.push({ at: [x, y, ground(x, y) + 0.03], share: (gone + (distance_m * i) / count) / long, mine });
        }
        gone += distance_m;
      }
    }
    return null;
  }

  function decide() {
    const refused = think();
    if (refused) {
      phase = "no";
      say(refused.code === "no_capable_body" ? "No robot on the floor can climb the stairs. The whole mission is planned before it starts, so the rover isn’t sent either." : "Every way to the second sign is closed. Lattice says so, and sends nobody.");
      offer("", false);
      wake();
      return;
    }
    phase = "ready";
    const longer = plan.distance_m - straight;
    say(longer > 0.05 ? `The way round is ${metres(longer)} longer. The first photo stays, and only the rest is planned again. Nothing moves until you approve it.` : `The direct aisle is free, and the whole way is ${metres(plan.distance_m)}. Nothing moves until you approve it.`);
    offer(longer > 0.05 ? "Approve the detour" : "Approve the route", true);
    move("route", 900, (t) => (route.shown = t), even);
  }

  /* ---------- The mission ---------- */

  const flash = (sign) => move(`sign ${sign}`, 700, (t) => (scene.signs[sign] = t < 0.25 ? t * 4 : mix(1, 0.3, (t - 0.25) / 0.75)), even);

  /** The recorded story from its beginning: the first sign, the laser's look round, and the aisle that is closed. */
  async function setOut() {
    const mine = ++turn;
    phase = "out";
    say("The rover photographs the first sign. The second is at the top of the stairs.");
    offer("The rover sets out", false);
    await flash(0);
    if (mine !== turn) return;
    Object.assign(scan, { turned: 0, bright: 1 });
    await move("scan", 1100, (t) => (scan.turned = t), even);
    if (mine !== turn) return;
    say("Its laser finds the aisle closed, and it stops. A way round is ready at once, but it has to wait until the rover’s old order has run out.");
    think();
    move("route", 900, (t) => (route.shown = t), even);
    await move("hold", 4200, (t) => offer(`Opens in ${(HOLD * (1 - t)).toFixed(1)} s`, false), even);
    if (mine === turn) decideAgain();
  }
  /** The same, with the detour already on the floor. */
  function decideAgain() {
    decide();
    acts.delete("route");
    route.shown = 1;
  }

  async function drive() {
    const mine = ++turn;
    phase = "going";
    const run = runs[plan.legs[0].segment_id === DIRECT ? DIRECT : WEST];
    say("The rover takes its part of the route, as far as the stairs.");
    offer("The rover is on its way", false);
    move("scan", 900, (t) => (scan.bright = Math.min(scan.bright, 1 - t)));
    move("lit", 400, (t) => (route.lit = t));
    const speed = plan.legs[0].segment_id === DIRECT ? FASTER[DIRECT] : FASTER[WEST];
    await move("drive", (run.rover.lasts / speed) * 1000, (t) => {
      const at = run.rover.at(t * run.rover.lasts);
      Object.assign(scene.rover, { x: at.x, y: at.y, turn: at.turn });
      route.eaten = at.share + 0.01;
    }, even);
    if (mine !== turn) return;
    phase = "change";
    say("The rover has wheels, and can’t climb. The quadruped can, and it’s waiting here. Whether it takes over is up to you, too.");
    offer("Approve the handoff", true);
  }

  async function climb() {
    const mine = ++turn;
    phase = "climbing";
    const run = runs[plan.legs[0].segment_id === DIRECT ? DIRECT : WEST].go1;
    say("It gets the rover’s photo and checks it first. Then it climbs.");
    offer("The quadruped takes over", false);
    const [from, to] = [[scene.rover.x, scene.rover.y, 0.5], [scene.go1.x + 0.38, scene.go1.y, 0.7]];
    await move("photo", 800, (t) => {
      photo = t < 1 ? [mix(from[0], to[0], t), mix(from[1], to[1], t), mix(from[2], to[2], t) + Math.sin(t * Math.PI) * 0.5] : null;
    });
    if (mine !== turn) return;
    move("lamps", 700, (t) => {
      scene.rover.lamp = mix(1, REST, t);
      scene.go1.lamp = mix(REST, 1, t);
    });
    await move("climb", (run.lasts / FASTER.climb) * 1000, (t) => {
      const at = run.at(t * run.lasts);
      const gait = Math.min(1, t * 12, (1 - t) * 12);
      Object.assign(scene.go1, { x: at.x, y: at.y, turn: at.turn, walked: at.walked, z: ground(at.x, at.y), gait });
      for (const dot of route.dots) if (!dot.mine && dot.share < at.share + 0.12) dot.share = 9;
    }, even);
    if (mine !== turn) return;
    await flash(1);
    if (mine !== turn) return;
    phase = "done";
    say("Both signs are photographed. Two robots did it, one after the other, and nothing was done twice.");
    offer("Run it again", true);
  }

  /** Lights out, everybody back to where they started, and lights on. */
  async function home() {
    const mine = ++turn;
    for (const name of ["scan", "hold", "route", "lit", "drive", "photo", "lamps", "climb", "sign 0", "sign 1"]) acts.delete(name);
    photo = null;
    const at = { ...scene.rover };
    const away = Math.hypot(at.x - start.x, at.y - start.y) > 0.05 || scene.go1.x > wait.x + 0.05;
    scan.bright = 0;
    Object.assign(route, { dots: [], shown: 0 });
    if (away) {
      const lamps = [scene.rover.lamp, scene.go1.lamp];
      await move("dark", 260, (t) => ([scene.rover.lamp, scene.go1.lamp] = lamps.map((n) => n * (1 - t))));
      if (mine !== turn) return false;
    }
    Object.assign(scene.rover, start);
    Object.assign(scene.go1, { ...wait, z: 0, walked: 0, gait: 0, lamp: REST });
    scene.signs = [0.3, 0];
    move("dark", 320, (t) => (scene.rover.lamp = t));
    return true;
  }

  /** Something on the floor has changed, so whatever was planned for it no longer holds. */
  async function changed() {
    offer("", false);
    if (await home()) decide();
  }

  act.addEventListener("click", async () => {
    if (act.getAttribute("aria-disabled") === "true") return;
    if (phase === "ready") drive();
    else if (phase === "change") climb();
    else if (phase === "done" && (await home())) closed.has(DIRECT) && !closed.has(WEST) && !closed.has(STAIRS) && here ? setOut() : decide();
  });

  function toggle(aisle) {
    const shut = !closed.has(aisle);
    if (shut) closed.add(aisle);
    else closed.delete(aisle);
    closers.find((b) => b.dataset.close === aisle).setAttribute("aria-pressed", String(shut));
    const one = stands[aisle];
    const from = Math.min(one.up, 6);
    move(`barrier ${aisle}`, shut ? 420 : 380, (t) => (one.up = shut ? mix(from, 0, t) : t < 1 ? mix(from, 6, t) : 9), (t) => t * t);
    changed();
  }

  let walks = 0;
  async function lead(back) {
    here = back;
    leave.textContent = back ? "Take the quadruped away" : "Bring the quadruped back";
    const mine = ++walks;
    const settled = changed();
    await settled;
    if (mine !== walks) return;
    const one = scene.go1;
    one.there = 1;
    const far = 4.4;
    // It walks out by the south of the hall, and comes back the way it went.
    await move("walk", 1500, (t) => {
      const out = back ? 1 - t : t;
      const facing = Math.min(1, out * 9);
      Object.assign(one, { y: wait.y - far * Math.max(0, out - 0.08) / 0.92, turn: mix(0, back ? 1.571 : -1.571, facing), walked: out * far * (back ? -1 : 1), gait: Math.min(1, out * 10) });
    }, even);
    if (mine === walks) Object.assign(one, back ? { ...wait, walked: 0, gait: 0 } : { there: 0 });
    wake();
  }

  for (const button of closers) button.addEventListener("click", () => toggle(button.dataset.close));
  leave.addEventListener("click", () => lead(!here));

  /* ---------- The window ---------- */

  // The places where a barrier can stand can be pressed in the picture as well.
  const under = ({ clientX, clientY }) => {
    const box = canvas.getBoundingClientRect();
    if (!where || !box.width) return null;
    const near = Object.entries(spots).map(([aisle, { x, y }]) => {
      const [u, v] = where([x, y, 0.3]);
      return { aisle, far: Math.hypot(u * box.width - (clientX - box.left), v * box.height - (clientY - box.top)) };
    }).sort((a, b) => a.far - b.far)[0];
    return near.far < 34 ? near.aisle : null;
  };
  canvas.addEventListener("click", (event) => {
    const aisle = under(event);
    if (aisle) toggle(aisle);
  });
  // Whoever moves in front of a window sees something else through it.
  addEventListener("pointermove", (event) => {
    if (!inView || event.pointerType !== "mouse" || calm.matches) return;
    const box = canvas.getBoundingClientRect();
    const share = (at, from, size) => Math.max(-1, Math.min(1, ((at - from) / size - 0.5) * 1.4));
    eye.want = [share(event.clientX, box.left, box.width) * 1.5, share(event.clientY, box.top, box.height) * -0.8];
    if (event.target === canvas) canvas.style.cursor = under(event) ? "pointer" : "";
    wake();
  }, { passive: true });
  canvas.addEventListener("again", wake);
  const caption = root.querySelector("[data-caption]");
  new ResizeObserver(() => {
    const { position, minHeight } = getComputedStyle(caption);
    foot = position === "absolute" ? parseFloat(minHeight) / canvas.clientHeight : 0;
    wake();
  }).observe(canvas);

  offer("The rover sets out", false);
  for (const button of closers) button.setAttribute("aria-pressed", String(closed.has(button.dataset.close)));
  root.classList.add("floor--live");
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    if (!inView) return;
    last = 0;
    wake();
  }, { rootMargin: "80px" }).observe(canvas);
  new IntersectionObserver(([entry], watch) => {
    if (!entry.isIntersecting) return;
    watch.disconnect();
    if (phase === "still") setOut();
  }, { threshold: 0.45 }).observe(canvas);

  return { SIGN, scene };
}
