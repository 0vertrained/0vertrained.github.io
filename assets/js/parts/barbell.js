// A barbell on two iron hooks, seen from the front. It carries as many plates a side as it's told to, from none to
// four. They slide along the sleeves, knock against each other, and bend the bar a little. Everything is measured in
// lengths of the bar, so one drawing does for any size.

const PLATES = [
  { wide: 0.041, high: 0.2, rubber: [152, 45, 38] },
  { wide: 0.035, high: 0.2, rubber: [35, 76, 134] },
  { wide: 0.028, high: 0.2, rubber: [190, 139, 40] },
  { wide: 0.0205, high: 0.2, rubber: [44, 102, 67] },
];
const STEEL = [174, 181, 194];
const IRON = [50, 54, 62];
const HOOK = 0.315; // where the two hooks are, from either edge of the picture
const COLLAR = 0.212; // where a sleeve begins: the first plate rests against it
const END = 0.028; // the ends of the bar, with room for their shadow
const AWAY = 0.2; // how far from the collar a thing is when it's off the sleeve and gone
const BEND = 0.0062; // radians, for each plate a side
const FAR = 4000; // where the shape that casts the shadow is, out of sight

/** How much of a thing is seen, by its distance from the collar: it goes as it passes the end of the sleeve. */
const seen = (at) => Math.min(1, Math.max(0, (AWAY - at) / 0.055));

/** How a round thing lying down takes light from above, from its top edge to its bottom one. */
const ROUND = {
  rubber: [[0, 0.5], [0.05, 0.82], [0.24, 1.2], [0.48, 0.96], [0.8, 0.6], [1, 0.36]],
  steel: [[0, 0.5], [0.16, 1.32], [0.32, 1.1], [0.56, 0.66], [0.8, 0.84], [1, 0.4]],
};

const calm = matchMedia("(prefers-reduced-motion: reduce)");
const seat = (i) => PLATES.slice(0, i).reduce((sum, { wide }) => sum + wide + 0.0012, 0);

