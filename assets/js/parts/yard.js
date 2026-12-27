// Switchyard's fallback as a railway yard. Calls come in on one track, and the gateway sets the points for the provider
// that should answer. Either provider can be taken down, to see where the calls go. The traffic is made up; the rules are
// the gateway's own (docs/adr/0005 in its repository, and gateway/src/switchyard_gateway/breaker.py, ported below).

const FAILURES = 5; // in a row, and the provider is skipped
const COOLDOWN = 10; // seconds, and then one call is sent to see
const TRIES = 2; // of one provider, before the next one's turn
const BACKOFF = 0.25;
const EVERY = 0.42; // seconds between calls
const SPEED = 330; // pixels a second

const calm = matchMedia("(prefers-reduced-motion: reduce)");

/** The gateway's circuit breaker, line for line. */
export class CircuitBreaker {
  constructor(threshold, cooldown, clock) {
    Object.assign(this, { threshold, cooldown, clock, states: new Map() });
  }
  state(provider) {
    if (!this.states.has(provider)) this.states.set(provider, { failures: 0, openedAt: null, trial: false });
    return this.states.get(provider);
  }
  /** Results of calls that started before the circuit opened are ignored. */
  stale(state, startedAt) {
    return state.openedAt !== null && startedAt < state.openedAt;
  }
  allow(provider) {
    const state = this.state(provider);
    if (state.openedAt === null) return true;
    if (this.clock() - state.openedAt < this.cooldown || state.trial) return false;
    state.trial = true;
    return true;
  }
  success(provider, startedAt) {
    if (this.stale(this.state(provider), startedAt)) return;
    this.states.delete(provider);
  }
  failure(provider, startedAt) {
    const state = this.state(provider);
    if (this.stale(state, startedAt)) return;
    state.trial = false;
    state.failures += 1;
    if (state.openedAt !== null || state.failures >= this.threshold) state.openedAt = this.clock();
  }
}

