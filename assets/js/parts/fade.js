// The same sky a year ahead. A brass ring stands round it, with the calendar on it as on an astrolabe, and the reader turns
// the pointer to a day. How well each idea would still be remembered then is worked out by the app's own timing, once with
// the reviews it asks for and once without.

import { initChart } from "./chart.js";
import { BY, DAY, path, topic } from "./astrolabe-engine.js";
import { YEAR, openForecast } from "./forecast.js";

const RING = 0.84; // where the brass begins, as a share of the whole radius
const TOP = -Math.PI / 2;
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const mix = (a, b, t) => a + (b - a) * t;
const angle = (day) => TOP + (day / YEAR) * Math.PI * 2;

/** The ring itself: brass, turned on a lathe, with the months and the days cut into it. */
function brass(size, ratio, start) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.round(size * ratio);
  const p = canvas.getContext("2d");
  p.scale(ratio, ratio);
  const c = size / 2;
  const R = c - 1;
  const r = R * RING;
  const metal = p.createConicGradient(-0.9, c, c);
  const tones = ["#e2bf85", "#a87f48", "#86632f", "#c39a60", "#ecd09a", "#b48a50", "#7d5b2b", "#ad8449", "#dcb87c", "#94703b", "#7a592a", "#c9a168"];
  for (const [i, tone] of [...tones, tones[0]].entries()) metal.addColorStop(i / tones.length, tone);
  p.beginPath();
  p.arc(c, c, R, 0, Math.PI * 2);
  p.arc(c, c, r, 0, Math.PI * 2, true);
  p.fillStyle = metal;
  p.fill();
  // Fine turning marks, and the edges where the metal bends away.
  p.lineWidth = 0.5;
  for (let q = r + 1.5; q < R - 1; q += 1.7) {
    p.beginPath();
    p.arc(c, c, q, 0, Math.PI * 2);
    p.strokeStyle = `rgb(${Math.round(q * 7) % 2 ? "255 240 205" : "60 38 12"} / 0.07)`;
    p.stroke();
  }
  for (const [q, wide, tone] of [[R - 0.8, 1.6, "rgb(255 238 200 / 0.55)"], [R - 2.6, 1.2, "rgb(52 32 8 / 0.45)"], [r + 0.8, 1.6, "rgb(40 24 6 / 0.7)"], [r + 2.8, 1, "rgb(255 238 200 / 0.4)"]]) {
    p.beginPath();
    p.arc(c, c, q, 0, Math.PI * 2);
    p.lineWidth = wide;
    p.strokeStyle = tone;
    p.stroke();
  }
  /** Cut into the metal: dark, with light on the lower lip. */
  const cut = (draw) => {
    for (const [dy, tone] of [[0.9, "rgb(255 236 196 / 0.6)"], [0, "#33220b"]]) {
      p.save();
      p.translate(0, dy);
      p.strokeStyle = p.fillStyle = tone;
      draw();
      p.restore();
    }
  };
  const wide = R - r;
  const tick = (a, from, to, thick) => cut(() => {
    p.beginPath();
    p.moveTo(c + Math.cos(a) * from, c + Math.sin(a) * from);
    p.lineTo(c + Math.cos(a) * to, c + Math.sin(a) * to);
    p.lineWidth = thick;
    p.stroke();
  });
  const names = [];
  for (let day = 0; day < YEAR; day++) {
    const date = new Date(start + day * DAY);
    const first = date.getDate() === 1;
    if (first) names.push([day, date]);
    if (first) tick(angle(day), r + wide * 0.12, R - wide * 0.08, 1.3);
    else if (date.getDate() % 5 === 0 && date.getDate() < 30) tick(angle(day), R - wide * 0.27, R - wide * 0.1, 0.9);
  }
  p.font = `600 ${clamp(wide * 0.36, 8.5, 14)}px Archivo, sans-serif`;
  p.textAlign = "center";
  p.textBaseline = "middle";
  for (const [day, date] of names) {
    const days = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    const a = angle(day + days / 2);
    const down = Math.sin(a) > 0.1;
    cut(() => {
      p.save();
      p.translate(c + Math.cos(a) * (r + wide * 0.42), c + Math.sin(a) * (r + wide * 0.42));
      p.rotate(a + (down ? -Math.PI / 2 : Math.PI / 2));
      p.fillText(date.toLocaleDateString("en-US", { month: "short" }), 0, 0);
      p.restore();
    });
  }
  return canvas;
}

