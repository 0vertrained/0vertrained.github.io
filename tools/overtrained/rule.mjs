// Can a reason to rest make the app say to train harder? Every morning on a grid, through Recovery's engine as it was in
// version 19.6.0 and as it is now. Nothing to install, and about a minute to run:
//
//   node tools/overtrained/rule.mjs
//
// The grid is every score from 0 to 100, sleep debt from 0 to 8 hours in quarter hours, four levels of training load,
// signs of illness or none, and all 81 check-ins, with and without illness or injury: 4,319,568 mornings. From each,
// one reason to rest is taken away at a time. The answer may not get more cautious for it.

import { readTwice } from "../../assets/js/parts/overtrained-engine.js";

const NEUTRAL = { sleepQuality: 6, soreness: 5, stress: 5, energy: 6 };
const checkins = [3, 6, 9].flatMap((sleepQuality) => [2, 5, 8].flatMap((soreness) => [2, 5, 8].flatMap((stress) => [3, 6, 9].flatMap((energy) =>
  [false, true].map((illnessOrInjury) => ({ sleepQuality, soreness, stress, energy, illnessOrInjury }))))));
const zones = ["undertraining", "optimal", "overreaching", "high_risk"];

const easier = { before: 0, now: 0 };
let mornings = 0;
for (let score = 0; score <= 100; score++) {
  // The same answer is asked for many times over, so it's kept while the score is the same.
  const known = new Map();
  const answer = (debt, zone, illness, checkin) => {
    const key = `${debt} ${zone} ${illness} ${checkin}`;
    if (!known.has(key)) {
      const { before, now } = readTwice({ score, debt, zone, illness, body: checkin < 0 ? NEUTRAL : checkins[checkin] });
      known.set(key, { before: before.level, now: now.level });
    }
    return known.get(key);
  };
  for (let debt = 0; debt <= 8; debt += 0.25) for (const zone of zones) for (const illness of [false, true]) for (const checkin of checkins.keys()) {
    mornings += 1;
    const all = answer(debt, zone, illness, checkin);
    const without = [answer(debt, zone, illness, -1), answer(0, zone, illness, checkin), answer(debt, "optimal", illness, checkin), answer(debt, zone, false, checkin)];
    for (const version of ["before", "now"]) if (without.some((one) => one[version] < all[version])) easier[version] += 1;
  }
}

const say = (n) => n.toLocaleString("en-US");
console.log(`${say(mornings)} mornings. One more reason to rest made the answer harder on`);
console.log(`  ${say(easier.before)} in version 19.6.0`);
console.log(`  ${say(easier.now)} in version 20.0.0`);
process.exitCode = easier.now ? 1 : 0;
