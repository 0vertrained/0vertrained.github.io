// Writes the skyline the page carries (assets/js/skyline-data.js) back out as the JSON lock.py reads, so the
// land photographs can be locked again without tracing the elevation data anew. The packed skyline keeps the
// trace's hundredth of a degree from 30° to 100°, to a five-thousandth of a degree.
// Usage: node unpack.mjs <skyline.json>
import fs from "node:fs";
import { SKYLINE } from "../../assets/js/skyline-data.js";

const out = process.argv[2] || "skyline.json";
const bytes = Buffer.from(SKYLINE.crest, "base64");
const altitude_deg = Array.from(new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2), (v) => v / 5000 - 2);
fs.writeFileSync(out, JSON.stringify({ az_from: SKYLINE.azFrom, az_step: SKYLINE.azStep, altitude_deg }));
console.log(`wrote ${out}: ${altitude_deg.length} azimuths from ${SKYLINE.azFrom}° every ${SKYLINE.azStep}°`);
