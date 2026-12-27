// The front page as a day in Santa Fe. Each scene has a word on the wall and an hour that lights it, and keeps both
// while it is being read. Over the bare wall between two scenes the scroll runs the hours: the light turns, the
// letters sink into the parapet one after another, and the next word comes up in the light of its own hour. The
// opening is lit by the hour it really is.
//
// Between scenes the wall also goes down a little, as far as it stands in the opening, so there is sky to look at
// while the hours pass, and comes up again under the next word.
//
// A case study is the same day at one of its hours: it opens as its scene on the front page rests, the wall comes up
// to the links as the reading begins, and the way out runs the hours to the next project, whose scene rests with the
// wall down, as that project's own page opens.
//
// scene.js draws the picture. This decides what is in it: where the page stands, what time that makes it, which
// letters are up, which screens are near enough to light the wall. The page itself is plain HTML over a canvas
// that sticks near the top of the window (day.css); where the picture can't be drawn, stills take its place.

import { SANTA_FE } from "./sky.js";
import { ABOVE, WALL_AZ, createScene, lightingAt, mixLighting, skyAt, surfaces } from "./scene.js";
import { photographsFor } from "./land.js";

const PEAK = 5.25; // how high the range stands, in degrees
const REACH = 39.9; // degrees across the photographs of the land
const HOUR = 3600000;
const EVEN = 0.179; // the luminance that black and white text stand out from equally
const EVEN_SKY = 0.11; // and the same over the sky, where a light halo does more for black than a dark one for white
const root = document.documentElement;
const study = root.classList.contains("study"); // a case study, and not the front page
const query = new URLSearchParams(location.search);
const calm = matchMedia("(prefers-reduced-motion: reduce)");

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

const clock = new Intl.DateTimeFormat("en-US", { timeZone: SANTA_FE.timeZone, hour: "numeric", minute: "2-digit" });
const idle = window.requestIdleCallback ?? ((run) => setTimeout(run, 60));
const timeOf = (date) => clock.format(date).replace(/\s?([AP])M$/, (_, x) => ` ${x.toLowerCase()}m`);

/* ---------- The hours between two scenes ---------- */

/**
 * The instants from `from` to `to`, by how far along the way: spread so that the light changes at an even pace,
 * slowly through the twilights and quickly through the middle of the night.
 */
function course(from, to) {
  const steps = 72;
  const sums = [0];
  let before = null;
  for (let i = 0; i <= steps; i++) {
    const { wall, sky } = surfaces(lightingAt(new Date(lerp(from, to, i / steps))));
    const look = [...wall, ...sky];
    if (before) sums.push(sums[i - 1] + Math.hypot(...look.map((v, k) => v - before[k])) + 0.5 / steps);
    before = look;
  }
  return (u) => {
    const wanted = clamp(u, 0, 1) * sums[steps];
    let i = 0;
    while (i < steps - 1 && sums[i + 1] < wanted) i++;
    return new Date(lerp(from, to, (i + (wanted - sums[i]) / (sums[i + 1] - sums[i])) / steps));
  };
}

/** The night nearest an instant, at the same minutes past midnight as `night`: back to it before noon, or on to it. */
function nightNear(date, night) {
  const wall = (d) => {
    const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: SANTA_FE.timeZone, hour: "2-digit", minute: "2-digit" }).format(d).split(":").map(Number);
    return (h % 24) * 60 + m;
  };
  const ahead = (wall(night) - wall(date) + 1440) % 1440;
  return date.getTime() + (ahead > 855 ? ahead - 1440 : ahead) * 60000;
}

/* ---------- The page ---------- */

/** Set once the picture runs: goes to a part of the page, and says whether it did. */
let go = null;

