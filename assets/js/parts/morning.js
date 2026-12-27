// One morning in 0VERTRAINED, for the reader to change. The numbers go to the app's own engine
// (overtrained-engine.js), and what it answers goes to the app's card and to the barbell: four plates a side for Push,
// one less for every step down, and an empty bar for a day of rest.

import { initBarbell } from "./barbell.js";
import { daysWith, nights, readMorning } from "./overtrained-engine.js";

const hoursOf = (hours) => {
  const minutes = Math.round((hours % 1) * 60);
  return [Math.floor(hours), minutes];
};
const RAILS = {
  hrv: { column: 1, show: (n) => `${n} ms`, say: (n) => `${n} milliseconds` },
  rhr: { column: 2, show: (n) => `${n} bpm`, say: (n) => `${n} beats a minute` },
  hours: {
    column: 3,
    show: (n) => hoursOf(n).map((part, i) => part && `${part} ${"hm"[i]}`).filter(Boolean).join(" "),
    say: (n) => `${hoursOf(n)[0]} hours ${hoursOf(n)[1] || ""}${hoursOf(n)[1] ? " minutes" : ""}`.trim(),
  },
};
const POINTS = { hrv: "hrv", rhr: "rhr", hours: "sleep" };
const named = ({ stamp }) => stamp.replace(" —", "\u00a0—"); // a line doesn't begin with a dash

/** Why the answer is what it is: which engine was the stricter, and what held it back. */
function why({ call, today, recovery, debt }, sore) {
  const held = { sleep: debt && `${debt} of sleep debt`, checkin: "how you feel" };
  const reasons = recovery.limiters.map((key) => held[key]).filter(Boolean).join(" and ");
  if (today.call === recovery.call) return `Two engines read it, one for each of the app’s screens. Both say ${named(call)}.`;
  if (recovery.level < today.level) {
    return `Two engines read it. One says ${named(today)}. The other says ${named(recovery)}${reasons ? `, for ${reasons}` : ""}. The app shows the more cautious.`;
  }
  return `Two engines read it. One says ${named(recovery)}. The other says ${named(today)}${sore ? ", because you’re very sore" : ""}. The app shows the more cautious.`;
}

export function initMorning(root) {
  const find = (name) => root.querySelector(`[data-morning-${name}]`);
  const [stamp, score, headline, todo, said, heard] = ["stamp", "score", "headline", "todo", "said", "heard"].map(find);
  const meter = [...find("meter").children];
  const rails = Object.keys(RAILS).map((name) => {
    const input = root.querySelector(`input[name="${name}"]`);
    return { name, input, shown: root.querySelector(`output[for="${input.id}"]`), points: root.querySelector(`[data-morning-points="${name}"]`) };
  });
  const answers = [...root.querySelectorAll(".feel input")];
  const bar = initBarbell(find("bar"));

  // The two weeks before, each night a peg where it would have put this one.
  for (const { name, input } of rails) {
    const [least, most] = [Number(input.min), Number(input.max)];
    for (const night of nights.slice(-15, -1)) {
      const peg = document.createElement("i");
      peg.style.setProperty("--at", ((night[RAILS[name].column] - least) / (most - least)).toFixed(4));
      input.before(peg);
    }
  }

  let telling = 0;
  function read(quietly) {
    const night = Object.fromEntries(rails.map(({ name, input }) => [name, Number(input.value)]));
    const body = Object.fromEntries(answers.filter((answer) => answer.checked).map(({ name, value }) => [name, Number(value)]));
    const days = daysWith(night);
    const morning = readMorning(days, body);
    const { call } = morning;
    const sore = body.soreness >= 7 && readMorning(days, { ...body, soreness: 2 }).today.call !== morning.today.call;
    for (const { name, input, shown, points } of rails) {
      shown.textContent = RAILS[name].show(night[name]);
      input.setAttribute("aria-valuetext", RAILS[name].say(night[name]));
      points.textContent = `${morning.points[POINTS[name]].points}/${morning.points[POINTS[name]].max}`;
    }
    for (const [i, step] of meter.entries()) step.classList.toggle("off", i >= call.level);
    stamp.textContent = call.stamp;
    score.textContent = call.score;
    headline.textContent = call.headline;
    todo.textContent = morning.todo;
    said.textContent = why(morning, sore);
    bar.carry(call.level - 1);
    if (quietly) return;
    // Said once the hand is off the peg, and not at every step on the way.
    clearTimeout(telling);
    telling = setTimeout(() => (heard.textContent = `${call.stamp}, ${call.score} of 100. ${call.headline} ${said.textContent}`), 700);
  }

  for (const input of [...rails.map((rail) => rail.input), ...answers]) input.addEventListener("input", () => read());
  root.classList.add("morning--live");

  // The app's other screens stand in a row, which a keyboard can reach where it's too long for the window.
  const row = document.querySelector(".devices");
  if (row) {
    new ResizeObserver(() => {
      if (row.scrollWidth > row.clientWidth + 1) row.tabIndex = 0;
      else row.removeAttribute("tabindex");
    }).observe(row);
  }

  // The bar is loaded when it comes into view.
  new IntersectionObserver((entries, watching) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    watching.disconnect();
    read(true);
  }, { threshold: 0.6 }).observe(find("bar"));
}
