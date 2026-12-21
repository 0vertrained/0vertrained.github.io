// Saves the Switchyard case study's figures (assets/img/switchyard/*.webp) from switchyard.html: each figure
// in a wide and a narrow layout, light and dark, drawn at twice its size. It needs nothing installed but
// Chrome, which it runs headless; CHROME_PATH overrides where it looks. The site must be served (see the
// README); SITE_URL overrides the default.
// Usage: node build.mjs [out-dir]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const SITE = process.env.SITE_URL || "http://127.0.0.1:8030/";
const CHROME = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const out = process.argv[2] || path.join(here, "../../assets/img/switchyard");

fs.mkdirSync(out, { recursive: true });
for (const figure of ["architecture", "models", "capacity"]) {
  for (const layout of ["wide", "narrow"]) {
    for (const theme of ["light", "dark"]) {
      const url = `${SITE}tools/charts/switchyard.html?${new URLSearchParams({ figure, layout, theme, export: "1" })}`;
      const dom = execFileSync(CHROME, ["--headless", "--disable-gpu", "--virtual-time-budget=20000", "--dump-dom", url], {
        encoding: "utf8",
        maxBuffer: 64 * 1024 * 1024,
        stdio: ["ignore", "pipe", "ignore"],
      });
      const found = dom.match(/<pre id="out">data:image\/webp;base64,([A-Za-z0-9+/=]+)<\/pre>/);
      if (!found) throw new Error(`${url} drew nothing: ${dom.match(/<pre id="out">([^<]*)/)?.[1] || "no output"}`);
      const name = [figure, layout === "narrow" && "narrow", theme === "dark" && "dark"].filter(Boolean).join("-");
      const file = path.join(out, `${name}.webp`);
      fs.writeFileSync(file, Buffer.from(found[1], "base64"));
      console.log(file, `${Math.round(fs.statSync(file).size / 1024)} KB`);
    }
  }
}