function wireLinks() {
  const menu = document.querySelector("[data-menu]");
  document.querySelector("[data-menu-open]").addEventListener("click", () => menu.showModal());
  document.querySelector("[data-menu-close]").addEventListener("click", () => menu.close());
  document.addEventListener("click", (event) => {
    const a = event.target.closest?.("a[href]");
    if (!a || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (a.getAttribute("href").startsWith("#")) {
      if (menu.open) menu.close();
      if (go?.(a.hash.slice(1))) event.preventDefault();
    } else if (go && !calm.matches && a.origin === location.origin && /^\/((work|writing)\/[a-z-]+\/)?$/.test(a.pathname)) {
      // To another page of the day: the words go at once, and the light stays until that page takes it over.
      menu.close();
      setAway(true);
      setTimeout(() => setAway(false), 4000);
    }
  });
  addEventListener("pageshow", () => setAway(false));
}

const setAway = (away) => document.querySelector("[data-page]").classList.toggle("page--away", away);

async function start() {
  let raf = 0;
  let running = false;
  const day = document.querySelector("[data-day]");
  const stage = day.querySelector("[data-stage]");
  const front = day.querySelector("[data-front]");
  const page = day.querySelector("[data-page]");
  const clockText = document.querySelector("[data-clock]");

  // ?at=<ISO instant> opens the page at a moment other than now, for pictures and tests.
  const pinned = query.has("at") && !Number.isNaN(Date.parse(query.get("at"))) ? new Date(query.get("at")) : null;
  const now = () => pinned ?? new Date(Math.floor(Date.now() / 10000) * 10000);

  const scenes = [...day.querySelectorAll("[data-scene]")].map((section, i) => ({
    section,
    wall: section.querySelector(".wall"),
    id: i ? section.querySelector(".wall").id : section.id,
    word: section.dataset.word,
    date: section.dataset.at ? new Date(section.dataset.at) : null, // none: it is the hour it really is
    pan: Number(section.dataset.pan),
    down: section.hasAttribute("data-down"), // rests with the wall down, as a page opens
    from: 0, // scrolled this far, the scene has arrived
    to: 0, // and this far, it is leaving
  }));
  const last = scenes.length - 1;
  const dateOf = (i) => scenes[i].date ?? now();

  // What the light dresses, and how each looked before, to go back to if the picture has to be given up.
  const bar = document.querySelector("[data-top]");
  const foot = document.querySelector(".colophon");
  const plain = new Map([...scenes.map((s) => s.section), foot, bar, root].map((element) => [element, element.style.cssText]));

  const scene = createScene(stage, { software: query.has("live") });
  if (!scene) return giveUp("no WebGL 2, or only in software");
  const paper = front.getContext("2d");

  /* ----- Where everything is ----- */

  // The heights the stylesheet works from, read off an element that has them for its sides.
  const ruler = document.createElement("i");
  ruler.style.cssText =
    "position: absolute; top: 0; left: 0; visibility: hidden; pointer-events: none; box-sizing: content-box;" +
    "width: var(--parapet); height: var(--dock); border: 0 solid; border-top-width: var(--rest); border-left-width: 100lvh";
  day.append(ruler);
  let size = null;

  function measure() {
    const style = getComputedStyle(ruler);
    const parapet = parseFloat(style.width);
    const dock = parseFloat(style.height);
    const rest = parseFloat(style.borderTopWidth);
    const tall = parseFloat(style.borderLeftWidth);
    // A word stands in the sky over the wall where the wall rests: docked on the front page, down on a case study.
    return { width: root.clientWidth, view: innerHeight, tall, parapet, dock, rest, rise: parapet - dock, stand: study ? parapet : dock };
  }

  /** Where each scene arrives and leaves, down the page. */
  function survey() {
    size.view = innerHeight;
    const top = day.getBoundingClientRect().top;
    scenes.forEach((s, i) => {
      const box = s.wall.getBoundingClientRect();
      const rest = box.top - top - size.rest - (s.down ? size.rise : 0);
      const bottom = box.bottom - top;
      s.rest = i ? rest : 0;
      s.from = i ? rest - size.view * 0.09 : 0;
      s.to = Math.max(s.rest + size.view * 0.05, bottom - size.view * (study ? 0.5 : i ? 0.74 : 0.58));
    });
    for (let i = 0; i < last; i++) scenes[i].to = Math.min(scenes[i].to, scenes[i + 1].from - size.view * 0.3);
    scenes[last].to = Infinity;
    size.end = day.offsetHeight - size.view;
  }

  /** The scene at a place down the page, and how far on from it toward the next. */
  function placeAt(y) {
    let i = 0;
    while (i < last && y >= scenes[i + 1].from) i++;
    const s = scenes[i];
    return { i, u: i < last && y > s.to ? clamp((y - s.to) / (scenes[i + 1].from - s.to), 0, 1) : 0 };
  }
  const placeToY = ({ i, u }) => (u ? lerp(scenes[i].to, scenes[i + 1].from, u) : scenes[i].rest);

  function fit() {
    size = measure();
    const { width, tall, rise, stand } = size;
    const height = Math.round(tall + rise);
    const small = matchMedia("(pointer: coarse)").matches;
    const ratio = Math.min(devicePixelRatio || 1, 2, Math.sqrt((small ? 3.2e6 : 5.2e6) / (width * height)));
    const links = bar.getBoundingClientRect().height;
    // The range should stand clear between the links and the wall, and the view should not run off the photographs.
    const narrowest = clamp(20 + ((width - 390) * 14) / 1050, 20, 34);
    const scale = Math.max(width / REACH, Math.min((stand - links) / PEAK, width / narrowest));
    size.scale = scale;
    size.ratio = ratio;
    size.height = height;
    size.swing = (REACH + 0.1 - width / scale) / 2; // how far the view can turn to either side
    // Where a wide, low window would have the range up among the links, its foot goes down behind the wall.
    size.sink = Math.max(0, PEAK * scale - (stand - links));
    // The opening shows more of the land, down to the town, if there is the height for it.
    size.lift = Math.min(size.rise * 0.52, scale * 3.1, size.parapet - links - PEAK * scale);
    size.caps = {
      open: Math.min(width * (width < 768 ? 0.2 : 0.118), (size.parapet - links - 12) / ABOVE),
      rest: Math.min(Math.max(33, width * 0.057), ((stand - links) * 0.5) / ABOVE),
    };
    scene.resize({
      width: Math.round(width * ratio),
      height: Math.round(height * ratio),
      ratio,
      scale: scale * ratio,
      from: WALL_AZ - (REACH + 0.1) / 2,
      to: WALL_AZ + (REACH + 0.1) / 2,
    });
    front.width = Math.round(width * ratio);
    front.height = Math.round(front.getBoundingClientRect().height * ratio);
    survey();
    drawPath();
    readied.clear();
    signature = "";
  }

  const castAs = (i) => ({
    cap: (i || study ? size.caps.rest : size.caps.open) * size.ratio,
    maxWidth: size.width * (size.width < 768 ? 0.86 : i || study ? 0.75 : 0.62) * size.ratio,
  });

  /** Has the words cast one after another, each when the page has a moment, beginning after scene `i`. */
  let castings = 0;
  function castFrom(i) {
    const turn = ++castings;
    const next = async (k) => {
      if (k > last || turn !== castings) return;
      const j = (i + k) % (last + 1);
      await scene.castAhead(scenes[j].word, castAs(j));
      idle(() => next(k + 1));
    };
    idle(() => next(1));
  }

  /* ----- Where the reader is, when the window changes shape ----- */

  // An opened phone lays the page out anew, much shorter. What was being read should still be there.
  const isBlock = (e) => !e.closest(".said, noscript") && !e.parentElement.closest("figure, li");
  const blocks = scenes.map((s) => [...s.section.querySelectorAll("h1, h2, h3, p, figure, li, .acts, .facts div")].filter(isBlock));
  let reading = null; // the scene, how far on from it, and what is at the line under the letters

  function markPlace() {
    const y = scrollY;
    const place = placeAt(y);
    const { rest } = scenes[place.i];
    reading = { place, off: y - rest, block: null };
    if (place.u || Math.abs(reading.off) < 12) return;
    for (const block of blocks[place.i]) {
      const { top, bottom, height } = block.getBoundingClientRect();
      if (!height || bottom < size.rest + 8 || (reading.block && top >= reading.top)) continue;
      Object.assign(reading, { block, top, through: Math.max(0, size.rest - top) / height });
    }
  }

  function keepPlace() {
    if (!reading) return;
    const { place, block, top, through } = reading;
    let y = placeToY(place);
    if (block) {
      const box = block.getBoundingClientRect();
      const lower = Math.max(0, top - size.rest);
      y = clamp(scrollY + box.top + through * box.height - size.rest - lower, scenes[place.i].rest, scenes[place.i].to);
    }
    scrollTo({ top: y, behavior: "instant" });
    shown = seen = scrollY;
    cut = null;
  }

  /* ----- What time it is ----- */

  const courses = [];
  let liveAt = 0;
  function setCourses() {
    const live = now();
    if (courses.length && Math.abs(live - liveAt) < 60000) return;
    liveAt = live.getTime();
    // From the hour it is now to the first scene's night: tonight's, or last night's, and in the dark of it over
    // to the night the page's day begins.
    if (last && !scenes[0].date) courses[0] = course(liveAt, nightNear(live, scenes[1].date));
    for (let i = 0; i < last; i++) courses[i] ??= course(scenes[i].date.getTime(), scenes[i + 1].date.getTime());
  }

  /**
   * The light at a place, with the time and the photographs that go with it. At rest a scene has one photograph,
   * since two laid over each other double every bush; on the way they mix as the hour does.
   */
  function lightAtPlace({ i, u }) {
    if (!u) {
      const date = dateOf(i);
      const lit = lightingAt(date);
      return { date, lit, land: landFor(lit, true) };
    }
    const date = courses[i](u);
    let lit = lightingAt(date);
    let land = landFor(lit);
    if (u < 0.2) land = blend(landFor(lit, true), land, smooth(0, 0.2, u));
    if (!scenes[i].date && u > 0.6) {
      const t = smooth(0.6, 1, u);
      const next = lightingAt(scenes[1].date);
      lit = mixLighting(lit, next, t);
      land = blend(land, landFor(next, true), t);
    } else if (u > 0.8) land = blend(land, landFor(lightingAt(scenes[i + 1].date), true), smooth(0.8, 1, u));
    return { date, lit, land };
  }

  /* ----- The letters ----- */

  /** How far each letter of a word is up, when the word as a whole is `up` of the way: one after another. */
  const letters = (word, up) => {
    const each = 0.42;
    const step = (1 - each) / Math.max(1, word.text.length - 1);
    return [...word.text].map((_, k) => {
      const t = clamp((up - k * step) / each, 0, 1);
      const out = 1 - (1 - smooth(0, 0.85, t)) ** 1.5;
      return [(1 - out) * (ABOVE * word.cap + 8 * size.ratio), smooth(0.7, 1, t)];
    });
  };

  function wordAt({ i, u }) {
    if (!u) return { index: i, up: 1 };
    return u < 0.5 ? { index: i, up: 1 - smooth(0.02, 0.47, u) } : { index: i + 1, up: smooth(0.53, 0.98, u) };
  }

  /** On a case study the word has no room once the wall has come up to the links, and goes down as it does. */
  const roomFor = (index, y) => (study && !index ? 1 - smooth(0.1, 0.92, size.rise ? y / size.rise : 1) : 1);

  /* ----- The land's photographs ----- */

  const base = day.dataset.land;
  const asked = new Map(); // photographs here or on their way, by name, and whether at full size
  const readied = new Set(); // scenes whose photographs have been asked for
  let landOn = 0;
  let landSince = 0;
  let turning = null; // the land as it was, while a photograph that has just arrived fades in over it

  async function photograph(name, full) {
    const fine = full && size.width * size.ratio > 1500;
    if (asked.has(name) && (asked.get(name) || !fine)) return;
    asked.set(name, fine);
    try {
      const answer = await fetch(`${base}${name}${fine ? "" : "-1600"}.webp`);
      if (!answer.ok) throw new Error(`${answer.status} for ${name}`);
      const picture = await createImageBitmap(await answer.blob());
      if (current && landSince && !scene.hasPhoto(name)) turning = { from: current.land, started: 0 };
      scene.addPhoto(name, picture);
      picture.close();
      landSince ||= performance.now();
      signature = "";
      wake();
    } catch (error) {
      console.warn("a photograph of the land did not load", error);
      asked.delete(name);
      setTimeout(() => readied.clear(), 5000);
    }
  }

  /** The land for a light, from the photographs that are here. */
  const landFor = (lit, still = false) => photographsFor(lit.sun, { still, has: scene.hasPhoto });
  function blend(a, b, t) {
    const sum = new Map();
    for (const [name, amount] of a) sum.set(name, (sum.get(name) ?? 0) + amount * (1 - t));
    for (const [name, amount] of b) sum.set(name, (sum.get(name) ?? 0) + amount * t);
    return [...sum].sort((p, q) => q[1] - p[1]);
  }

  /** The photograph a scene rests on, at full size. */
  function photographScene(i) {
    const { sun } = lightingAt(dateOf(i));
    return Promise.all(photographsFor(sun, { still: true }).map(([name]) => photograph(name, true)));
  }

  /** All that a scene and the way on from it need. What only passes by comes at half the size. */
  function ready(i) {
    if (i > last || readied.has(i)) return;
    readied.add(i);
    photographScene(i);
    if (i === last) return;
    for (let u = 0; u <= 1; u += 0.05) for (const [name] of photographsFor(lightingAt(courses[i](u)).sun)) photograph(name, false);
  }

  /* ----- Screens that light the wall ----- */

  const lamps = [...page.querySelectorAll("[data-lamp]")].map((figure) => ({
    figure,
    frame: figure.querySelector(".hung__frame"),
    media: figure.querySelector("[data-lamp-of], video, img"),
    strength: Number(figure.dataset.lamp),
    tint: null,
    level: 1,
  }));
  // A part may say itself what light it gives, as its screen changes.
  for (const lamp of lamps) {
    lamp.figure.addEventListener("relight", ({ detail }) => {
      Object.assign(lamp, detail);
      wake();
    });
  }
  const sample = document.createElement("canvas");
  sample.width = 16;
  sample.height = 10;
  const sampler = sample.getContext("2d", { willReadFrequently: true });

  /** The colour a screen throws, from what is on it. */
  function look(lamp) {
    const { media } = lamp;
    const here = media.tagName === "VIDEO" ? media.readyState >= 2 : media.tagName === "CANVAS" ? media.width : media.complete && media.naturalWidth;
    if (!here) return false;
    sampler.drawImage(media, 0, 0, 16, 10);
    const { data } = sampler.getImageData(0, 0, 16, 10);
    const sum = [0, 0, 0];
    for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) sum[c] += (data[i + c] / 255) ** 2.2;
    const mean = sum.map((v) => v / 160);
    const most = Math.max(...mean, 1e-4);
    lamp.first ??= most;
    lamp.tint = mean.map((v) => v / most);
    const level = clamp(most / lamp.first, 0.6, 1.5);
    const changed = Math.abs(level - lamp.level) > 0.03;
    lamp.level = level;
    return changed;
  }

  function shining(stageTop, wallLight, exposure) {
    const near = [];
    // A screen counts for less as the day comes up round it, and for no more on a night that is exposed longer.
    const beside = ((1 - 0.75 * smooth(0.02, 0.16, wallLight)) * 1.1) / exposure;
    for (const lamp of lamps) {
      const box = lamp.frame.getBoundingClientRect();
      if (!box.width || box.bottom < -200 || box.top > size.view + 240) continue;
      if (!lamp.tint) look(lamp);
      const tint = lamp.tint ?? [0.6, 0.9, 0.6];
      near.push({
        box: [box.left, box.top - stageTop, box.right, box.bottom - stageTop].map((v) => v * size.ratio),
        color: tint.map((v) => v * lamp.strength * lamp.level * beside),
      });
    }
    return near.slice(0, 4);
  }

  /* ----- Drawing ----- */

  let before = 0; // when the last frame was
  let shown = scrollY; // where the light has got to; it follows the page closely, but smoothly
  let seen = scrollY; // where the page was at the last frame
  let cut = null; // a jump across the page, while the light catches up
  let opening = null; // the first seconds: the letters come up as the light arrives
  let dragging = false;
  let current = null; // what the last picture showed
  let signature = "";
  let lastDown = 0;
  let lastHorizon = 0;
  let coarse = 1; // how much coarser to draw while things move, on a card that needs it
  let settle = 0;
  const pace = [];

  const wake = () => {
    if (!raf && running) raf = requestAnimationFrame(frame);
  };

  /** Everything in the picture for a place on the page. */
  function compose(place) {
    const { date, lit, land } = lightAtPlace(place);
    const next = scenes[Math.min(place.i + 1, last)];
    return { place, date, lit, land, pan: lerp(scenes[place.i].pan, next.pan, smooth(0, 1, place.u)), ...wordAt(place) };
  }

  /** One picture on its way to another: through the hours if they are of the same day, or else straight across. */
  function bridge(t) {
    const to = compose(cut.place);
    if (cut.course === undefined) {
      const apart = Math.abs(to.date - cut.from.date);
      cut.course = !cut.from.mixed && apart > 5 * 60000 && apart < 40 * HOUR ? course(cut.from.date.getTime(), to.date.getTime()) : null;
    }
    const e = smooth(0, 1, t);
    let light;
    if (cut.course) {
      const date = cut.course(e);
      const lit = lightingAt(date);
      light = { date, lit, land: landFor(lit) };
    } else light = { date: e < 0.5 ? cut.from.date : to.date, lit: mixLighting(cut.from.lit, to.lit, e), land: blend(cut.from.land, to.land, e) };
    let word = { index: to.index, up: calm.matches ? to.up : lerp(cut.from.up, to.up, smooth(0.45, 1, t)) };
    if (cut.from.index !== to.index) {
      if (calm.matches) word = e < 0.5 ? { index: cut.from.index, up: cut.from.up } : word;
      else word = t < 0.45 ? { index: cut.from.index, up: cut.from.up * (1 - smooth(0, 0.42, t)) } : { index: to.index, up: to.up * smooth(0.48, 1, t) };
    }
    return { ...to, ...light, ...word, mixed: true, pan: lerp(cut.from.pan, to.pan, e) };
  }

  function beginCut(time, milliseconds) {
    if (!current) return;
    cut = { from: current, started: time, milliseconds, course: undefined, place: null };
  }

  function frame(time) {
    raf = 0;
    const passed = before ? Math.min(time - before, 100) : 16;
    const y = Math.max(0, scrollY);
    setCourses();

    // Where the light is on its way to.
    if (calm.matches) {
      const { i, u } = placeAt(y);
      const place = { i: u < 0.5 ? i : i + 1, u: 0 };
      if (current && current.place.i !== place.i && !cut) beginCut(time, 380);
      shown = placeToY(place);
      if (cut) cut.place = place;
    } else if (!dragging && Math.abs(y - seen) > size.view * 1.15) {
      beginCut(time, 1100);
      shown = y;
    } else {
      shown = lerp(shown, y, 1 - Math.exp(-passed / 85));
      if (Math.abs(y - shown) < 0.5) shown = y;
    }
    seen = y;

    let picture;
    if (cut) {
      cut.place = calm.matches ? cut.place ?? placeAt(shown) : placeAt(shown);
      const t = (time - cut.started) / cut.milliseconds;
      if (t >= 1) cut = null;
      else picture = bridge(clamp(t, 0, 1));
    }
    picture ??= compose(placeAt(shown));
    if (y > 0 || !opening) ready(picture.place.i);
    if (y > 0) ready(picture.place.i + 1);

    if (opening && !cut) {
      const t = clamp((time - opening.started) / opening.milliseconds, 0, 1);
      if (picture.place.i === 0 && picture.place.u === 0) {
        const date = opening.course(1 - (1 - t) ** 2.2);
        const lit = lightingAt(date);
        Object.assign(picture, { date, lit, land: landFor(lit), up: smooth(0.12, 1, t) });
      }
      if (t >= 1) opening = null;
    }

    if (turning) {
      turning.started ||= time;
      const t = clamp((time - turning.started) / 450, 0, 1);
      picture.land = blend(turning.from, picture.land, t);
      if (t >= 1) turning = null;
    }
    const fading = turning || (landSince && landOn < 1);
    if (landSince && landOn < 1) landOn = calm.matches || opening ? 1 : clamp((time - landSince) / 700, 0, 1);

    const moving = cut || opening || shown !== y;
    render(picture, y, moving);
    current = picture;
    watch(moving || fading);

    // A card that can't keep up while things move draws them coarser, and finely again once they rest.
    if (moving && before && time - before < 400) {
      pace.push(time - before);
      if (pace.length >= 12) {
        const typical = pace.sort((a, b) => a - b)[6];
        if (typical > 21 && coarse < 3) coarse = Math.min(3, coarse * 1.3);
        else if (typical < 11 && coarse > 1) coarse = Math.max(1, coarse / 1.15);
        pace.length = 0;
      }
    }
    before = moving || fading ? time : 0;
    if (moving || fading) wake();
    else {
      markPlace();
      if (coarse > 1) {
        clearTimeout(settle);
        settle = setTimeout(wake, 90);
      }
    }
  }

  function render(picture, y, moving) {
    const { lit, land, place, index, pan } = picture;
    const up = picture.up * roomFor(index, y);
    const { ratio, height, parapet, rise, lift, sink, swing } = size;
    // How far the wall stands below its place in a scene: in the opening the page itself brings it up, and between
    // scenes it goes down and comes back, or stays there where the next one rests with it down.
    const between = cut || calm.matches ? Number(scenes[place.i].down) : scenes[Math.min(place.i + 1, last)].down && place.u ? smooth(0, 1, place.u) : place.u ? Math.sin(Math.PI * place.u) ** 2 : Number(scenes[place.i].down);
    const lowered = Math.max(rise - y, rise * between);
    const down = lowered - Math.max(rise - y, 0);
    // In the stage's own pixels, where the parapet never moves. The land moves about half as far as the wall; on a
    // case study it stays where it is, and the wall comes up in front of it.
    const horizon = study ? parapet + 3 + sink + rise - lowered : lerp(parapet + 3 + sink, parapet - lift, rise ? lowered / rise : 0);
    const stageTop = lowered - rise;
    lastHorizon = horizon;
    const { wall, wallLight, skyLight } = surfaces(lit);
    const lights = wallLight < 0.4 ? shining(stageTop, wallLight, lit.exposure) : [];
    const grid = moving ? coarse : 1;
    const whole = y < rise + 160 || down > 0;
    const word = scene.cast(scenes[index].word, castAs(index));
    const key = [
      lit.date.getTime(), index, up.toFixed(4), horizon.toFixed(2), pan.toFixed(4), landOn.toFixed(2), grid, whole,
      land.map(([name, amount]) => name + amount.toFixed(3)).join(), cut || opening ? performance.now() : "", place.u && !place.i ? place.u : "",
      lights.map((l) => l.box.map(Math.round).join() + l.color.map((v) => v.toFixed(4)).join()).join(),
    ].join("|");
    if (key !== signature) {
      signature = key;
      scene.draw({
        lit,
        az: WALL_AZ + pan * swing,
        parapet: parapet * ratio,
        horizon: horizon * ratio,
        rows: whole ? undefined : [(rise - 40) * ratio, height * ratio],
        word: up > 0 ? word : null,
        letters: up > 0 ? letters(word, up) : [],
        land,
        landOn: smooth(0, 1, landOn),
        lamps: lights,
        grid,
        clear: [(rise - lowered + 46) * ratio, (rise - lowered + 92) * ratio],
      });
      paper.drawImage(stage, 0, 0, front.width, front.height, 0, 0, front.width, front.height);
    }
    if (down !== lastDown) {
      lastDown = down;
      stage.style.transform = front.style.transform = down ? `translateY(${down.toFixed(1)}px)` : "";
    }
    dress(picture, { wall, wallLight, skyLight }, moving);
    const overhead = skyAt(lit, (horizon - rise + lowered) / size.scale, WALL_AZ + pan * swing);
    border(overhead, y > size.end - size.view * 0.15 ? wall : overhead, moving);
  }

  /* ----- What a computer picks out of the view ----- */

  let tracker = null;
  let watched = ""; // the picture the tracker was last given

  /** Gives the tracker each picture that comes to rest, and takes its boxes away while anything moves. */
  function watch(moving) {
    if (!tracker) return;
    day.classList.toggle("day--watched", tracker.enabled && !moving);
    if (moving || !tracker.enabled || signature === watched) return;
    if (watched.split("|")[1] !== signature.split("|")[1]) tracker.resize();
    watched = signature;
    const { ratio, scale, parapet } = size;
    const top = Math.max(0, -stage.getBoundingClientRect().top);
    const from = -stage.getBoundingClientRect().top;
    const boxes = [...document.querySelectorAll(".top__name, .path, .top__links a, .top__menu")].map((e) => e.getBoundingClientRect()).filter((b) => b.width);
    tracker.scene(
      {
        width: stage.width,
        height: stage.height,
        scale: scale * ratio,
        az0: WALL_AZ + current.pan * size.swing - size.width / scale / 2,
        horizon: lastHorizon * ratio,
        parapet: parapet * ratio,
        top: top * ratio,
        cover: scene.cover(),
      },
      current.lit,
      boxes.map((b) => ({ x0: (b.left - 10) * ratio, x1: (b.right + 10) * ratio, y0: (b.top + from - 8) * ratio, y1: (b.bottom + from + 8) * ratio })),
    );
  }

  const trackToggle = document.querySelector("[data-track-toggle]");
  async function track(on) {
    if (on && !tracker) {
      const [{ createTracker }, { BANDS, SUMMITS }] = await Promise.all([import("./track.js"), import("./skyline.js")]);
      const layer = document.createElement("canvas");
      layer.className = "watch";
      layer.setAttribute("aria-hidden", "true");
      front.after(layer);
      tracker = createTracker(day, scene, layer, { landmarks: SUMMITS, skyline: BANDS.crest });
    }
    tracker?.setEnabled(on);
    watched = "";
    trackToggle.textContent = on ? "Hide what a computer picks out of the view" : "Show what a computer picks out of the view";
    wake();
  }
  trackToggle.addEventListener("click", () => {
    const on = !tracker?.enabled;
    track(on);
    try {
      localStorage.setItem("blob-tracking", on ? "on" : "off");
    } catch {
      // The choice still holds for this visit.
    }
  });

  /* ----- What the light does to the page ----- */

  // The scenes in sight are dressed: the one the page is at, and the next. The rest of the page follows when the
  // light comes to rest, so that the whole of it isn't restyled at every step.
  const worn = new Map([...plain.keys()].map((element) => [element, {}]));
  let wearers = [];
  function dressOnly(elements) {
    for (const element of wearers) {
      if (elements.includes(element)) continue;
      element.style.cssText = plain.get(element);
      worn.set(element, {});
    }
    wearers = elements;
  }
  const wear = (name, value, elements = wearers) => {
    for (const element of elements) {
      const has = worn.get(element);
      if (has[name] === value) continue;
      has[name] = value;
      element.style.setProperty(name, value);
    }
  };

  /** Near-black or near-white text, and all the way to black or white where what is behind it is in between. */
  function inkFor(light, even = EVEN) {
    const dark = light < even;
    const contrast = dark ? (0.86 + 0.05) / (light + 0.05) : (light + 0.05) / (0.0101 + 0.05);
    const pure = clamp((6.5 - contrast) / 1.5, 0, 1);
    const ink = (dark ? [238, 241, 236] : [20, 26, 33]).map((v) => Math.round(lerp(v, dark ? 255 : 0, pure)));
    return { ink: `rgb(${ink.join(" ")})`, contrast };
  }

  function dress({ lit, date, place }, { wall, wallLight, skyLight }, moving) {
    const dark = wallLight < EVEN;
    root.classList.toggle("dark", dark);
    root.classList.toggle("sky-dark", skyLight < EVEN_SKY);
    if (wearers[0] !== scenes[place.i].section) dressOnly([scenes[place.i].section, place.i < last ? scenes[place.i + 1].section : foot]);
    const plaster = `rgb(${wall.map((v) => Math.round(v * 255)).join(" ")})`;
    const onWall = inkFor(wallLight);
    // The quieter text is at full strength where the wall is mid-grey, and nearly so by the light of a screen.
    const strength = `${Math.round(lerp(100, dark ? 92 : 82, clamp((onWall.contrast - 6) / 3, 0, 1)))}%`;
    for (const elements of moving ? [wearers] : [wearers, [root]]) {
      wear("--wall", plaster, elements);
      wear("--ink", onWall.ink, elements);
      wear("--soft-share", strength, elements);
    }
    // Around sunrise and sunset the sky is neither light nor dark, and the links over it get more of a halo.
    const onSky = inkFor(skyLight, EVEN_SKY);
    wear("--sky-ink", onSky.ink, [bar]);
    wear("--halo", lerp(0.5, 0.95, clamp((8 - onSky.contrast) / 2.5, 0, 1)).toFixed(2), [bar]);

    // Shadows fall away from the sun or the moon while it is in front of the wall, and straight down, softly, from
    // the sky when it isn't.
    const length = Math.hypot(...lit.keyWall) || 1;
    const [x, down, out] = lit.keyWall.map((v) => v / length);
    const luma = (c) => 0.21 * c[0] + 0.72 * c[1] + 0.07 * c[2];
    const direct = luma(lit.keyColor) * Math.max(out, 0);
    const strong = smooth(0, 0.16, out) * smooth(0.02, 0.5, direct / (direct + luma(lit.ambient) * 0.8 + 1e-6));
    const far = 22 / Math.max(out, 0.42);
    wear("--dx", `${lerp(0, -x * far, strong).toFixed(1)}px`);
    wear("--dy", `${lerp(9, Math.max(-down * far, 5), strong).toFixed(1)}px`);
    wear("--shade", lerp(dark ? 0.5 : 0.28, 0.44, strong).toFixed(2));

    const text = `Santa Fe, ${timeOf(date)}`;
    if (clockText.textContent !== text) clockText.textContent = text;
    markPath(place, lit, date);
  }

  // What borders on the page: a phone's bars take the sky's colour, and so does what shows when the page is pulled
  // past its top; past its foot it is the wall's.
  const bars = document.querySelector('meta[name="theme-color"]');
  let bordered = "";
  let borderedAt = 0;
  function border(sky, beyond, moving) {
    const [above, back] = [sky, beyond].map((color) => `rgb(${color.map((v) => Math.round(v * 255)).join(", ")})`);
    if (above + back === bordered || (moving && performance.now() - borderedAt < 120)) return;
    bordered = above + back;
    borderedAt = performance.now();
    bars.content = above;
    root.style.backgroundColor = back;
  }

  /* ----- The sun's path, over the page ----- */

  const path = document.querySelector("[data-path]");
  const sun = path.querySelector("[data-sun]");
  const stops = [...path.querySelectorAll(".path__stops a")];
  const hours = stops.map((a) => new Date(a.dataset.at)); // the hour of each, the same on every page
  const linksHere = [...document.querySelectorAll(".path__stops a, .menu__stops a")];
  const across = (stop) => (stop ? (stop - 0.5) / stops.length : 0);
  const pathSize = { width: 0, height: 0 };
  const heightOf = (elevation) => 18 - (elevation > 0 ? elevation * 0.4 : elevation * 0.075); // of 60

  // From the hour it is now to the first stop, and on from each to the next.
  let route = null;
  let routedAt = 0;
  function setRoute() {
    const live = now();
    if (route && Math.abs(live - routedAt) < 60000) return;
    routedAt = live.getTime();
    route = [course(routedAt, nightNear(live, hours[0])), ...(route?.slice(1) ?? hours.slice(1).map((hour, k) => course(hours[k].getTime(), hour.getTime())))];
  }

  function drawPath() {
    pathSize.width = path.offsetWidth;
    pathSize.height = path.offsetHeight;
    if (!pathSize.width) return;
    setRoute();
    const points = [];
    const mark = (x, date) => points.push(`${(x * 720).toFixed(1)},${heightOf(lightingAt(date).sun.elevation).toFixed(1)}`);
    route.forEach((leg, k) => {
      for (let u = 0; u < 1; u += 0.04) mark(lerp(across(k), across(k + 1), u), leg(u));
    });
    const end = hours.at(-1).getTime();
    for (let u = 0; u <= 1; u += 0.1) mark(lerp(across(stops.length), 1, u), new Date(end + u * 0.9 * HOUR));
    path.querySelector("polyline").setAttribute("points", points.join(" "));
    stops.forEach((a, k) => a.style.setProperty("--y", ((heightOf(lightingAt(hours[k]).sun.elevation) / 60) * 100).toFixed(1)));
    sun.hidden = false;
  }

  /** The hour it is now, on the day that the page is about. */
  function sameHour(date) {
    const day = 24 * HOUR;
    return new Date(hours[0].getTime() + ((((date - hours[0]) % day) + day) % day));
  }

  /** Where an hour of the page's day is along the path. */
  function whereOn(date) {
    let k = 0;
    while (k < hours.length - 2 && date >= hours[k + 1]) k++;
    let [from, to] = [0, 1];
    for (let n = 0; n < 12; n++) {
      const middle = (from + to) / 2;
      if (route[k + 1](middle) < date) from = middle;
      else to = middle;
    }
    return lerp(across(k + 1), across(k + 2), (from + to) / 2);
  }

  function markPath({ i, u }, lit, date) {
    if (!study) {
      const here = scenes[u < 0.5 ? i : i + 1].id;
      for (const a of linksHere) {
        const on = a.hash === `#${here}`;
        if (on !== a.hasAttribute("aria-current")) on ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current");
      }
    }
    if (sun.hidden || !pathSize.width) return;
    const x = study ? whereOn(scenes[i].date ? date : sameHour(date)) : u ? lerp(across(i), across(i + 1), u) : across(i);
    sun.style.transform = `translate(${(x * pathSize.width).toFixed(1)}px, ${((heightOf(lit.sun.elevation) / 60) * pathSize.height).toFixed(1)}px)`;
    sun.dataset.down = String(lit.sun.elevation < -0.8);
  }

  // The sun can be taken along its path, and takes the page with it. On a case study it only shows the hour.
  if (!study) sun.addEventListener("pointerdown", (event) => {
    dragging = true;
    sun.setPointerCapture(event.pointerId);
  });
  sun.addEventListener("pointermove", (event) => {
    if (!dragging) return;
    const box = path.getBoundingClientRect();
    const x = clamp((event.clientX - box.left) / box.width, 0, across(last));
    let i = 0;
    while (i < last - 1 && x >= across(i + 1)) i++;
    scrollTo({ top: placeToY({ i, u: clamp((x - across(i)) / (across(i + 1) - across(i)), 0, 1) }), behavior: "instant" });
  });
  for (const name of ["pointerup", "pointercancel"]) sun.addEventListener(name, () => (dragging = false));

  /* ----- Going somewhere ----- */

  go = (id) => {
    const target = document.getElementById(id);
    if (!target) return false;
    const y = id === "top" ? 0 : target.getBoundingClientRect().top + scrollY - size.rest;
    ready(scenes.findIndex((s) => s.section.contains(target)));
    history.pushState(null, "", id === "top" ? location.pathname + location.search : `#${id}`);
    const arrive = () => {
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
    };
    if (calm.matches || Math.abs(y - scrollY) < size.view * 1.15) {
      scrollTo({ top: y, behavior: calm.matches ? "instant" : "smooth" });
      arrive();
    } else {
      // Far away: the words go, the hours run, and the new ones are there.
      page.classList.add("page--away");
      setTimeout(() => {
        scrollTo({ top: y, behavior: "instant" });
        arrive();
        setTimeout(() => page.classList.remove("page--away"), 520);
      }, 150);
    }
    return true;
  };

  /* ----- From one page of the site to the next ----- */

  /** Leaves word of the light for the page that comes after this one. */
  function handOver() {
    if (!current) return;
    try {
      sessionStorage.setItem("light", JSON.stringify({ left: Date.now(), date: current.date.getTime(), pan: current.pan, word: current.up > 0.9 ? scenes[current.index].word : "" }));
    } catch {
      // The next page opens by itself, then.
    }
  }

  /** The light of the page before, if this one follows straight from it. */
  function takeOver() {
    try {
      const left = JSON.parse(sessionStorage.getItem("light"));
      sessionStorage.removeItem("light");
      return left && Date.now() - left.left < 8000 ? left : null;
    } catch {
      return null;
    }
  }

  /* ----- Running it ----- */

  try {
    await document.fonts.load('900 100px "Archivo Relief"');
  } catch {
    // The fallback still draws legible letters.
  }
  setCourses();
  fit();

  const first = placeAt(scrollY).i;
  const cast = scene.castAhead(scenes[first].word, castAs(first));
  await Promise.race([Promise.all([cast, photographScene(first)]), new Promise((done) => setTimeout(done, 1200))]);

  // The first picture readies the card, and the next two are timed, drawn coarsely. A computer that has to draw them
  // itself takes a while over even that, and is better off with the stills. One in full then says how finely to
  // draw while things move.
  const timed = (grid) => {
    const started = performance.now();
    coarse = grid;
    signature = "";
    render(compose(placeAt(scrollY)), scrollY, true);
    scene.finish();
    return performance.now() - started;
  };
  timed(4);
  const took = Math.min(timed(4), timed(4));
  if (took > 32 && !query.has("live")) return giveUp(`too slow: ${Math.round(took)} ms for a coarse picture`);
  coarse = clamp(Math.sqrt(Math.max(0, timed(1) - took) / 11), 1, 3);
  signature = "";

  const left = calm.matches || query.has("still") ? null : takeOver();
  if (left) {
    // From another page of the site: the light starts as it was there, and runs to this page's hour.
    const here = compose(placeAt(scrollY));
    landOn = landSince ? 1 : 0;
    if (left.word !== scenes[here.index].word || Math.abs(left.date - here.date) > 60000) {
      const lit = lightingAt(new Date(left.date));
      current = { ...here, date: new Date(left.date), lit, land: landFor(lit, true), pan: left.pan, up: 0 };
      beginCut(performance.now() + 120, 1500);
    }
  } else if (scrollY < 4 && !calm.matches && !query.has("still")) {
    const live = dateOf(0).getTime();
    opening = { started: performance.now() + 60, milliseconds: study ? 1500 : 1900, course: course(live - 1.1 * HOUR, live) };
  } else if (landSince) landOn = 1;
  root.classList.toggle("carried", Boolean(left));
  root.classList.add("drawn");
  running = true;
  window.arrive?.();
  trackToggle.hidden = false;
  try {
    if (localStorage.getItem("blob-tracking") === "on") track(true);
  } catch {
    // No storage: it stays off until it is asked for.
  }
  wake();

  addEventListener("scroll", wake, { passive: true });
  setInterval(() => {
    if (!document.hidden && !scenes[0].date && placeAt(scrollY).i === 0) wake();
  }, 20000);
  addEventListener("pagehide", handOver);
  stage.addEventListener("webglcontextlost", () => giveUp("the graphics card went away"));

  const shapeOf = ({ width, tall, dock, parapet }) => [width, tall, dock, parapet, devicePixelRatio * 100].map(Math.round).join();
  let shape = shapeOf(size);
  const reshape = () => {
    const next = shapeOf(measure());
    if (next !== shape) {
      shape = next;
      fit();
      keepPlace();
      castFrom(placeAt(scrollY).i);
    } else survey();
    wake();
  };
  addEventListener("resize", reshape);
  new ResizeObserver(reshape).observe(day);

  // What a screen shows sets the colour it throws on the wall.
  setInterval(() => {
    if (document.hidden) return;
    let changed = false;
    for (const lamp of lamps) if (lamp.media.tagName === "VIDEO" && !lamp.media.paused) changed = look(lamp) || changed;
    if (changed) wake();
  }, 300);

  // Everything the page needs further down, once it has everything it opens with.
  setTimeout(() => {
    castFrom(first);
    import("./stars.js").then((stars) => {
      scene.addStars(stars);
      signature = "";
      wake();
    });
  }, opening ? 2100 : 300);

  function giveUp(why) {
    console.info(`Showing stills instead of the live light: ${why}`);
    window.arrive?.();
    running = false;
    cancelAnimationFrame(raf);
    go = null;
    for (const [element, style] of plain) element.style.cssText = style;
    root.classList.remove("drawn", "dark", "sky-dark");
    root.classList.add("flat");
    day.querySelector(".still img").loading = "eager";
  }
}

