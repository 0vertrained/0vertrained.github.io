// Astrolabe on an opened phone, for the reader to try. The questions, the marking and the timing are the app's own
// (astrolabe-engine.js), and so is most of what it says. Blue means the book is closed and an answer counts. White means it is
// open, and nothing done there lights a star. The progress it starts from is made up (tools/astrolabe/days.mjs).

import { initChart } from "./chart.js";
import { BY, DAY, Lesson, comes, count, dayOf, fading, frontier, is, path, questions, replay, set, show, timing, toGo, topic, wayTo, when } from "./astrolabe-engine.js";

const FIRST_SEED = 87109; // “it” takes 90% from “dog” and 10% from “ball”
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const names = Object.fromEntries(topic.ideas.map((d) => [d.id, d.name]));
const asks = (id) => Object.hasOwn(questions, id);
/** A name inside a sentence: "Null space" becomes "null space", and F1 stays F1. */
const inside = (id) => (/^([A-Z][A-Z\d]|K-)/.test(names[id]) ? names[id] : names[id][0].toLowerCase() + names[id].slice(1));
const listed = (ids) => ids.map(inside).join(", ").replace(/, ([^,]+)$/, " and $1");
const soft = (t) => t * t * (3 - 2 * t);

const ICONS = {
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  peek: '<path d="M12 7.3C10 5.9 7.200 5.500 3.800 5.800v12.400c3.400-.3 6.200.1 8.200 1.500M12 7.300v12.400M12 7.300c1.300-1 3-1.500 5-1.600"/><path d="M20.200 9v9.200c-3.400-.3-6.200.1-8.200 1.500" stroke-dasharray="2.200 2.600"/>',
  back: '<path d="M8.500 6h11v12h-11L3 12zM12 9.500l5 5M17 9.500l-5 5"/>',
};
const icon = (name) => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
const tool = (name, words) => `<button type="button" class="sheet__tool" data-do="${name}">${icon(name)}<span>${words}</span></button>`;
const go = (words) => `<button type="button" class="sheet__go" data-do="go">${words}</button>`;

/* ---------- A question on the page ---------- */

const KEYS = { num: [..."1234567890-", "back"], dec: [..."1234567890.-", "back"] };
const SAID = { "-": "minus", back: "delete", ".": "point" };
const keypad = (kind) =>
  `<div class="keys keys--${kind}" role="group" aria-label="Number keys">${KEYS[kind].map((k) => `<button type="button" data-key="${k}"${SAID[k] ? ` aria-label="${SAID[k]}"` : ""}>${k === "back" ? icon("back") : k.replace("-", "−")}</button>`).join("")}</div>`;

let group = 0;