export function initBarbell(canvas) {
  const pen = canvas.getContext("2d");
  const ghost = document.createElement("canvas");
  const outline = ghost.getContext("2d");
  const plates = PLATES.map((plate, i) => ({ ...plate, seat: seat(i), away: AWAY - seat(i), off: AWAY - seat(i), speed: 0, wait: 0 }));
  const clip = { at: 0, speed: 0 }; // the clamp outside the last plate, by its distance from the collar
  const bar = { bend: 0, turning: 0, y: 0, speed: 0 };
  let size = null;
  let on = 0;
  let frame = 0;
  let then = 0;

  /* ----- Drawing ----- */

  function lay() {
    const { width: w, height: h } = canvas.getBoundingClientRect();
    if (!w || (size && size.w === w && size.h === h)) return;
    const ratio = Math.min(devicePixelRatio || 1, 2.5);
    for (const c of [canvas, ghost]) [c.width, c.height] = [Math.round(w * ratio), Math.round(h * ratio)];
    size = { w, h, ratio };
    draw();
  }

  /** A round thing lying down, x to x + wide and as high as given, in bar lengths around the bar's own line. */
  function round(p, x, wide, high, tint, how, corner = 0.003) {
    const { w } = size;
    p.beginPath();
    p.roundRect(x * w, (-high / 2) * w, wide * w, high * w, corner * w);
    if (p === outline) return p.fill();
    const light = p.createLinearGradient(0, (-high / 2) * w, 0, (high / 2) * w);
    for (const [at, much] of ROUND[how]) light.addColorStop(at, `rgb(${tint.map((c) => Math.min(255, c * much)).join(" ")})`);
    p.fillStyle = light;
    p.fill();
  }

  /** One end of the bar, from its hook outward, drawn as the right one. */
  function side(p) {
    const { w } = size;
    const from = 1 - HOOK;
    const x = (at) => 1 - COLLAR + at - from; // from the hook, for a distance from the collar
    round(p, 0, HOOK - COLLAR + 0.004, 0.0132, STEEL, "steel", 0);
    round(p, x(0), COLLAR - END, 0.0235, STEEL, "steel", 0.002);
    round(p, x(-0.013), 0.013, 0.05, STEEL, "steel", 0.0025);
    for (const plate of plates) {
      const at = plate.seat + plate.off;
      p.globalAlpha = seen(at);
      if (!p.globalAlpha) continue;
      round(p, x(at), plate.wide, plate.high, plate.rubber, "rubber", 0.0055);
      if (p !== outline) {
        // The rim stands out from the hub, and the plate's edges turn away.
        const edge = p.createLinearGradient(x(at) * w, 0, x(at + plate.wide) * w, 0);
        for (const [stop, dark] of [[0, 0.42], [0.16, 0], [0.84, 0], [1, 0.5]]) edge.addColorStop(stop, `rgb(8 10 16 / ${dark})`);
        p.fillStyle = edge;
        p.fill();
      }
    }
    p.globalAlpha = seen(clip.at);
    if (p.globalAlpha) round(p, x(clip.at + 0.002), 0.014, 0.041, IRON, "steel", 0.003);
    p.globalAlpha = 1;
  }

  function ends(p, y) {
    const { w } = size;
    for (const way of [1, -1]) {
      p.save();
      p.translate((way > 0 ? 1 - HOOK : HOOK) * w, y);
      p.scale(way, 1);
      p.rotate(bar.bend);
      side(p);
      p.restore();
    }
  }

  function middle(p, y) {
    const { w } = size;
    const line = (up, thick, colour, dash = []) => {
      p.beginPath();
      p.moveTo(HOOK * w, y - up);
      p.quadraticCurveTo(w / 2, y - up - Math.tan(bar.bend) * (0.5 - HOOK) * w, (1 - HOOK) * w, y - up);
      p.setLineDash(dash);
      p.lineWidth = thick;
      p.strokeStyle = colour;
      p.stroke();
      p.setLineDash([]);
    };
    const thick = 0.0132 * w;
    if (p === outline) return line(0, thick, "#000");
    line(0, thick, "rgb(74 80 92)");
    line(thick * 0.08, thick * 0.76, "rgb(136 144 158)");
    line(thick * 0.22, thick * 0.3, "rgb(222 228 238)");
    line(0, thick * 0.9, "rgb(20 24 34 / 0.2)", [Math.max(0.7, thick * 0.1), Math.max(1.1, thick * 0.16)]); // the grip
  }

  /** The hooks: an iron plate on the wall, and the lip that holds the bar in front of it. */
  function hooks(p, y, front) {
    const { w } = size;
    for (const x of [HOOK, 1 - HOOK]) {
      p.save();
      p.translate(x * w, y);
      if (!front) {
        round(p, -0.0155, 0.031, 0.128, IRON, "rubber", 0.004);
        for (const at of p === outline ? [] : [-0.047, 0.047]) {
          p.beginPath();
          p.arc(0, at * w, 0.0052 * w, 0, 7);
          p.fillStyle = "rgb(24 27 33)";
          p.fill();
          p.beginPath();
          p.arc(-0.0008 * w, (at - 0.001) * w, 0.0036 * w, 0, 7);
          p.fillStyle = "rgb(112 118 130)";
          p.fill();
        }
      } else {
        p.translate(0, 0.0125 * w);
        round(p, -0.0155, 0.031, 0.019, IRON.map((c) => c * 1.25), "steel", 0.003);
      }
      p.restore();
    }
  }

  function draw() {
    if (!size) return;
    const { w, h, ratio } = size;
    const line = h * 0.43;
    const y = line + bar.y * w;
    const style = getComputedStyle(canvas);
    const wall = (name) => Number.parseFloat(style.getPropertyValue(name)) || 0;
    const near = Math.min(1, w / 620); // a small bar hangs closer to the wall

    outline.setTransform(ratio, 0, 0, ratio, 0, 0);
    outline.clearRect(0, 0, w, h);
    hooks(outline, line, false);
    middle(outline, y);
    ends(outline, y);

    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, canvas.width, canvas.height);
    pen.save();
    pen.shadowColor = `rgb(14 18 28 / ${Math.min(0.62, wall("--shade") * 1.15)})`;
    pen.shadowBlur = 0.026 * w * ratio;
    pen.shadowOffsetX = FAR + wall("--dx") * near * ratio;
    pen.shadowOffsetY = (wall("--dy") + 3) * near * ratio;
    pen.drawImage(ghost, -FAR, 0);
    pen.restore();

    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    hooks(pen, line, false);
    middle(pen, y);
    ends(pen, y);
    hooks(pen, line, true);
  }

  /* ----- Moving ----- */

  /** Where everything goes when nothing holds it. */
  function rest() {
    for (const [i, plate] of plates.entries()) Object.assign(plate, { off: i < on ? 0 : plate.away, speed: 0, wait: 0 });
    Object.assign(clip, { at: seat(on), speed: 0 });
    Object.assign(bar, { bend: BEND * on, turning: 0, y: 0, speed: 0 });
  }

  function step(dt) {
    let sliding = false;
    for (const [i, plate] of plates.entries()) {
      const to = i < on ? 0 : plate.away;
      if (plate.off === to && !plate.speed) continue;
      sliding = true;
      if (plate.wait > 0) {
        plate.wait -= dt;
        continue;
      }
      plate.speed += ((to - plate.off) * 150 - plate.speed * 15) * dt;
      plate.off += plate.speed * dt;
      if (plate.off <= 0) {
        // It meets the one inside it, and the bar feels it.
        bar.speed += Math.min(0.1, -plate.speed * 0.045);
        [plate.off, plate.speed] = [0, plate.speed < -0.12 ? -plate.speed * 0.18 : 0];
      }
      if (Math.abs(to - plate.off) < 0.0004 && Math.abs(plate.speed) < 0.004) [plate.off, plate.speed] = [to, 0];
    }
    // The clamp comes off before the plates move, and goes back on when they have stopped.
    const place = sliding ? AWAY : seat(on);
    clip.speed += ((place - clip.at) * 420 - clip.speed * 38) * dt;
    clip.at += clip.speed * dt;
    const carried = plates.filter((plate) => plate.off < 0.004).length;
    bar.turning += ((BEND * carried - bar.bend) * 330 - bar.turning * 9) * dt;
    bar.bend += bar.turning * dt;
    bar.speed += (-bar.y * 900 - bar.speed * 16) * dt;
    bar.y += bar.speed * dt;
    const still = Math.abs(clip.speed) < 0.002 && Math.abs(place - clip.at) < 0.0006 && Math.abs(bar.turning) < 0.0006
      && Math.abs(bar.speed) < 0.002 && Math.abs(bar.bend - BEND * on) < 0.0002;
    return sliding || !still;
  }

  function run(now) {
    const passed = Math.min(0.05, (now - then) / 1000);
    then = now;
    let moving = true;
    for (let left = passed; left > 0; left -= 1 / 240) moving = step(Math.min(left, 1 / 240));
    if (!moving) rest();
    draw();
    frame = moving ? requestAnimationFrame(run) : 0;
  }

  /** Put this many plates on each side, one after another: from the inside out going on, and from the outside in coming off. */
  function carry(many) {
    if (many === on) return;
    const ready = frame ? 0 : 0.13; // while the clamp comes off
    for (const [i, plate] of plates.entries()) {
      if (i < many !== i < on) plate.wait = ready + (many > on ? i - on : on - 1 - i) * 0.12;
    }
    on = many;
    if (calm.matches || !size) {
      rest();
      draw();
      return;
    }
    if (frame) return;
    then = performance.now();
    frame = requestAnimationFrame(run);
  }

  new ResizeObserver(lay).observe(canvas);
  lay();
  return { carry, draw };
}
