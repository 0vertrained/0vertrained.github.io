// The display on Ensemble's case study: the same 11 jobs done by the whole team, by one agent alone, and by one
// agent with a reviewer after it. Every mark on it is a call to a model, read out of the logs of the three benchmark
// runs (tools/ensemble/ways.py), at the minute it was made and as long as it took. Nothing is made up between them.
//
// The page has the totals in it as text; this adds the marks, the clock and the controls. The display is drawn the way
// the app's own is: what is to come shows as unlit segments, and lights as the clock reaches it.

const INK = "#b9f08a";
const GHOST = "#1f2a18"; // an unlit segment, on the display's black
const DIM = "#4d7a3f";
const BLACK = "#020402";
const MINUTE = 1000; // a minute of the runs in a second of the replay
const SPAN = 1.012; // a little room after the longest of the three

const calm = matchMedia("(prefers-reduced-motion: reduce)");
const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

export async function initWays(root) {
  const answer = await fetch(root.dataset.ways);
  if (!answer.ok) throw new Error(`${answer.status} for the runs`);
  const data = await answer.json();
  const longest = Math.max(...data.ways.map((way) => way.seconds)) * SPAN;

  const board = root.querySelector("[data-board]");
  const roll = root.querySelector("[data-roll]");
  const paper = roll.getContext("2d");
  const slider = root.querySelector("[data-minute]");
  const button = root.querySelector("[data-run]");
  const said = root.querySelector("[data-said]");

  const ways = data.ways.map((way) => {
    const box = root.querySelector(`[data-way="${way.id}"]`);
    return {
      ...way,
      box,
      rows: [...box.querySelectorAll("[data-lane]")].map((row) => ({ row, robot: row.querySelector(".robot"), state: "" })),
      doing: box.querySelector("[data-doing]"),
      cells: [...box.querySelectorAll("[data-cells] i")],
      calls: box.querySelector("[data-calls]"),
      cost: box.querySelector("[data-cost]"),
      shown: "",
    };
  });

  /* ----- The marks: drawn once unlit and once lit, and shown lit up to the minute ----- */

  let size = null;
  const layers = {};

  function lay() {
    const ratio = Math.min(devicePixelRatio || 1, 3);
    const box = roll.getBoundingClientRect();
    if (!box.width) return;
    const lanes = ways.map(({ rows }) => {
      const top = rows[0].row.getBoundingClientRect().top - box.top;
      return [top, rows.at(-1).row.getBoundingClientRect().bottom - box.top - top];
    });
    size = { ratio, scale: box.width / longest, lanes };
    roll.width = Math.round(box.width * ratio);
    roll.height = Math.round(box.height * ratio);
    for (const [name, mark, line] of [["unlit", GHOST, GHOST], ["lit", INK, DIM]]) {
      const layer = (layers[name] ??= document.createElement("canvas"));
      layer.width = roll.width;
      layer.height = roll.height;
      const pen = layer.getContext("2d");
      pen.scale(ratio, ratio);
      const px = (v) => Math.round(v * ratio) / ratio; // to whole pixels, so that a mark has hard edges
      for (const way of ways) {
        const boxes = way.rows.map(({ row }) => {
          const at = row.getBoundingClientRect();
          return { top: at.top - box.top, tall: at.height };
        });
        const [first, end] = [boxes[0], boxes.at(-1)];
        pen.fillStyle = line;
        for (const [, ends] of way.jobs) pen.fillRect(px((ends / 10) * size.scale), px(first.top + 1), 1 / ratio, px(end.top + end.tall - first.top - 2));
        pen.fillStyle = mark;
        for (const [lane, start, spent] of way.log) {
          const x = px((start / 10) * size.scale);
          const w = Math.max(1.5, px((spent / 10) * size.scale) - 1);
          pen.fillRect(x, px(boxes[lane].top + 3), w, px(boxes[lane].tall - 6));
        }
      }
    }
    draw();
  }

  /* ----- The minute shown ----- */

  let now = 0; // seconds into the runs
  let playing = false;
  let last = 0;
  let raf = 0;

  function draw() {
    if (!size) return;
    const { ratio, scale } = size;
    const x = Math.round(now * scale * ratio);
    paper.setTransform(1, 0, 0, 1, 0, 0);
    paper.fillStyle = BLACK;
    paper.fillRect(0, 0, roll.width, roll.height);
    paper.drawImage(layers.unlit, 0, 0);
    if (x > 0) paper.drawImage(layers.lit, 0, 0, x, roll.height, 0, 0, x, roll.height);
    if (now > 0 && now < longest) {
      paper.fillStyle = INK;
      for (const [top, tall] of size.lanes) paper.fillRect(Math.min(x, roll.width - 2 * ratio), top * ratio, Math.max(1, Math.round(1.5 * ratio)), tall * ratio);
    }
    root.style.setProperty("--through", `${Math.min(100, (now / longest) * 100 * SPAN).toFixed(2)}%`);
  }

  /** How each way stands at the minute, as text and as robots. */
  function tell() {
    const tenths = now * 10;
    for (const way of ways) {
      const over = tenths >= way.jobs.at(-1)[1];
      const solved = way.jobs.filter(([, end]) => tenths >= end).length;
      const job = over ? null : data.jobs[way.jobs.findIndex(([, end]) => tenths < end)];
      const made = way.log.filter(([, start, spent]) => tenths >= start + spent);
      const cost = made.reduce((sum, [, , , read, wrote]) => sum + read * data.price[0] + wrote * data.price[1], 0);
      const busy = new Set(over ? [] : way.log.filter(([, start, spent]) => tenths >= start && tenths < start + spent).map(([lane]) => lane));
      const text = over ? `Done at ${clock(way.seconds)}` : `${job.project}: ${job.words}`;
      const shown = `${text}|${solved}|${made.length}|${cost.toFixed(2)}`;
      if (shown !== way.shown) {
        way.shown = shown;
        way.doing.textContent = text;
        way.box.classList.toggle("way--done", over);
        way.cells.forEach((cell, i) => cell.classList.toggle("on", i < solved));
        way.calls.textContent = made.length;
        way.cost.textContent = `$${cost.toFixed(2)}`;
        way.solved = solved;
      }
      way.rows.forEach((lane, i) => {
        const state = busy.has(i) ? "work" : over ? "done" : "wait";
        if (state === lane.state) return;
        lane.state = state;
        lane.robot.dataset.state = state;
        lane.row.classList.toggle("on", state === "work");
      });
    }
  }

  function show() {
    draw();
    tell();
    const at = Math.min(now, longest / SPAN);
    if (document.activeElement !== slider || playing) slider.value = String(Math.round(at));
    slider.setAttribute("aria-valuetext", `Minute ${Math.floor(at / 60)}. ${ways.map((way) => `${way.box.dataset.name}: ${way.solved} of 11 solved, ${way.cost.textContent}`).join(". ")}`);
    said.textContent = clock(at);
  }

  function step(time) {
    raf = 0;
    if (!playing) return;
    if (last) now += ((Math.min(time - last, 100) / MINUTE) * 60);
    last = time;
    if (now >= longest / SPAN) {
      now = longest / SPAN;
      playing = false;
    }
    show();
    label();
    if (playing) raf = requestAnimationFrame(step);
  }

  const label = () => {
    const ended = now >= longest / SPAN;
    button.textContent = playing ? "Pause" : ended ? "Play again" : "Play";
    root.classList.toggle("ways--still", !playing);
  };

  function play(on) {
    playing = on;
    last = 0;
    if (on && now >= longest / SPAN) now = 0;
    label();
    show();
    if (on && !raf) raf = requestAnimationFrame(step);
  }

  /* ----- The controls ----- */

  let asked = false; // the reader has taken over, and it no longer starts by itself
  button.addEventListener("click", () => {
    asked = true;
    play(!playing);
  });
  slider.max = String(Math.round(longest / SPAN));
  slider.addEventListener("input", () => {
    asked = true;
    now = Number(slider.value);
    play(false);
  });
  // The marks can be taken hold of as well as the slider under them.
  const take = (event) => {
    const box = roll.getBoundingClientRect();
    asked = true;
    now = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width)) * longest;
    now = Math.min(now, longest / SPAN);
    play(false);
  };
  roll.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && event.button) return;
    roll.setPointerCapture(event.pointerId);
    take(event);
  });
  roll.addEventListener("pointermove", (event) => roll.hasPointerCapture(event.pointerId) && take(event));

  /* ----- Starting ----- */

  try {
    await document.fonts.load('20px "VT323"');
  } catch {
    // Another face still reads.
  }
  root.classList.add("ways--live");
  now = calm.matches ? longest / SPAN : 0;
  new ResizeObserver(lay).observe(board);
  lay();
  label();
  show();
  let waiting = 0;
  new IntersectionObserver(([entry]) => {
    clearTimeout(waiting);
    if (!entry.isIntersecting) {
      if (playing) play(false);
      else return;
      asked = false; // it goes on when it is back in sight, if it was running
    } else if (!asked && !calm.matches && now < longest / SPAN) waiting = setTimeout(() => play(true), 900);
  }, { threshold: 0.35 }).observe(root);
}
