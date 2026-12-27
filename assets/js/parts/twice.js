// The mistake in version 19.6.0, beside the version in use: the same morning through both of the app's resolvers. A
// reason to rest should only ever take plates off. In 19.6.0 the second one puts a plate back.

import { initBarbell } from "./barbell.js";
import { readTwice } from "./overtrained-engine.js";

const SCORE = 91; // what the app gives the demo athlete's morning after four and a half hours of sleep
const DEBT = 2.6; // and how far behind the week is then, in hours
const ROUGH = { sleepQuality: 3, soreness: 2, stress: 8, energy: 3 };
const named = ({ stamp }) => stamp.replace(" —", "\u00a0—"); // a line doesn't begin with a dash

export function initTwice(root) {
  const find = (name) => root.querySelector(`[data-twice-${name}]`);
  const [short, rough, said] = ["short", "rough", "said"].map(find);
  const sides = ["before", "now"].map((version) => ({
    version,
    call: root.querySelector(`[data-twice-call="${version}"]`),
    bar: initBarbell(root.querySelector(`[data-twice-bar="${version}"]`)),
  }));

  function read() {
    const calls = readTwice({ score: SCORE, debt: short.checked ? DEBT : 0, body: rough.checked ? ROUGH : {} });
    for (const { version, call, bar } of sides) {
      call.textContent = calls[version].stamp;
      bar.carry(calls[version].level - 1);
    }
    const { before, now } = calls;
    const reasons = Number(short.checked) + Number(rough.checked);
    if (before.call !== now.call) said.textContent = `Two reasons to rest, and version 19.6.0 says ${named(before)}. With only the short night it said ${named(readTwice({ score: SCORE, debt: DEBT }).before)}.`;
    else if (!reasons) said.textContent = `Nothing against it: both say ${named(now)}.`;
    else said.textContent = `One reason to rest: both step down to ${named(now)}.`;
  }

  for (const input of [short, rough]) input.addEventListener("change", read);
  root.classList.add("twice--live");
  new IntersectionObserver((entries, watching) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    watching.disconnect();
    read();
  }, { threshold: 0.5 }).observe(root);
}
