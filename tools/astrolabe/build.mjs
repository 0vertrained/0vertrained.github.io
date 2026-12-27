// Puts Astrolabe's own code on its case study: assets/js/parts/astrolabe-engine.js.
//
//   NODE_PATH=<a node_modules with esbuild> node tools/astrolabe/build.mjs <a clone of Astrolabe, after npm install> [--check]
//
// It takes the app's modules from the commit below, not from whatever the clone has checked out. Of each group of ideas
// it keeps the question from memory and leaves out the lesson; and it leaves out the questions that need a picture of the
// app's own, which this page can't draw. With --check it only says whether the file in the repository is that bundle.

import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const { build } = createRequire(import.meta.url)("esbuild");
export const COMMIT = "4e49d28";
const OUT = fileURLToPath(new URL("../../assets/js/parts/astrolabe-engine.js", import.meta.url));
const HEAD = `// Made by tools/astrolabe/build.mjs from Astrolabe's own code, commit ${COMMIT}, and not edited by hand: its map of machine
// learning, the programs that make its questions, and the timing of its reviews. The forgetting curve is FSRS-7, from
// ts-fsrs and srs-kit by Open Spaced Repetition; LICENSE-fsrs.txt beside this file has their licenses.
`;
/** What this page knows how to show. A question with anything else in it stays in the app. */
const KNOWN = new Set(["title", "why", "data", "lines", "order", "steps", "pick", "then"]);

/** The app at that commit, in a folder of its own. */
export function unpack(clone) {
  const folder = mkdtempSync(join(tmpdir(), "astrolabe-"));
  execFileSync("tar", ["x", "-C", folder], { input: execFileSync("git", ["-C", clone, "archive", COMMIT, "js", "package.json"], { maxBuffer: 2 ** 28 }) });
  return folder;
}

/** The ideas of machine learning whose questions are made of words, tables and numbers only. */
export async function shown(folder) {
  const js = (name) => import(pathToFileURL(join(folder, "js", name)));
  const [{ dice }, { TOPIC }] = await Promise.all([js("bank.js"), js("data.js")]);
  const groups = await Promise.all(Object.keys(TOPIC.ml.groups).map((group) => js(`topics/ml/${group}.js`)));
  const ideas = Object.assign({}, ...groups.map((group) => group.default));
  const seeds = Array.from({ length: 60 }, (_, i) => i + 1);
  return Object.keys(ideas).filter((id) => seeds.every((seed) => Object.keys(ideas[id].ask(dice(seed), 0)).every((key) => KNOWN.has(key))));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [clone, check] = process.argv.slice(2);
  if (!clone) throw new Error("Give the path of a clone of Astrolabe.");
  const folder = unpack(clone);
  try {
    const keep = new Set(await shown(folder));
    const modules = join(resolve(clone), "node_modules");
    const { outputFiles: [bundle] } = await build({
      entryPoints: [fileURLToPath(new URL("engine.mjs", import.meta.url))], write: false, bundle: true, format: "esm", target: "es2022",
      minifySyntax: true, minifyWhitespace: true, legalComments: "none", logLevel: "error", alias: { app: join(folder, "js") },
      nodePaths: [modules],
      plugins: [{
        name: "questions-only",
        setup(b) {
          // The files are formatted by Prettier, so an idea ends at a brace two spaces in, and its lesson at a bracket four in.
          b.onLoad({ filter: /topics\/ml\/\w+\.js$/ }, ({ path }) => ({
            contents: readFileSync(path, "utf8")
              .replace(/^ {2}'([\w-]+)': \{\n[\s\S]*?\n {2}\},\n/gm, (idea, id) => (keep.has(id) ? idea : ""))
              .replace(/^ {4}beats: \[\n[\s\S]*?\n {4}\],\n/gm, ""),
          }));
          // The app asks for FSRS-7, so the five versions before it can stay behind.
          b.onResolve({ filter: /models\/fsrs-(3|4|4dot5|5|6)\.mjs$/ }, () => ({ path: "older", namespace: "older" }));
          b.onLoad({ filter: /.*/, namespace: "older" }, () => ({ contents: "export default null;" }));
        },
      }],
    });
    const text = HEAD + bundle.text;
    if (!check) writeFileSync(OUT, text);
    else if (readFileSync(OUT, "utf8") !== text) throw new Error(`${basename(OUT)} is not what the app's code gives. Build it again.`);
    console.log(`${check ? "The same" : "Written"}: ${keep.size} of ${readdirSync(join(folder, "js/topics/ml")).length && 50} questions, ${(text.length / 1024).toFixed(1)} kB`);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
