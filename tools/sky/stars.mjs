// Packs the stars the page can see into assets/js/stars-data.js: every star to magnitude 7 in the band of sky that
// passes through the window over the range, six bytes each. The catalogue is d3-celestial's copy of Hipparcos:
//
//   npm pack d3-celestial && tar xzf d3-celestial-*.tgz
//   node tools/sky/stars.mjs package/data/stars.8.json

import { readFileSync, writeFileSync } from "node:fs";

const FAINTEST = 7;
// From azimuth 40 to 80 degrees and up to 26 degrees high, seen from Santa Fe, with room for precession.
const SOUTH = 5;
const NORTH = 56;

const { features } = JSON.parse(readFileSync(process.argv[2], "utf8"));
const stars = features
  .map((f) => ({ ra: (f.geometry.coordinates[0] + 360) % 360, dec: f.geometry.coordinates[1], mag: f.properties.mag, bv: Number(f.properties.bv) || 0 }))
  .filter((s) => s.mag <= FAINTEST && s.dec >= SOUTH && s.dec <= NORTH)
  .sort((a, b) => a.mag - b.mag);

const byte = (v) => Math.min(255, Math.max(0, Math.round(v)));
const bytes = Buffer.alloc(stars.length * 6);
stars.forEach((s, i) => {
  bytes.writeUInt16LE(Math.round((s.ra / 360) * 65536) % 65536, i * 6);
  bytes.writeUInt16LE(Math.round(((s.dec + 90) / 180) * 65535), i * 6 + 2);
  bytes.writeUInt8(byte((s.mag + 1.6) * 25), i * 6 + 4);
  bytes.writeUInt8(byte((s.bv + 0.4) * 100), i * 6 + 5);
});

writeFileSync(
  new URL("../../assets/js/stars-data.js", import.meta.url),
  `// ${stars.length.toLocaleString("en-US")} stars to magnitude ${FAINTEST} from the Hipparcos catalogue, brightest first, in the band of sky that passes over the range.
// Six bytes each, in base64: right ascension and declination (J2000), magnitude, B-V. Packed by tools/sky/stars.mjs.
// Data via d3-celestial, (c) 2015 Olaf Frohn, BSD-3-Clause (LICENSE-d3-celestial.txt).
export const PACKED = "${bytes.toString("base64")}";
`,
);
console.log(stars.length, "stars,", bytes.length, "bytes");
