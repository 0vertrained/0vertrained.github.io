// Is what runs on the page what runs in the app? The questions and the due dates of both, side by side.
//
//   node tools/astrolabe/same.mjs <a clone of Astrolabe, after npm install>
//
// It asks the page's bundle and the app's own files for a hundred questions on every idea the page can ask about, and
// compares them word for word. Then it lets both replay two hundred made-up logs, and compares what is due when.

import { rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import * as page from "../../assets/js/parts/astrolabe-engine.js";
import { shown, unpack } from "./build.mjs";

const [clone] = process.argv.slice(2);
if (!clone) throw new Error("Give the path of a clone of Astrolabe.");
const folder = unpack(clone);
try {
  const js = (name) => import(pathToFileURL(join(folder, "js", name)));
  const [{ dice }, mind, { TOPIC }] = await Promise.all([js("bank.js"), js("mind.js"), js("data.js")]);
  const groups = await Promise.all(Object.keys(TOPIC.ml.groups).map((group) => js(`topics/ml/${group}.js`)));
  const app = Object.assign({}, ...groups.map((group) => group.default));

  const ideas = await shown(folder);
  if (ideas.join() !== Object.keys(page.questions).sort((a, b) => ideas.indexOf(a) - ideas.indexOf(b)).join()) throw new Error("The page asks about other ideas than it could.");
  let [asked, alike] = [0, 0];
  for (const id of ideas) {
    for (let seed = 1; seed <= 100; seed++) {
      asked++;
      if (JSON.stringify(app[id].ask(dice(seed * 7919), 0)) === JSON.stringify(page.questions[id](page.dice(seed * 7919), 0))) alike++;
    }
  }
  console.log(`${alike} of ${asked} questions are the app's own, on ${ideas.length} of ${TOPIC.ml.ideas.length} ideas`);

  const { DefaultScheduler } = await import(pathToFileURL(join(resolve(clone), "node_modules/ts-fsrs/dist/index.mjs")));
  const [theirs, ours] = [await mind.Timer.open({ DefaultScheduler }), await page.timing()];
  const roll = dice(20261226);
  const start = Date.parse("2026-12-01T09:00:00-07:00");
  let [logs, dates, right] = [0, 0, 0];
  for (; logs < 200; logs++) {
    let t = start;
    const known = TOPIC.ml.ideas.filter((idea) => idea.depth < 1 + roll() * 5).map((idea) => idea.id);
    const log = [{ i: "a", t, k: "placed", of: "ml", known, right: known.filter(() => roll() < 0.4) }];
    for (let n = 0; n < 40; n++) {
      t += roll() * 2 * mind.DAY;
      const id = TOPIC.ml.ideas[Math.floor(roll() * TOPIC.ml.ideas.length)].id;
      log.push({ i: `b${n}`, t, k: known.includes(id) ? "review" : "learn", id, ok: roll() < 0.8 });
    }
    const [a, b] = [mind.replay(log, theirs), page.replay(log, ours)];
    for (const id of new Set([...Object.keys(a.cards), ...Object.keys(b.cards)])) {
      dates++;
      if (a.cards[id]?.due === b.cards[id]?.due) right++;
    }
  }
  console.log(`${right} of ${dates} due dates are the app's own, over ${logs} logs`);
  if (alike !== asked || right !== dates) process.exitCode = 1;
} finally {
  rmSync(folder, { recursive: true, force: true });
}
