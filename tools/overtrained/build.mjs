// Puts the training app's own verdict code on its case study: assets/js/parts/overtrained-engine.js.
//
//   NODE_PATH=<a node_modules with esbuild> node tools/overtrained/build.mjs <a full clone of 0vertrained.exe> [--check]
//
// It takes the app's modules from the commits below, not from whatever the clone has checked out, and bundles them with
// morning.mjs and the demo athlete's nights. With --check it only says whether the file in the repository is that bundle.

import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const { build } = createRequire(import.meta.url)("esbuild");
const NOW = "3404202"; // the version in use, 20.0.0
const BEFORE = "b168029~1"; // 19.6.0, the last with the mistake
const MORNING = "2026-11-30T06:16:00-07:00"; // the morning of the app's own screenshots: 97, Push
const OUT = fileURLToPath(new URL("../../assets/js/parts/overtrained-engine.js", import.meta.url));
const HEAD = `// Made by tools/overtrained/build.mjs from 0VERTRAINED's own code, and not edited by hand: version 20.0.0, commit
// ${NOW}, with Recovery's resolver from 19.6.0 beside it. The source is https://github.com/0vertrained/0vertrained.exe,
// published to be read and not under an open-source license. The nights are the demo athlete's, and made up.
`;

const [clone, check] = process.argv.slice(2);
if (!clone) throw new Error("Give the path of a clone of 0vertrained.exe, with its history.");
const folder = mkdtempSync(join(tmpdir(), "overtrained-"));
const source = (commit, name) => {
  const to = join(folder, name);
  execFileSync("mkdir", ["-p", to]);
  execFileSync("tar", ["x", "-C", to], { input: execFileSync("git", ["-C", clone, "archive", commit, "src"], { maxBuffer: 2 ** 28 }) });
  return join(to, "src");
};

try {
  const app = source(NOW, "app");
  const before = source(BEFORE, "before");
  const env = { "import.meta.env": "{}", "import.meta.env.VITE_DEMO_MODE": '"true"' };
  const options = { bundle: true, format: "esm", target: "es2022", legalComments: "none", define: env, logLevel: "error" };

  // The demo athlete's nights, as of that morning.
  const demo = join(folder, "demo.mjs");
  await build({ ...options, entryPoints: [join(app, "demoData.js")], outfile: demo });
  const { Date: RealDate } = globalThis;
  const morning = new RealDate(MORNING).getTime();
  process.env.TZ = "America/Denver";
  globalThis.Date = class extends RealDate {
    constructor(...given) {
      super(...(given.length ? given : [morning]));
    }
  };
  const days = (await import(pathToFileURL(demo))).buildDemoOuraData();
  globalThis.Date = RealDate;
  const nights = Object.keys(days).sort().map((day) => {
    const { sleep: { data: [s] }, readiness: { data: [r] } } = days[day];
    const few = (n, places) => Number(n.toFixed(places));
    return [day, s.heart_rate_variability.average, s.lowest_heart_rate, few(s.total_sleep_duration / 3600, 2), few(s.sleep_efficiency, 3),
      s.sleep_latency, s.awake_time, s.skin_temperature_deviation, few(r.respiratory_rate, 1), r.score];
  });

  const { outputFiles: [bundle] } = await build({
    ...options, entryPoints: [fileURLToPath(new URL("morning.mjs", import.meta.url))], write: false, minifySyntax: true, minifyWhitespace: true,
    alias: { app, before },
    plugins: [{
      name: "demo-nights",
      setup(b) {
        b.onResolve({ filter: /^demo-nights$/ }, () => ({ path: "demo-nights", namespace: "nights" }));
        b.onLoad({ filter: /.*/, namespace: "nights" }, () => ({ contents: JSON.stringify(nights), loader: "json" }));
      },
    }],
  });
  const text = HEAD + bundle.text;
  if (!check) writeFileSync(OUT, text);
  else if (readFileSync(OUT, "utf8") !== text) throw new Error("overtrained-engine.js is not what the app's code gives. Build it again.");
  console.log(`${check ? "The same" : "Written"}: ${nights.length} nights, ${(text.length / 1024).toFixed(1)} kB`);
} finally {
  rmSync(folder, { recursive: true, force: true });
}