/** Everything a question needs, on the blue page or on the white one, and how to keep it in step with the lesson. */
function sheet(l, { law = "", head }) {
  const { b } = l;
  // Which blank of the page is which step: they are filled in in the lesson's order, table by table.
  const order = { data: [], lines: [] };
  l.blanks.forEach(({ where }, i) => order[where]?.push(i));
  const wide = l.blanks.map((_, i) => String(b.steps[i].t ?? show(b.steps[i].n)).length);
  const blank = (where) => {
    const i = order[where].shift();
    return `<input class="blank" type="text" inputmode="none" autocomplete="off" data-blank="${i}" style="--wide: ${Math.max(2, ...wide)}">`;
  };
  const cell = (k) => (k === "?" ? blank("data") : typeof k === "number" ? show(k) : set(k));
  const table = b.data
    ? `<table class="sheet__table${b.data.of.length > 4 ? " sheet__table--long" : ""}">${b.data.head ? `<thead><tr>${b.data.head.map((k) => (k ? `<th scope="col">${set(k)}</th>` : "<td></td>")).join("")}</tr></thead>` : ""}<tbody>${b.data.of.map((row) => `<tr>${row.map((k) => `<td>${cell(k)}</td>`).join("")}</tr>`).join("")}</tbody></table>`
    : "";
  let said = 0;
  const lines = b.lines
    ? `<ol class="sheet__lines">${b.lines.map((line) => {
        const from = order.lines[0] ?? said;
        said = from;
        return `<li data-from="${from}">${set(line).replace(/\?/g, () => blank("lines"))}</li>`;
      }).join("")}</ol>`
    : "";
  const options = b.pick
    ? `<div class="options" role="radiogroup" aria-label="Choices">${(++group, b.pick).map(([words], i) => `<label class="option"><input type="radio" name="star-pick-${group}" value="${i}"><i aria-hidden="true"></i><span>${set(words)}</span></label>`).join("")}</div>`
    : "";
  const page = document.createElement("div");
  page.className = "sheet__in";
  page.innerHTML = `
    <div class="sheet__left">
      ${law ? `<p class="sheet__law">${law}</p>` : '<div class="sheet__sky"></div>'}
      <div class="sheet__stage">${table}${lines}</div>
    </div>
    <div class="sheet__right">
      <p class="sheet__head"><b>${names[l.id]}</b><span>${head}</span></p>
      <p class="sheet__title${l.title.length > 44 ? " sheet__title--long" : ""}"></p>
      <p class="sheet__say"></p>
      <div class="sheet__hands">${options || keypad(l.pad)}</div>
      <div class="sheet__acts">${tool("close", "Close")}${law ? "" : tool("peek", "Peek")}${go("Check")}</div>
    </div>`;
  const find = (s) => page.querySelector(s);
  const blanks = [...page.querySelectorAll(".blank")].sort((p, q) => p.dataset.blank - q.dataset.blank);
  const choices = [...page.querySelectorAll(".option input")];
  const button = find(".sheet__go");

  function sync() {
    find(".sheet__title").innerHTML = set(l.title);
    find(".sheet__say").innerHTML = set(l.voice);
    blanks.forEach((input, i) => {
      const done = i < l.filled.length;
      const now = i === l.step && !l.done;
      const value = done ? show(l.filled[i]) : now ? l.typed.replace("-", "−") : "";
      if (input.value !== value) input.value = value;
      input.readOnly = !now;
      input.disabled = !done && !now;
      input.classList.toggle("blank--done", done);
      input.classList.toggle("blank--wrong", now && l.wrong);
      input.setAttribute("aria-label", b.steps[i].say.replace(/[*~«»]/g, ""));
    });
    for (const li of page.querySelectorAll("[data-from]")) li.classList.toggle("later", Number(li.dataset.from) > l.step);
    choices.forEach((input, i) => {
      input.checked = i === l.chosen;
      input.disabled = l.done || l.out.has(i);
      const { classList } = input.closest(".option");
      classList.toggle("option--right", l.done && i === l.right);
      classList.toggle("option--out", l.out.has(i));
    });
    find(".keys")?.toggleAttribute("inert", l.done);
    button.textContent = l.button;
    button.setAttribute("aria-disabled", String(l.blue && !l.given));
  }
  /** What a real keyboard or a paste put into the blank, key by key as the app would take it. */
  page.addEventListener("input", ({ target }) => {
    if (target.matches(".blank")) {
      const typed = target.value.replace("−", "-");
      Object.assign(l, { typed: "", wrong: false });
      for (const k of typed) if (l.takes(k)) l.key(k);
    } else if (target.matches(".option input")) l.chosen = Number(target.value);
    sync();
  });
  page.addEventListener("click", ({ target }) => {
    const key = target.closest("[data-key]");
    if (!key) return;
    l.key(key.dataset.key);
    sync();
  });
  sync();
  return {
    page,
    sync,
    focus: () => (l.done ? button : (blanks[l.step] ?? choices.find((c) => !c.disabled) ?? button)).focus({ preventScroll: true }),
  };
}

/* ---------- The part ---------- */

