// Two of the services my team ran at the bank, as the pneumatic tubes of a drive-through. The customer's page asks once;
// the aggregator asks every system and sends back one answer; and the event adapter passes on each step as it happens.
// Take the two away, and the page has to do all of that itself. The shape is real. The pace is made up, and so is how
// many systems there are.

import { lineOf, rounded, trace } from "./line.js";

const SPEED = 520; // pixels a second
const HOLD = [0.5, 1.1, 1.7, 0.8]; // seconds that each system takes to answer
const STEPS = [1.5, 1.7, 1.6]; // seconds from one status to the next
const STATUS = ["Received", "In review", "Approved", "Open"];
const NUMBER = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const RED = "#9c2b1c";
const TEAL = "#0a6b67";

const calm = matchMedia("(prefers-reduced-motion: reduce)");
const count = (n, one, many) => `${NUMBER[n] ?? n} ${n === 1 ? one : many}`;

export function initTubes(root) {
  const find = (name) => root.querySelector(`[data-tubes-${name}]`);
  const [canvas, said, go, swap, status, asks, refreshes] = ["canvas", "said", "go", "swap", "status", "asks", "refreshes"].map(find);
  const plates = Object.fromEntries(["kafka", "gathers", "tells", "page"].map((name) => [name, find(name)]));
  const systems = [...root.querySelectorAll("[data-tubes-system]")];
  const rows = [...root.querySelectorAll("[data-tubes-row]")];
  const pen = canvas.getContext("2d");

  let both = true; // the two services are on the wall
  let phase = "still"; // still, asking, waiting or open
  let known = 0; // how far the application is, as the bank knows it
  let shown = -1; // and as the page does
  let asked = 0;
  let refreshed = 0;
  let same = false; // the last refresh brought nothing new
  let capsules = [];
  let timers = [];

  /* ----- The tubes ----- */

  let size = null;
  let pipes = {};
  const layers = {};
  let mix = 1; // how far the tubes that are there now have taken the place of the others

  function lay() {
    const box = canvas.getBoundingClientRect();
    if (!box.width) return;
    const ratio = Math.min(devicePixelRatio || 1, 2.5);
    const { width: w, height: h } = box;
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    const at = (element) => {
      // Where it hangs, also when it has just fallen off.
      let [x, y, e] = [0, 0, element];
      for (; e && e !== canvas.offsetParent; e = e.offsetParent) [x, y] = [x + e.offsetLeft, y + e.offsetTop];
      [x, y] = [x - canvas.offsetLeft, y - canvas.offsetTop];
      return { l: x, t: y, r: x + element.offsetWidth, b: y + element.offsetHeight, x: x + element.offsetWidth / 2, y: y + element.offsetHeight / 2 };
    };
    const { kafka, gathers, tells, page } = Object.fromEntries(Object.entries(plates).map(([name, plate]) => [name, at(plate)]));
    const from = systems.map(at);
    const tall = page.t > gathers.b;
    size = { w, h, ratio, tall };
    // Four tubes side by side, which part on their way to the four systems.
    const lane = (i) => (i - (systems.length - 1) / 2) * (tall ? 22 : 19.5);
    const part = (i, start) => {
      const curve = [];
      for (let k = 0; k <= 24; k++) {
        const t = k / 24;
        const s = t * t * (3 - 2 * t);
        curve.push(tall
          ? [gathers.x + lane(i) + (from[i].x - gathers.x - lane(i)) * s, gathers.t + 6 + (from[i].b - 6 - gathers.t - 6) * t]
          : [gathers.l + 6 + (from[i].r - 6 - gathers.l - 6) * t, gathers.y + lane(i) + (from[i].y - gathers.y - lane(i)) * s]);
      }
      return lineOf(start ? [start, ...curve] : curve);
    };
    const wide = (points) => Object.assign(lineOf(rounded(points, 18)), { thick: 24 });
    pipes = {
      up: wide(tall ? [[page.x, page.t + 6], [page.x, gathers.b - 6]] : [[page.l + 6, gathers.y], [gathers.r - 6, gathers.y]]),
      ask: systems.map((_, i) => Object.assign(part(i), { thick: 16 })),
      hear: wide(tall ? [[kafka.x, kafka.t + 6], [tells.x, tells.b - 6]] : [[kafka.r - 6, kafka.y], [tells.l + 6, kafka.y]]),
      push: wide(tall ? [[tells.x, tells.t + 6], [tells.x, page.b - 6]] : [[tells.r - 6, tells.y], [page.l + 6, tells.y]]),
      direct: systems.map((_, i) => Object.assign(part(i, tall ? [gathers.x + lane(i), page.t + 6] : [page.l + 6, gathers.y + lane(i)]), { thick: 16 })),
      open: Object.assign(wide(tall ? [[kafka.x, kafka.t + 6], [kafka.x, kafka.t - 34]] : [[kafka.r - 6, kafka.y], [kafka.r + 64, kafka.y]]), { ends: "open" }),
    };
    layers.with = paint([pipes.up, ...pipes.ask, pipes.hear, pipes.push]);
    layers.without = paint([...pipes.direct, pipes.open]);
  }

  /** The same line, moved toward the light by a share of the tube's thickness. */
  function beside({ shape, thick, long, at }, share) {
    const { turn } = at(long / 2);
    const side = Math.sin(turn) * 0.4 - Math.cos(turn) * 0.9 > 0 ? 1 : -1; // it comes from above, and a little from the left
    return {
      shape: shape.map(([x, y], i) => {
        const [[ax, ay], [bx, by]] = [shape[Math.max(0, i - 1)], shape[Math.min(shape.length - 1, i + 1)]];
        const span = Math.hypot(bx - ax, by - ay) || 1;
        return [x - ((by - ay) / span) * thick * share * side, y + ((bx - ax) / span) * thick * share * side];
      }),
    };
  }

  /** The glass behind the capsules and the glass in front of them, drawn once for a size. */
  function paint(all) {
    const { w, h, ratio } = size;
    const style = getComputedStyle(root);
    const sheet = () => {
      const s = document.createElement("canvas");
      s.width = Math.round(w * ratio);
      s.height = Math.round(h * ratio);
      const p = s.getContext("2d");
      p.scale(ratio, ratio);
      p.lineJoin = "round";
      return [s, p];
    };
    const stroke = (p, pipe, color, thick, dx = 0, dy = 0) => {
      p.save();
      p.translate(dx, dy);
      p.strokeStyle = color;
      p.lineWidth = thick;
      trace(p, pipe);
      p.restore();
    };
    const [dx, dy] = ["--dx", "--dy"].map((name) => Number.parseFloat(style.getPropertyValue(name)) || 0);
    const [back, b] = sheet();
    for (const pipe of all) for (const more of [8, 5, 2]) stroke(b, pipe, "rgb(14 18 28 / 0.07)", pipe.thick + more, dx * 0.16, dy * 0.3 + 4);
    for (const pipe of all) {
      stroke(b, pipe, "rgb(58 84 80 / 0.34)", pipe.thick);
      stroke(b, pipe, "rgb(226 238 232 / 0.62)", pipe.thick - 6);
    }
    const [front, f] = sheet();
    const [rims, r] = sheet();
    for (const pipe of all) stroke(r, pipe, "rgb(44 56 54 / 0.8)", pipe.thick);
    r.globalCompositeOperation = "destination-out";
    for (const pipe of all) stroke(r, pipe, "#000", pipe.thick - 2);
    f.setTransform(1, 0, 0, 1, 0, 0);
    f.drawImage(rims, 0, 0);
    f.setTransform(ratio, 0, 0, ratio, 0, 0);
    for (const pipe of all) {
      const { thick, long } = pipe;
      stroke(f, beside(pipe, -0.3), "rgb(255 255 255 / 0.34)", thick * 0.09);
      stroke(f, beside(pipe, 0.25), "rgb(255 255 255 / 0.92)", thick * 0.14);
      // Brass where the glass goes into a box, and where two lengths of it meet.
      const lengths = Math.max(1, Math.round(long / 190));
      const [first, wide] = long < 90 ? [10, 7] : [15, 11];
      const fittings = [...Array(lengths + 1).keys()].map((i) => (i === 0 ? first : i === lengths ? long - (pipe.ends === "open" ? 3 : first) : (long * i) / lengths));
      for (const far of fittings) {
        const { x, y, turn } = pipe.at(far);
        f.save();
        f.translate(x, y);
        f.rotate(turn);
        for (const [across, along] of [[thick + 3, wide], [thick + 6, 4]]) {
          const brass = f.createLinearGradient(0, -across / 2, 0, across / 2);
          for (const [stop, color] of [[0, "#7d5c1c"], [0.2, "#f6e2a6"], [0.42, "#d2a94b"], [0.8, "#94702a"], [1, "#5f4514"]]) brass.addColorStop(stop, color);
          f.fillStyle = brass;
          f.fillRect(-along / 2, -across / 2, along, across);
        }
        f.restore();
      }
    }
    return { back, front };
  }

  /* ----- What goes through them ----- */

  const later = (seconds, then) => timers.push({ left: seconds, then });
  const send = (pipe, { back = false, full = false, band = RED }, then) => capsules.push({ pipe, back, full, band, far: 0, then });
  const all = (jobs, then) => {
    let left = jobs.length;
    for (const job of jobs) job(() => --left || then());
  };
  /** To a system, a moment there, and back with what it knows. */
  const errand = (pipe, i, arrived) => (done) =>
    send(pipe, {}, () => later(HOLD[i], () => send(pipe, { back: true, full: true }, () => {
      arrived?.();
      done();
    })));

  function ask() {
    phase = "asking";
    for (const row of rows) row.classList.remove("is-in");
    if (both) {
      asked += 1;
      send(pipes.up, {}, () => all(pipes.ask.map((pipe, i) => errand(pipe, i)), () => send(pipes.up, { back: true, full: true }, () => {
        for (const row of rows) row.classList.add("is-in");
        loaded();
      })));
    } else {
      asked += systems.length;
      all(pipes.direct.map((pipe, i) => errand(pipe, i, () => rows[i].classList.add("is-in"))), loaded);
    }
    tell();
  }

  function loaded() {
    const first = shown < 0;
    same = shown === known;
    shown = known;
    phase = shown === STATUS.length - 1 ? "open" : "waiting";
    if (first) STEPS.reduce((sum, step, i) => (later(sum + step, () => happens(i + 1)), sum + step), 0);
    tell();
  }

  /** Something happens at the bank. */
  function happens(step) {
    if (both) {
      send(pipes.hear, { full: true, band: TEAL }, () => send(pipes.push, { full: true, band: TEAL }, () => {
        known = shown = step;
        if (step === STATUS.length - 1) phase = "open";
        tell();
      }));
    } else {
      known = step;
      send(pipes.open, { full: true, band: TEAL }, () => {}); // and there it falls out
    }
  }

  function reset() {
    [capsules, timers, phase, known, shown, asked, refreshed, same] = [[], [], "still", 0, -1, 0, 0, false];
    for (const row of rows) row.classList.remove("is-in");
  }

  function press() {
    if (phase === "asking") return;
    if (phase === "waiting") refreshed += 1;
    else reset();
    ask();
    if (calm.matches) while (phase === "asking" || (both && phase === "waiting")) live(0.05);
    run();
  }

  function live(dt) {
    for (const timer of timers) timer.left -= dt;
    const due = timers.filter((timer) => timer.left <= 0);
    timers = timers.filter((timer) => timer.left > 0);
    for (const { then } of due) then();
    for (const capsule of [...capsules]) {
      if (capsule.falls) {
        capsule.falls += dt;
        continue;
      }
      capsule.far += SPEED * dt;
      if (capsule.far < capsule.pipe.long) continue;
      if (capsule.pipe.ends === "open") {
        capsule.falls = 0.001;
        continue;
      }
      capsules = capsules.filter((c) => c !== capsule);
      capsule.then();
    }
    capsules = capsules.filter((c) => !(c.falls > 0.8));
    mix = Math.min(1, mix + dt / 0.35);
  }

  /* ----- What is seen, and what is said ----- */

  function draw() {
    if (!size) return;
    const { ratio, w, h } = size;
    const [now, before] = both ? [layers.with, layers.without] : [layers.without, layers.with];
    const sheet = (layer, share) => {
      if (share <= 0) return;
      pen.globalAlpha = share;
      pen.drawImage(layer, 0, 0, w, h);
      pen.globalAlpha = 1;
    };
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.clearRect(0, 0, w, h);
    sheet(before.back, 1 - mix);
    sheet(now.back, mix);
    for (const { pipe, back, full, band, far, falls = 0 } of capsules) {
      const { x, y, turn } = pipe.at(back ? pipe.long - far : far);
      const [long, thick] = [pipe.thick * 1.9, pipe.thick - 6];
      const way = back ? -1 : 1;
      pen.save();
      pen.globalAlpha = falls ? Math.max(0, 1 - falls / 0.8) : 1;
      pen.translate(x + Math.cos(turn) * falls * 150 * way, y + Math.sin(turn) * falls * 150 + falls * falls * 620);
      pen.rotate(turn + falls * 5);
      // A clear capsule with felt at both ends, and a rolled paper in it on the way back.
      pen.fillStyle = "rgb(236 240 236 / 0.92)";
      pen.strokeStyle = "rgb(23 27 32 / 0.85)";
      pen.lineWidth = 1;
      pen.beginPath();
      pen.roundRect(-long / 2, -thick / 2, long, thick, thick * 0.3);
      pen.fill();
      pen.stroke();
      if (full) {
        pen.fillStyle = "#171b20";
        pen.fillRect(-long * 0.24, -thick * 0.24, long * 0.48, thick * 0.48);
      }
      pen.fillStyle = band;
      for (const end of [-1, 1]) pen.fillRect(end < 0 ? -long / 2 : long / 2 - long * 0.2, -thick / 2 - 0.75, long * 0.2, thick + 1.5);
      pen.restore();
    }
    sheet(before.front, 1 - mix);
    sheet(now.front, mix);
  }

  const put = (element, text) => element.textContent === text || (element.textContent = text);

  function tell() {
    put(asks, String(asked));
    put(asks.nextSibling, asked === 1 ? "request" : "requests");
    put(refreshes, String(refreshed));
    put(refreshes.nextSibling, refreshed === 1 ? "refresh" : "refreshes");
    put(status, phase === "asking" && (shown < 0 || !both) ? "Loading" : (STATUS[shown] ?? "Not started"));
    put(go, phase === "still" ? "Open an account" : phase === "open" ? "Open another" : "Refresh the page");
    const words = {
      still: both ? "Press the button, and watch what the page has to ask for." : "Now the page has to ask every system itself, and ask again to hear of anything new.",
      asking: both ? "The page asks once. The aggregator asks every system at the same time, and waits for the slowest." : refreshed ? "Everything again, only to see whether something moved." : "The page asks every system itself.",
      waiting: both ? "One answer filled the page. From here nobody has to ask: each step is passed on as it happens." : same ? `Still “${STATUS[shown]}”. Refresh it again?` : `It says “${STATUS[shown]}”, and it will go on saying so until somebody refreshes it.`,
      open: both ? (refreshed ? `The account is open, and the page would have heard without the ${count(refreshed, "refresh", "refreshes")}.` : "The account is open. The page asked once, and nobody had to refresh it.") : `The account is open, after ${count(asked, "request", "requests")} and ${count(refreshed, "refresh", "refreshes")}. With the two services, that’s one and none.`,
    }[phase];
    put(said, words);
  }

  /* ----- Running it ----- */

  let raf = 0;
  let last = 0;
  let seen = false;
  function step(time) {
    raf = 0;
    if (!seen) return;
    const dt = last ? Math.min((time - last) / 1000, 0.1) : 0;
    last = time;
    if (dt) live(dt);
    draw();
    if (capsules.length || timers.length || mix < 1) raf = requestAnimationFrame(step);
  }
  function run() {
    last = 0;
    if (!raf && seen) raf = requestAnimationFrame(step);
  }

  go.addEventListener("click", press);
  swap.addEventListener("click", () => {
    both = !both;
    root.classList.toggle("tubes--without", !both);
    put(swap, both ? "Take the two services out" : "Put them back");
    reset();
    mix = calm.matches ? 1 : 0;
    later(calm.matches ? 0 : 1.1, () => phase === "still" && press());
    if (calm.matches) live(0.01);
    tell();
    run();
    // On a phone the button is below what it changes.
    if (size?.tall) root.scrollIntoView({ behavior: calm.matches ? "auto" : "smooth", block: "start" });
  });

  root.classList.add("tubes--live");
  new ResizeObserver(() => {
    lay();
    draw();
  }).observe(canvas);
  lay();
  tell();
  draw();
  new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    if (!seen) return;
    if (phase === "still" && !asked && !timers.length && !calm.matches) later(0.9, () => phase === "still" && press());
    run();
  }, { threshold: 0.3 }).observe(root);
}
