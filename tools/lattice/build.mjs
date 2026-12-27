// Puts Lattice's own route planner on its case study: assets/wasm/lattice-planner.wasm.
//
//   NODE_PATH=<a node_modules with binaryen 134> node tools/lattice/build.mjs <a clone of Lattice> [--check]
//
// It takes the planner's five files from the commit below, unchanged, and compiles them with planner/, which only opens
// the door to them. Rust's version is in planner/rust-toolchain.toml, and needs the target wasm32-unknown-unknown. With
// --check it only says whether the file in the repository is what comes out. same.mjs asks it the recorded questions.

import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const { default: binaryen } = await import(pathToFileURL(createRequire(import.meta.url).resolve("binaryen")));
const COMMIT = "5cc7a8d626ab8b464898f9c1d71673ad0f36c1be";
const FILES = ["error", "id", "navigation", "skill", "traversal"];
const OUT = fileURLToPath(new URL("../../assets/wasm/lattice-planner.wasm", import.meta.url));

const [clone, check] = process.argv.slice(2);
if (!clone) throw new Error("Give the path of a clone of Lattice.");
const folder = mkdtempSync(join(tmpdir(), "lattice-"));

try {
  cpSync(fileURLToPath(new URL("planner", import.meta.url)), folder, { recursive: true, filter: (path) => !/\/(target|lattice)$/.test(path) || path === folder });
  mkdirSync(join(folder, "src/lattice"), { recursive: true });
  for (const name of FILES) writeFileSync(join(folder, `src/lattice/${name}.rs`), execFileSync("git", ["-C", clone, "show", `${COMMIT}:crates/lattice-domain/src/${name}.rs`]));

  // The same bytes on every machine: no folder of this one is left in them.
  const cargo = process.env.CARGO_HOME ?? join(homedir(), ".cargo");
  execFileSync("cargo", ["build", "--release", "--locked", "--target", "wasm32-unknown-unknown"], {
    cwd: folder,
    stdio: ["ignore", "ignore", "inherit"],
    env: { ...process.env, CARGO_TARGET_DIR: join(folder, "target"), RUSTFLAGS: `--remap-path-prefix=${folder}=. --remap-path-prefix=${cargo}=cargo` },
  });

  const { MVP, MutableGlobals, SignExt, BulkMemory, BulkMemoryOpt, NontrappingFPToInt, Multivalue, ReferenceTypes, CallIndirectOverlong } = binaryen.Features;
  const planner = binaryen.readBinary(new Uint8Array(readFileSync(join(folder, "target/wasm32-unknown-unknown/release/lattice_planner.wasm"))));
  planner.setFeatures(MVP | MutableGlobals | SignExt | BulkMemory | BulkMemoryOpt | NontrappingFPToInt | Multivalue | ReferenceTypes | CallIndirectOverlong);
  binaryen.setOptimizeLevel(2);
  binaryen.setShrinkLevel(2);
  planner.optimize();
  planner.optimize();
  const made = Buffer.from(planner.emitBinary());

  if (!check) {
    mkdirSync(join(OUT, ".."), { recursive: true });
    writeFileSync(OUT, made);
    console.log(`assets/wasm/lattice-planner.wasm: ${made.length} bytes`);
  } else if (!made.equals(readFileSync(OUT))) {
    console.error("The planner in the repository isn't what comes out of Lattice's code.");
    process.exitCode = 1;
  } else console.log("The planner in the repository is Lattice's.");
} finally {
  rmSync(folder, { recursive: true });
}