export async function initFade(root) {
  const find = (name) => root.querySelector(`[data-fade-${name}]`);
  const [sky, ring, range, date, said, heard] = ["sky", "ring", "range", "date", "said", "heard"].map(find);
  const modes = [...root.querySelectorAll('input[name="fade-mode"]')];
  const start = Date.now();
  const [forecast] = await Promise.all([
    fetch(new URL("../../data/astrolabe-days.json", import.meta.url)).then((r) => r.json()).then((days) => openForecast(days, start)),
    document.fonts.load('500 12px "Commissioner"').catch(() => {}),
  ]);
  const { all } = forecast;

  const chart = initChart(sky, { topic: { ...topic, names: Object.fromEntries(topic.ideas.map((d) => [d.id, d.name])) }, path });
  let day = Number(range.value);
  let back = null;
  let size = 0;
  let shown = day; // where the pointer is; it follows the hand

  const reviewing = () => modes.find((mode) => mode.checked).value === "kept";
  const when = () => new Date(start + day * DAY).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

  function read(quietly) {
    const { cards, asked, recall, fresh } = forecast.on(day, reviewing());
    const bright = new Set(fresh);
    chart.dress((id) => {
      const card = cards[id];
      if (!card) return id === topic.goal ? { kind: "goal", r: 11 } : { kind: "ahead", r: BY[id].needed ? 2.7 : 1.9, needed: BY[id].needed };
      const r = Math.min(6.6, 2.9 + 0.62 * Math.log(1 + (card.due - card.last) / DAY));
      return bright.has(id) ? { kind: "lit", r } : { kind: "fading", r: Math.max(5, r), bright: clamp((recall[id] - 0.62) / 0.28, 0, 1) };
    }, { names: [topic.goal] });
    date.textContent = day ? when() : "Today";
    range.setAttribute("aria-valuetext", day ? `${when()}, ${day} day${day > 1 ? "s" : ""} from now` : "Today");
    const far = day ? `On ${when()}` : "Today";
    said.innerHTML = reviewing()
      ? `${far}, <b>${bright.size} of ${all.length}</b> ideas would still come to mind nine times in ten. That took <b>${asked} question${asked === 1 ? "" : "s"}</b>.`
      : `${far}, <b>${bright.size} of ${all.length}</b> ideas would still come to mind nine times in ten.`;
    draw();
    if (quietly) return;
    clearTimeout(read.telling);
    read.telling = setTimeout(() => (heard.textContent = said.textContent), 700);
  }

  /* ----- The ring and its pointer ----- */

  const pen = ring.getContext("2d");
  let frame = 0;
  function draw() {
    if (!size) return;
    const ratio = ring.width / size;
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.clearRect(0, 0, size, size);
    pen.drawImage(back, 0, 0, size, size);
    const c = size / 2;
    const R = c - 1;
    const wide = R * (1 - RING);
    pen.save();
    pen.translate(c, c);
    pen.rotate(angle(shown));
    // A rule with a point, held by a knob, and its shadow on the brass and the glass.
    const shape = () => {
      pen.beginPath();
      pen.moveTo(R * RING - wide * 0.95, 0);
      pen.lineTo(R * RING - wide * 0.1, -wide * 0.17);
      pen.lineTo(R + 1, -wide * 0.2);
      pen.lineTo(R + 1, wide * 0.2);
      pen.lineTo(R * RING - wide * 0.1, wide * 0.17);
      pen.closePath();
    };
    pen.save();
    pen.shadowColor = "rgb(6 8 20 / 0.6)";
    pen.shadowBlur = 6 * ratio;
    pen.shadowOffsetY = 3 * ratio;
    shape();
    pen.fillStyle = "#e9c88f";
    pen.fill();
    pen.restore();
    const face = pen.createLinearGradient(0, -wide * 0.2, 0, wide * 0.2);
    for (const [at, tone] of [[0, "#fbe6b9"], [0.45, "#d8b071"], [0.55, "#b98c4d"], [1, "#8c672f"]]) face.addColorStop(at, tone);
    shape();
    pen.fillStyle = face;
    pen.fill();
    const knob = pen.createRadialGradient(R * RING + wide * 0.42, -wide * 0.12, 0, R * RING + wide * 0.5, 0, wide * 0.42);
    for (const [at, tone] of [[0, "#fff3d4"], [0.4, "#e0ba7c"], [1, "#94702f"]]) knob.addColorStop(at, tone);
    pen.beginPath();
    pen.arc(R * RING + wide * 0.5, 0, wide * 0.36, 0, Math.PI * 2);
    pen.fillStyle = knob;
    pen.shadowColor = "rgb(6 8 20 / 0.5)";
    pen.shadowBlur = 5 * ratio;
    pen.shadowOffsetY = 2 * ratio;
    pen.fill();
    pen.restore();
  }
  function follow() {
    frame = 0;
    shown = calm.matches || Math.abs(shown - day) < 0.4 ? day : mix(shown, day, 0.3);
    draw();
    if (shown !== day) frame = requestAnimationFrame(follow);
  }

  function set(to) {
    const next = clamp(Math.round(to), 0, YEAR);
    if (next === day) return;
    day = next;
    range.value = day;
    read();
    frame ||= requestAnimationFrame(follow);
  }

  function fit() {
    const box = ring.clientWidth;
    if (!box || box === size) return;
    size = box;
    const ratio = Math.min(devicePixelRatio || 1, 2.5);
    ring.width = ring.height = Math.round(size * ratio);
    back = brass(size, ratio, start);
    chart.fit();
    const w = sky.clientWidth;
    chart.fly(null, { k: w / 2 / 1.2, x: w / 2, y: w / 2, ms: 0 });
    draw();
  }

  /* ----- Hands ----- */

  range.addEventListener("input", () => set(Number(range.value)));
  for (const mode of modes) mode.addEventListener("change", () => read());
  let held = null; // the angle of the hand at its last move
  const hand = (event) => {
    const box = ring.getBoundingClientRect();
    const [x, y] = [event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2];
    return { a: Math.atan2(y, x), far: Math.hypot(x, y) / (box.width / 2) };
  };
  const turnOf = (a) => (((a - TOP) / (Math.PI * 2)) % 1 + 1) % 1;
  ring.addEventListener("pointerdown", (event) => {
    const { a, far } = hand(event);
    if (far < RING - 0.17 || far > 1.04) return;
    event.preventDefault();
    ring.setPointerCapture(event.pointerId);
    held = { a, day: turnOf(a) * YEAR };
    // Near the pointer it is taken hold of; elsewhere on the ring it comes to the hand.
    if (Math.abs(held.day - day) < 12 || (day > YEAR - 12 && held.day < 12)) held.day = day;
    set(held.day);
  });
  ring.addEventListener("pointermove", (event) => {
    const { a, far } = hand(event);
    ring.style.cursor = held ? "grabbing" : far > RING - 0.1 && far < 1.02 ? "grab" : "";
    if (!held) return;
    let by = a - held.a;
    if (by > Math.PI) by -= Math.PI * 2;
    if (by < -Math.PI) by += Math.PI * 2;
    held = { a, day: clamp(held.day + (by / (Math.PI * 2)) * YEAR, 0, YEAR) };
    set(held.day);
  });
  for (const over of ["pointerup", "pointercancel"]) ring.addEventListener(over, () => (held = null));
  // A finger on the ring turns it; anywhere else it scrolls the page.
  ring.addEventListener("touchstart", (event) => {
    const { far } = hand(event.touches[0]);
    if (far > RING - 0.17 && far < 1.04) event.preventDefault();
  }, { passive: false });

  root.classList.add("fade--live");
  new ResizeObserver(fit).observe(ring);
  new IntersectionObserver((entries, watching) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    watching.disconnect();
    fit();
    read(true);
  }, { rootMargin: "200px" }).observe(root);
  return { set, chart };
}
