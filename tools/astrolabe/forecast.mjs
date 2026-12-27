// Prints what the page's brass ring shows: how many of the made-up sky's ideas would still be recalled nine times in ten,
// so many days from now, left alone and with every review.  Usage: node tools/astrolabe/forecast.mjs
import { readFileSync } from "node:fs";
import { openForecast } from "../../assets/js/parts/forecast.js";

const days = JSON.parse(readFileSync(new URL("../../assets/data/astrolabe-days.json", import.meta.url), "utf8"));
const { all, on } = await openForecast(days, Date.parse("2026-12-26T17:36:00-07:00"));
for (const day of [0, 7, 30, 90, 180, 365]) {
  const [alone, kept] = [on(day, false), on(day, true)];
  console.log(`after ${String(day).padStart(3)} days: ${String(alone.fresh.length).padStart(2)} of ${all.length} left alone, ${kept.fresh.length} of ${all.length} with ${kept.asked} questions`);
}