export function initYard(root) {
  const canvas = root.querySelector("[data-yard-canvas]");
  const pen = canvas.getContext("2d");
  const said = root.querySelector("[data-yard-said]");
  const pause = root.closest("figure").querySelector("[data-yard-pause]");
  const counts = Object.fromEntries([...root.querySelectorAll("[data-count]")].map((e) => [e.dataset.count, e]));
  const stations = Object.fromEntries(
    [...root.querySelectorAll("[data-station]")].map((box) => [box.dataset.station, { box, up: true, name: box.dataset.name, button: box.querySelector("button"), state: box.querySelector("[data-state]") }]),
  );

  let clock = 0;
  const breaker = new CircuitBreaker(FAILURES, COOLDOWN, () => clock);
  const total = { sent: 0, a: 0, b: 0, lost: 0 };
  let cars = [];
  let next = 0;
  let points = "a"; // which way they are set

  /* ----- The tracks ----- */

  let size = null;
  const tracks = {};
  let rails = null;

  /** A line through these points, by how far along it. */
  function lineOf(shape) {
    const path = [[shape[0][0], shape[0][1], 0]];
    for (const [x, y] of shape.slice(1)) {
      const [px, py, sum] = path.at(-1);
      path.push([x, y, sum + Math.hypot(x - px, y - py)]);
    }
    const long = path.at(-1)[2];
    return {
      long,
      shape,
      at(far) {
        const d = Math.min(long, Math.max(0, far));
        let i = 1;
        while (i < path.length - 1 && path[i][2] < d) i++;
        const [[ax, ay, a], [bx, by, b]] = [path[i - 1], path[i]];
        const t = b > a ? (d - a) / (b - a) : 0;
        return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t, turn: Math.atan2(by - ay, bx - ax) };
      },
    };
  }

  function lay() {
    const box = canvas.getBoundingClientRect();
    if (!box.width) return;
    const ratio = Math.min(devicePixelRatio || 1, 2.5);
    const { width: w, height: h } = box;
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    const tall = w < 620;
    size = { w, h, ratio, tall };
    const ends = Object.fromEntries(
      Object.entries(stations).map(([key, { box: plate }]) => {
        const p = plate.getBoundingClientRect();
        return [key, tall ? [p.left - box.left + p.width / 2, p.top - box.top + 4] : [p.left - box.left + 4, p.top - box.top + p.height / 2]];
      }),
    );
    const start = tall ? [w / 2, -30] : [-30, (ends.a[1] + ends.b[1]) / 2];
    const fork = tall ? [w / 2, h * 0.2] : [w * 0.33, start[1]];
    tracks.in = lineOf([start, fork]);
    for (const key of ["a", "b"]) {
      const [ex, ey] = ends[key];
      const [fx, fy] = fork;
      const reach = tall ? Math.min(ey - fy - 20, h * 0.34) : Math.min(ex - fx - 60, w * 0.2);
      const curve = [];
      for (let i = 0; i <= 26; i++) {
        const t = i / 26;
        const s = t * t * (3 - 2 * t); // leaves the straight and comes back to it without a kink
        curve.push(tall ? [fx + (ex - fx) * s, fy + reach * t] : [fx + reach * t, fy + (ey - fy) * s]);
      }
      tracks[key] = lineOf([...curve, [ex, ey]]);
    }
    paint();
  }

  /** The rails and ties, drawn once for a size and a light. */
  function paint() {
    const { w, h, ratio } = size;
    rails = document.createElement("canvas");
    rails.width = Math.round(w * ratio);
    rails.height = Math.round(h * ratio);
    const p = rails.getContext("2d");
    const trace = ({ shape }) => {
      p.beginPath();
      shape.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
      p.stroke();
    };
    const all = ["a", "b", "in"].map((key) => tracks[key]);
    const steel = document.createElement("canvas");
    steel.width = rails.width;
    steel.height = rails.height;
    const s = steel.getContext("2d");
    s.scale(ratio, ratio);
    s.lineJoin = "round";
    for (const [color, wide, mode] of [["#4c5763", 11, "source-over"], ["#000", 6.6, "destination-out"]]) {
      s.globalCompositeOperation = mode;
      s.strokeStyle = color;
      s.lineWidth = wide;
      for (const { shape } of all) {
        s.beginPath();
        shape.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
        s.stroke();
      }
    }
    p.scale(ratio, ratio);
    p.lineJoin = "round";
    // The ties, and their shadow on the plaster.
    for (const [color, off] of [["rgb(14 18 28 / 0.22)", 2], ["#8b7b69", 0]]) {
      p.save();
      p.translate(-off, off * 0.7);
      p.strokeStyle = color;
      p.lineWidth = 19;
      p.setLineDash([3.5, 8.5]);
      all.forEach(trace);
      p.restore();
    }
    p.setTransform(1, 0, 0, 1, 0, 0);
    p.globalAlpha = 0.3;
    p.drawImage(steel, -1.2 * ratio, 1 * ratio);
    p.globalAlpha = 1;
    p.drawImage(steel, 0, 0);
  }

  /* ----- The calls ----- */

  /** Sends a call on from the points: to the first provider it hasn't tried that may be asked, or nowhere. */
  function route(car) {
    const to = ["a", "b"].find((key) => !car.tried[key] && breaker.allow(key));
    if (!to) {
      car.lost = 0.001;
      total.lost += 1;
      return;
    }
    points = to;
    Object.assign(car, { on: to, far: 0, way: 1, tries: 1, began: clock });
  }

  function arrive(car) {
    const station = stations[car.on];
    if (station.up) {
      breaker.success(car.on, car.began);
      total[car.on] += 1;
      car.done = true;
      station.lit = clock;
      return;
    }
    breaker.failure(car.on, car.began);
    car.hurt = true;
    if (car.tries < TRIES && breaker.allow(car.on)) {
      car.tries += 1;
      car.wait = BACKOFF;
      car.began = clock;
    } else {
      car.tried[car.on] = true;
      car.way = -1;
    }
  }

  function live(dt) {
    clock += dt;
    if (clock >= next) {
      next = clock + EVERY;
      total.sent += 1;
      cars.push({ on: "in", far: 0, way: 1, tried: {}, wait: 0, lost: 0 });
    }
    for (const car of cars) {
      if (car.lost) {
        car.lost += dt;
        continue;
      }
      if (car.wait > 0) {
        car.wait -= dt;
        if (car.wait <= 0) arrive(car);
        continue;
      }
      car.far += SPEED * dt * car.way * (car.way < 0 ? 1.7 : 1);
      if (car.way < 0 && car.far <= 0) route(car);
      else if (car.way > 0 && car.far >= tracks[car.on].long) car.on === "in" ? route(car) : arrive(car);
    }
    cars = cars.filter((car) => !car.done && car.lost < 0.7);
  }

  /* ----- What is seen ----- */

  let ink = "#141a21";
  let looked = -1;
  function draw() {
    if (!size) return;
    const { ratio } = size;
    if (clock - looked > 1 || looked < 0) {
      looked = clock;
      ink = getComputedStyle(root).color;
    }
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(rails, 0, 0);
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    // The points: the first stretch of the way they are set.
    pen.strokeStyle = "#0a6b67";
    pen.lineWidth = 3;
    pen.lineCap = "round";
    pen.beginPath();
    for (let d = 2; d <= 62; d += 6) {
      const { x, y } = tracks[points].at(d);
      d === 2 ? pen.moveTo(x, y) : pen.lineTo(x, y);
    }
    pen.stroke();
    if (!calm.matches) {
      for (const car of cars) {
        const { x, y, turn } = tracks[car.on].at(car.far);
        pen.save();
        pen.globalAlpha = car.lost ? Math.max(0, 1 - car.lost / 0.7) : 1;
        pen.translate(x, y + (car.lost ? car.lost * car.lost * 260 : 0));
        pen.rotate(turn + (car.lost ? car.lost * 2.4 : 0));
        pen.fillStyle = "rgb(14 18 28 / 0.3)";
        pen.beginPath();
        pen.roundRect(-14, -4, 25, 13, 3);
        pen.fill();
        pen.fillStyle = car.hurt ? "#9c2b1c" : ink;
        pen.beginPath();
        pen.roundRect(-12.5, -6.5, 25, 13, 3);
        pen.fill();
        pen.fillStyle = "rgb(255 255 255 / 0.32)";
        pen.fillRect(-9.5, -4, 19, 1.5);
        pen.restore();
      }
    }
  }

  let words = "";
  function tell() {
    for (const [key, element] of Object.entries(counts)) {
      const text = String(total[key]);
      if (element.textContent !== text) element.textContent = text;
    }
    for (const [key, station] of Object.entries(stations)) {
      const { openedAt, trial } = breaker.state(key);
      const left = openedAt === null ? 0 : COOLDOWN - (clock - openedAt);
      const text = openedAt === null ? (station.up ? (key === "a" ? "Tried first" : "Stands behind it") : "Answering with errors") : trial ? "Trying one call" : left > 0 ? `Skipped for ${Math.ceil(left)} s` : "Next call is a trial";
      if (station.state.textContent !== text) station.state.textContent = text;
      station.box.classList.toggle("plate--down", !station.up);
      station.box.classList.toggle("plate--skipped", openedAt !== null);
    }
    const [a, b] = [stations.a, stations.b];
    const now = !a.up && !b.up
      ? "Both are down, and there is nowhere left to go: calls are lost until one comes back."
      : !a.up ? `${a.name} is down. Its calls go to ${b.name}, and none is lost.`
      : !b.up ? `${b.name} is down, and nothing changes: every call goes to ${a.name} first.`
      : breaker.state("a").openedAt !== null ? `${a.name} is back. It gets one call to show it, when its ${COOLDOWN} seconds are up.`
      : "Both are up. Every call goes to the first one.";
    if (now !== words) said.textContent = words = now;
  }

  /* ----- Running it ----- */

  let raf = 0;
  let last = 0;
  let seen = false;
  let wanted = true;
  function step(time) {
    raf = 0;
    if (!seen || !wanted) return;
    const dt = last ? Math.min((time - last) / 1000, 0.1) : 0;
    last = time;
    if (dt) live(dt);
    draw();
    tell();
    raf = requestAnimationFrame(step);
  }
  const go = () => {
    last = 0;
    if (!raf && seen && wanted) raf = requestAnimationFrame(step);
  };

  for (const station of Object.values(stations)) {
    station.button.addEventListener("click", () => {
      station.up = !station.up;
      station.button.textContent = station.up ? "Take it down" : "Bring it back";
      if (!wanted) pause.click();
      tell();
    });
  }
  pause.hidden = false;
  pause.addEventListener("click", () => {
    wanted = !wanted;
    pause.textContent = wanted ? "Pause" : "Play";
    go();
  });

  root.classList.add("yard--live");
  new ResizeObserver(() => {
    lay();
    draw();
  }).observe(canvas);
  lay();
  tell();
  // It opens with calls already on their way.
  for (let i = 0; i < 90; i++) live(1 / 30);
  Object.assign(total, { sent: cars.length, a: 0, b: 0, lost: 0 });
  draw();
  tell();
  new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    go();
  }, { threshold: 0.15 }).observe(root);
}
