// Makes up the progress that the page about Astrolabe shows: assets/data/astrolabe-days.json. Nobody's answers are in it.
//
//   node tools/astrolabe/days.mjs [--check]
//
// Somebody takes the placement test, learns one idea a day in the order the app proposes, and answers what is due, now and
// then wrongly. When it happens is worked out by the app's own timing. It stops on the day on which Attention is next and
// a few ideas are fading. Every entry says how many days ago it was, so the page can end on the day it is read.

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

process.env.TZ = "America/Denver";
const { DAY, dice, fading, frontier, replay, timing, topic } = await import("../../assets/js/parts/astrolabe-engine.js");
const OUT = fileURLToPath(new URL("../../assets/data/astrolabe-days.json", import.meta.url));
const NOW = Date.parse("2026-12-26T17:36:00-07:00");
const NEXT = "ml-attend";
const timer = await timing();

const [MISS, FIRST, GOOD] = [1, 2, 3]; // the app's grades
const order = [];
for (const cards = {}; ; ) {
  const id = frontier(cards, topic);
  if (id === NEXT) break;
  order.push(id);
  cards[id] = {};
}
const known = order.splice(0, 9);

/** The days of one person, or nothing if they don't end the way the page needs them to. */
function live(seed) {
  const roll = dice(seed);
  const days = order.length + 6;
  const log = [{ i: "a", ago: days, k: "placed", of: "ml", known, right: known.filter(() => roll() < 0.55) }];
  const at = () => log.map(({ ago, ...entry }) => ({ ...entry, t: NOW - ago * DAY }));
  const { cards } = replay(at(), timer);
  let learned = 0;
  for (let ago = days - 1; ago > 0; ago--) {
    const t = NOW - ago * DAY;
    for (const id of fading(cards, timer, t).slice(0, 5)) {
      const ok = roll() < 0.93;
      log.push({ i: `b${log.length}`, ago, k: "review", id, ok });
      cards[id] = timer.review(cards[id], ok ? GOOD : MISS, t);
    }
    if (learned < order.length && roll() < 0.9) {
      const id = order[learned++];
      log.push({ i: `b${log.length}`, ago, k: "learn", id });
      cards[id] = timer.review(null, FIRST, t);
    }
  }
  if (learned < order.length) return null;
  // Which day something is due on depends on the hour it is read at, so nothing may be due within a day of now.
  const left = Object.entries(cards).map(([id, card]) => [id, (card.due - NOW) / DAY]);
  if (left.some(([, days]) => days > -0.02 && days < 1.05)) return null;
  const orange = left.filter(([, days]) => days < 0).map(([id]) => id);
  if (orange.length < 3 || orange.length > 6 || !orange.includes("ml-precision")) return null;
  const again = replay(at(), timer).cards;
  if (Object.keys(cards).some((id) => again[id].due !== cards[id].due)) throw new Error("The log says something else than the days it came from.");
  return { log, orange, cards };
}

let seed = 20093; // the first whose days end that way, counted from 1
let found = null;
while (!(found = live(seed)) && seed < 200000) seed++;
if (!found) throw new Error("Nobody's days end that way.");
const text = `${JSON.stringify(found.log).replaceAll("},{", "},\n{")}\n`;
if (!process.argv.includes("--check")) writeFileSync(OUT, text);
else if (readFileSync(OUT, "utf8") !== text) throw new Error("astrolabe-days.json is not what this makes. Run it again.");
console.log(`Somebody's ${found.log[0].ago} days (seed ${seed}): ${Object.keys(found.cards).length} of ${topic.ideas.length} ideas, ${found.log.filter((e) => e.k === "review").length} reviews, fading: ${found.orange.join(", ")}`);