/* ---------- Recordings ---------- */

/** Recordings run, without sound, while they are on screen, and stop for good when the reader stops them. */
function wireRecordings() {
  for (const video of document.querySelectorAll("video[data-play]")) {
    const button = video.closest("figure").querySelector("[data-play-toggle]");
    let wanted = !calm.matches;
    let seen = false;
    const settle = () => {
      if (wanted && seen) video.play().catch(() => {});
      else video.pause();
      button.textContent = wanted ? "Pause" : "Play";
    };
    video.controls = false;
    button.hidden = false;
    button.addEventListener("click", () => {
      wanted = !wanted;
      settle();
    });
    // One that doesn't go round stays on its last picture until it's asked for again.
    video.addEventListener("ended", () => {
      wanted = false;
      settle();
    });
    // The still is asked for about a screen before the recording is reached.
    new IntersectionObserver(([entry], watch) => {
      if (!entry.isIntersecting) return;
      video.poster = (matchMedia("(max-width: 47.99rem)").matches && video.dataset.posterNarrow) || video.dataset.poster;
      watch.disconnect();
    }, { rootMargin: "120% 0px" }).observe(video);
    new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting;
      settle();
    }, { threshold: 0.3 }).observe(video);
    settle();
  }
}

wireLinks();
wireRecordings();
start().catch((error) => {
  console.error("the picture did not start", error);
  go = null;
  root.classList.remove("drawn");
  root.classList.add("flat");
});
