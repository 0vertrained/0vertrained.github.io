// Asks the planner on the case study everything that Lattice's recorded evaluation asked it, and compares the answers
// with those on record, down to the last digit of a distance.
//
//   node tools/lattice/same.mjs <a clone of Lattice>

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { openPlanner } from "../../assets/js/parts/planner.js";

const [clone] = process.argv.slice(2);
if (!clone) throw new Error("Give the path of a clone of Lattice.");
const ask = await openPlanner(readFileSync(new URL("../../assets/wasm/lattice-planner.wasm", import.meta.url)));
const { scenarios } = JSON.parse(readFileSync(join(clone, "evaluation/adaptive-planner-2026-11-02.json")));

let same = 0;
for (const { scenario, input, observed } of scenarios) {
  const { map, request, candidates, blocked_segments } = input;
  const answer = ask({ map, request, candidates, blocked_segments });
  // Since that evaluation a plan also tells how it was found, and what else there was.
  delete answer.Ok?.search;
  delete answer.Ok?.alternatives;
  if (isDeepStrictEqual(answer, observed)) same += 1;
  else console.error(`${scenario}: another answer than on record`);
}
console.log(`${same} of ${scenarios.length} answers are the recorded ones`);
process.exitCode = same === scenarios.length ? 0 : 1;