export async function initStar(root) {
  const glass = root.querySelector("[data-star-glass]");
  const said = root.querySelector("[data-star-said]");
  const [timer, days] = await Promise.all([
    timing(),
    fetch(new URL("../../data/astrolabe-days.json", import.meta.url)).then((r) => r.json()),
    document.fonts.load('500 12px "Commissioner"').catch(() => {}),
  ]);

  const now = () => Date.now();
  const start = now();
  const log = days.map(({ ago, ...entry }) => ({ ...entry, t: start - ago * DAY }));
  let know = replay(log, timer);
  const record = (entry) => {
    log.push({ i: `now${String(log.length).padStart(4, "0")}`, t: now(), ...entry });
    know = replay(log, timer);
  };

  const canvas = document.createElement("canvas");
  canvas.className = "duo__sky";
  const night = document.createElement("div");
  night.className = "sheet sheet--night";
  const paper = document.createElement("div");
  paper.className = "sheet sheet--paper";
  paper.hidden = true;
  const roll = document.createElement("i");
  roll.className = "duo__roll";
  roll.hidden = true;
  canvas.setAttribute("role", "img");
  glass.append(canvas, night, paper, roll);
  root.classList.add("star--live");

  const chart = initChart(canvas, { topic: { ...topic, names }, path });

  /* ----- What a star is, by the app's own rules (standing and girth in its js/main.js) ----- */

  const known = (id) => Boolean(know.cards[id]);
  const due = (id) => dayOf(know.cards[id].due) <= dayOf(now());
  const next = () => frontier(know.cards, topic);
  function looks(id) {
    const card = know.cards[id];
    const d = BY[id];
    if (card) {
      const r = card.f ? Math.min(6.6, 2.9 + 0.62 * Math.log(1 + (card.due - card.last) / DAY)) : 3.3;
      return due(id) ? { kind: "fading", r: Math.max(5, r) } : { kind: "lit", r };
    }
    if (id === ahead) return { kind: "now", r: 4 };
    if (id === topic.goal) return { kind: "goal", r: 11 };
    return { kind: "ahead", r: d.needed ? 2.7 : 1.9, needed: d.needed };
  }
  let ahead = next();
  const weakest = () => fading(know.cards, timer, now());
  /** What it would ask next: what comes next on the map, then what is fading, then anything it can ask at all. */
  const suggested = (but) => [ahead, ...weakest(), ...topic.ideas.filter((d) => !known(d.id)).map((d) => d.id), ...Object.keys(questions)].find((id) => id && id !== but && asks(id));
  function paint(fresh) {
    ahead = next();
    const stops = ahead && BY[ahead].needed ? wayTo(ahead) : [];
    const tired = weakest();
    chart.dress(looks, { stops, fresh, names: [ahead, topic.goal, ...tired] });
    canvas.setAttribute("aria-label", `A chart of ${topic.ideas.length} stars, one for each idea in ${topic.name.toLowerCase()}. ${Object.keys(know.cards).length} are lit${tired.length ? `, and ${tired.length} of those are fading` : ""}.`);
  }

  /* ----- Where the sky is, and how close ----- */

  let view = "home"; // home, star, ask, book
  let id = null; // the idea it is about
  let blue = null; // the question on the blue page
  let white = null; // the same one, on the white page
  let lesson = null;
  let slipped = false; // was the book opened since this idea was asked?
  let busy = false;

  const wide = () => glass.clientWidth >= 600;
  function pose(ms) {
    const { w, h } = chart.size;
    const two = wide();
    const near = view === "ask" || view === "book";
    const [w0, h0] = two ? [w / 2, h] : [w, near ? 118 : h * 0.6];
    const base = (two ? Math.min(w / 2, h) : Math.min(w, h * 0.6)) / 2.4;
    const words = two ? [w * 0.42, 0, w * 0.52, 0, 1] : [0, h0 - (near ? 34 : 26), 0, h0 + (near ? 6 : 30), 1];
    const foot = two ? [0, h * 0.36, 0, h * 0.47, near ? 1 : 0] : [0, h, 0, h + 1, 0];
    if (view === "home") return chart.fly(null, { k: base, x: w0 / 2, y: h0 / 2, quiet: [words, foot], ms });
    return chart.fly(id, { k: base * (near ? 2.2 : 1.7), x: w0 / 2, y: two && near ? h * 0.2 : h0 / 2, quiet: [words, foot], ms });
  }

  /* ----- The words ----- */

  const tell = (words) => (said.textContent = words.replace(/<[^>]+>/g, ""));

  function state(id) {
    const card = know.cards[id];
    if (card?.f) {
      const recall = `You’d recall it today ${Math.min(99, Math.round(100 * timer.recall(card, now())))} times in 100.`;
      return due(id) ? `${recall} Time to bring it back.` : `${recall} It comes back ${when(card.due, now(), dayOf)}.`;
    }
    if (card) return "Worked out from other answers, and not asked yet.";
    const missing = BY[id].rests.filter((p) => !known(p));
    if (missing.length) return `It rests on ${listed(missing)}, still to come.`;
    return `${id === ahead ? "Next to learn" : "Ready to learn"}. What it rests on is already in this sky.`;
  }

  const jump = () => `<label class="sheet__jump"><span>Another star</span><select aria-label="Fly to an idea"><option value="">Choose one</option>${Object.entries(topic.groups).map(([g, [name]]) => `<optgroup label="${name}">${topic.ideas.filter((d) => d.group === g).map((d) => `<option value="${d.id}"${d.id === id && view === "star" ? " selected" : ""}>${d.name}${known(d.id) ? (due(d.id) ? ", fading" : ", lit") : ""}</option>`).join("")}</optgroup>`).join("")}</select></label>`;

  function low(big, more, act, close) {
    const lit = Object.keys(know.cards).length;
    night.innerHTML = `<div class="sheet__in sheet__in--low"><div class="sheet__right">
      <p class="sheet__head"><b>${topic.name}</b><span>${lit} of ${topic.ideas.length} ideas</span></p>
      <div class="sheet__low"><p class="sheet__big">${big}</p><p class="sheet__say">${more}</p>${jump()}</div>
      <div class="sheet__acts">${close ? tool("close", "Close") : ""}${act ? go(act) : ""}</div>
    </div></div>`;
    night.dataset.view = view;
  }

  /** The whole sky, and what to do next. */
  function home({ big, more, act = "Ask me" } = {}, ms = 1100) {
    view = "home";
    id = suggested();
    chart.choose(null);
    if (!big) {
      const orange = weakest().filter(asks);
      if (id === ahead) [big, more] = ["One new idea today", `${names[id]}, ${BY[id].needed ? `the next step on the way to ${topic.way}` : `next in ${topic.name.toLowerCase()}`}.`];
      else if (orange.length) [big, more] = [`${count(orange.length)} idea${orange.length > 1 ? "s are" : " is"} fading`, "Bring them back from memory."];
      else [big, more] = [names[id], state(id)];
    }
    low(big, more, act);
    return pose(ms);
  }

  /** One star: what it is, and how well it would be remembered today. */
  function visit(which) {
    view = "star";
    id = which;
    slipped = false;
    chart.choose(id);
    const rule = known(id) && due(id) ? "" : `<span class="sheet__rule">${set(BY[id].rule)}</span> `;
    low(names[id], `${rule}${asks(id) ? state(id) : `${state(id)} The app asks this one with a picture, so not here.`}`, asks(id) ? "Ask me" : "", true);
    tell(`${names[id]}. ${state(id)}`);
    return pose(1000);
  }

  /* ----- Asking ----- */

  let turns = 0;
  const seed = () => (turns++ === 0 && id === "ml-attend" ? FIRST_SEED : 1 + Math.floor(Math.random() * 1e6));
  const plan = () => ({ things: true, beats: [questions[id]] });

  async function ask(which, { keyboard, fly = true } = {}) {
    id = which;
    view = "ask";
    chart.choose(null);
    let l;
    do {
      l = new Lesson(id, plan(), { seed: seed(), blue: true, size: 1, still: () => true });
      l.enter(0);
    } while (lesson && lesson.id === id && l.same(lesson)); // never the same numbers twice in a row
    lesson = l;
    blue = sheet(l, { head: slipped ? "Closed book, new numbers" : "Closed book" });
    night.replaceChildren(blue.page);
    night.dataset.view = "ask";
    fit();
    if (fly) pose(1100);
    tell(`From memory. ${l.title}. ${l.voice}`);
    if (keyboard || matchMedia("(hover: hover)").matches) blue.focus();
  }

  async function check(keyboard) {
    const book = view === "book";
    const l = lesson;
    const on = book ? white : blue;
    if (book && l.done) return closeBook(keyboard);
    if (!l.given) {
      if (!book) return;
      // Show me: the page fills in the next step, or ticks the right one.
      l.helped = true;
      if (l.asks === "steps") l.fill();
      else {
        l.chosen = l.right;
        l.finish();
      }
      on.sync();
      tell(`${l.title}. ${l.voice}`);
      return on.focus();
    }
    const right = l.check();
    if (right && !l.done) {
      on.sync();
      tell(`Right. ${l.voice}`);
      return on.focus();
    }
    if (book) {
      on.sync();
      tell(`${l.title}. ${l.voice}`);
      return on.focus();
    }
    on.sync();
    if (right) return light(keyboard);
    if (known(id) && !slipped) record({ k: "review", id, ok: false });
    slipped = true;
    busy = true;
    await new Promise((done) => setTimeout(done, calm.matches ? 0 : 480));
    busy = false;
    return openBook(keyboard);
  }

  /** Right, from memory: the star lights. */
  async function light(keyboard) {
    busy = true;
    const was = know.cards[id];
    const fresh = !was;
    if (fresh) record({ k: "learn", id });
    else if (!slipped) record({ k: "review", id, ok: true });
    night.classList.add("sheet--gone");
    tell("Right.");
    await new Promise((done) => setTimeout(done, calm.matches ? 0 : 260));
    paint(true);
    await chart.flash(id);
    const lit = id;
    const card = know.cards[lit];
    const left = toGo(know.cards, topic);
    const gap = was?.last && !slipped && card.due - card.last > was.due - was.last && was.f;
    const words = fresh
      ? { big: `${count(left)} idea${left === 1 ? "" : "s"} left on the way to ${topic.way}`, more: `${names[lit]} ${is(names[lit])} in the sky. ${comes(names[lit])} back tomorrow, to make sure it stuck.` }
      : { big: `${names[lit]} ${is(names[lit])} bright again`, more: slipped ? `${comes(names[lit])} back tomorrow, because it took the book this time.` : `${comes(names[lit])} back ${when(card.due, now(), dayOf)}${gap ? ", a longer gap than last time" : ""}.` };
    slipped = false;
    night.classList.remove("sheet--gone");
    home({ ...words, act: "Another" }, 1500);
    tell(`${words.big}. ${words.more}`);
    busy = false;
    if (keyboard) night.querySelector(".sheet__go")?.focus({ preventScroll: true });
  }

  function peek(keyboard) {
    if (known(id) && !slipped) record({ k: "review", id, ok: false });
    slipped = true;
    return openBook(keyboard);
  }

  async function openBook(keyboard) {
    busy = true;
    view = "book";
    const l = new Lesson(id, plan(), { seed: lesson.seed, book: true, size: 1, still: () => true });
    l.enter(0);
    l.take(lesson);
    lesson = l;
    white = sheet(l, { law: set(BY[id].rule), head: "Open book" });
    paper.replaceChildren(white.page);
    fit();
    tell(`The book is open. ${l.voice || l.title}`);
    await turn(true);
    night.inert = true;
    busy = false;
    if (keyboard || matchMedia("(hover: hover)").matches) white.focus();
  }

  /** Back to the blue page, with new numbers. */
  async function closeBook(keyboard) {
    busy = true;
    night.inert = false;
    await ask(id, { fly: false });
    await turn(false);
    busy = false;
    if (keyboard || matchMedia("(hover: hover)").matches) blue.focus();
  }

  async function leave() {
    busy = true;
    const book = view === "book";
    night.inert = false;
    paint();
    const missed = slipped && (known(id)
      ? { big: `${names[id]} ${comes(names[id]) === "They come" ? "come" : "comes"} back tomorrow`, more: "With the book open it’s practice, and only an answer from memory counts." }
      : { big: `${names[id]} ${is(names[id])} not lit yet`, more: "With the book open it’s practice. A star only lights from memory." });
    slipped = false;
    const there = home(missed || undefined, book ? 0 : 1100);
    if (book) await turn(false);
    await there;
    busy = false;
  }

  /* ----- The page that turns: a sheet rolled round a cylinder, which moves across at a slant ----- */

  function shine(t) {
    // The wall takes the light of the screen: blue with the book closed, and white, and more of it, once it's open.
    root.dispatchEvent(new CustomEvent("relight", { detail: { tint: [0.1 + 0.88 * t, 0.2 + 0.79 * t, 1], level: 1 + 0.9 * t } }));
  }

  async function turn(open) {
    paper.style.clipPath = open ? "inset(0 0 0 100%)" : "none";
    paper.hidden = false;
    const w = glass.clientWidth;
    const h = glass.clientHeight;
    if (calm.matches) {
      paper.hidden = !open;
      paper.style.clipPath = "none";
      return shine(open ? 1 : 0);
    }
    const lean = Math.min(h * 0.24, w * 0.3);
    const thick = 74;
    const angle = Math.atan2(lean, h);
    const long = Math.hypot(lean, h) + 2 * thick;
    roll.hidden = false;
    roll.style.height = `${long}px`;
    const from = performance.now();
    const ms = wide() ? 1050 : 850;
    await new Promise((done) => {
      const step = (at) => {
        const t = Math.min(1, (at - from) / ms);
        const e = soft(soft(t) * 0.5 + t * 0.5);
        const x = open ? w + thick - (w + lean + 2 * thick) * e : -lean - thick + (w + lean + 2 * thick) * e;
        paper.style.clipPath = `polygon(${x + lean}px 0, ${w + 1}px 0, ${w + 1}px ${h}px, ${x}px ${h}px)`;
        roll.style.transform = `translate(${x + lean / 2}px, ${h / 2}px) rotate(${angle}rad) translate(-50%, -50%)`;
        shine(open ? e : 1 - e);
        if (t < 1) requestAnimationFrame(step);
        else done();
      };
      requestAnimationFrame(step);
    });
    roll.hidden = true;
    paper.hidden = !open;
    paper.style.clipPath = "none";
  }

  /* ----- Hands ----- */

  glass.addEventListener("click", (event) => {
    const act = event.target.closest("[data-do]")?.dataset.do;
    if (!act || busy) return;
    const keyboard = event.detail === 0;
    if (act === "close") leave();
    else if (act === "peek") peek(keyboard);
    else if (view === "home" || view === "star") ask(id, { keyboard });
    else check(keyboard);
  });
  glass.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && event.target.matches(".blank, .option input") && !busy) {
      event.preventDefault();
      check(true);
    } else if (event.key === "Escape" && view !== "home" && !busy) leave();
  });
  glass.addEventListener("change", ({ target }) => {
    if (target.matches(".sheet__jump select") && target.value) {
      visit(target.value);
      night.querySelector(".sheet__go, select")?.focus({ preventScroll: true });
    }
  });
  const under = (event) => {
    const box = canvas.getBoundingClientRect();
    return (view === "home" || view === "star") && !busy ? chart.find(event.clientX - box.left, event.clientY - box.top, event.pointerType === "mouse" ? 16 : 26) : null;
  };
  glass.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    const star = event.target === canvas ? under(event) : null;
    canvas.style.cursor = star ? "pointer" : "";
    chart.point(star);
  });
  glass.addEventListener("pointerleave", () => chart.point(null));
  canvas.addEventListener("click", (event) => {
    const star = under(event);
    if (star) visit(star);
  });
  for (const button of document.querySelectorAll("[data-star-begin]")) {
    button.hidden = false;
    button.addEventListener("click", (event) => {
      if (busy) return;
      if (view === "home" || view === "star") ask(view === "star" && asks(id) ? id : suggested(), { keyboard: event.detail === 0 });
      const { top, bottom } = root.getBoundingClientRect();
      if (top < 60 || bottom > innerHeight) root.scrollIntoView({ block: "center", behavior: calm.matches ? "auto" : "smooth" });
    });
  }

  /* ----- Its size ----- */

  function fit() {
    if (chart.fit()) pose(0);
  }
  new ResizeObserver(fit).observe(glass);
  paint();
  chart.fit();
  home(undefined, 0);
  root.dispatchEvent(new CustomEvent("starlive"));
  return { ask, home, visit, chart };
}
