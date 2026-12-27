// Puts what the case study's floor needs in one small file, assets/data/lattice-floor.json: the map and the robots as the
// planner takes them, the laser scan that found the aisle closed, and the paths the robots drove. All of it is taken from
// the recordings that the guided tour plays, in lattice/demo.
//
//   node tools/lattice/floor.mjs [--check]

import { readFileSync, writeFileSync } from "node:fs";

const read = (name) => JSON.parse(readFileSync(new URL(`../../lattice/demo/${name}.json`, import.meta.url)));
const OUT = new URL("../../assets/data/lattice-floor.json", import.meta.url);
const ROVER = "gazebo-rover";
const GO1 = "mujoco-go1";
const few = (n, places) => Number(n.toFixed(places));

/** Where a robot was while it moved, from its first step to its last: [seconds since then, x, y, heading]. */
function path({ poses }, robot) {
  const all = poses.filter((p) => p.body_id === robot);
  const [first, last] = [all[0], all.at(-1)];
  const away = (p, from) => Math.hypot(p.x - from.x, p.y - from.y) > 0.012 || Math.abs(p.yaw - from.yaw) > 0.05;
  const moved = all.slice(Math.max(0, all.findIndex((p) => away(p, first)) - 1), all.findLastIndex((p) => away(p, last)) + 2);
  // A heading goes on past half a turn instead of jumping to the other end.
  let turned = moved[0].yaw;
  return moved.map(({ t, x, y, yaw }) => {
    turned += Math.atan2(Math.sin(yaw - turned), Math.cos(yaw - turned));
    return [few(t - moved[0].t, 2), few(x, 3), few(y, 3), few(turned, 3)];
  });
}

const closed = read("adaptive-route");
const open = read("capability-route");
const scan = read("adaptive-blockage-scan");
const { x, y, yaw } = scan.sensor_map_pose;
const { pose, size } = closed.obstacle;
const robot = (body_id, place_id, ...capabilities) => ({ body_id, place_id, capabilities, ready: true, available: true });

const made = `${JSON.stringify({
  map: closed.map,
  request: closed.objective.route,
  robots: [robot(ROVER, "inspection_bay", "navigate", "inspect"), robot(GO1, "stair_transfer", "navigate", "inspect", "stairs")],
  barrier: { x: pose.x, y: pose.y, long: size.x, deep: size.y, high: size.z },
  scan: { x: few(x, 3), y: few(y, 3), from: few(yaw + scan.angle_min, 4), step: scan.angle_increment, ranges: scan.ranges.map((r) => few(r, 2)) },
  runs: Object.fromEntries(Object.entries({ bay_to_transfer: open, west_bypass_to_transfer: closed }).map(([aisle, run]) => [aisle, { rover: path(run, ROVER), go1: path(run, GO1) }])),
})}\n`;

if (!process.argv.includes("--check")) {
  writeFileSync(OUT, made);
  console.log(`assets/data/lattice-floor.json: ${made.length} bytes`);
} else if (made !== readFileSync(OUT, "utf8")) {
  console.error("The floor in the repository isn't what comes out of the recordings.");
  process.exitCode = 1;
} else console.log("The floor in the repository is the recordings'.");
