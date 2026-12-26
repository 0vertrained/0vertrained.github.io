// The land as photographs: fifteen keyframes of the view from the Plaza, one per light condition, blended by
// the sun's height the way a dynamic wallpaper blends its stills. Each frame covers azimuth 40° to 80° and
// altitude -4.5° to 5.5°, locked to the skyline traced from elevation data, so the live sky, sun and moon line
// up with it. The frames were made with an image model from the page's own renders of the moment.

/** The frame's window in the sky. */
export const LAND_FRAME = { azFrom: 40, azTo: 80, altTop: 5.5, altBottom: -4.5 };

// Each keyframe: the sun's height when it was made, and which side of noon. The morning and evening ladders
// share the midday and night frames, so the blend is continuous around the clock.
export const KEYFRAMES = [
  { name: "01-night", elevation: -24 },
  { name: "02-astronomical-dawn", elevation: -15, side: "am" },
  { name: "03-nautical-dawn", elevation: -9, side: "am" },
  { name: "04-civil-dawn", elevation: -4, side: "am" },
  { name: "05-sunrise", elevation: 0.3, side: "am" },
  { name: "06-early-morning", elevation: 8, side: "am" },
  { name: "07-mid-morning", elevation: 20, side: "am" },
  { name: "08-midday", elevation: 37.6 },
  { name: "09-afternoon", elevation: 20, side: "pm" },
  { name: "10-late-afternoon", elevation: 8, side: "pm" },
  { name: "11-golden-hour", elevation: 3, side: "pm" },
  { name: "12-alpenglow", elevation: 0.4, side: "pm" },
  { name: "13-civil-dusk", elevation: -4, side: "pm" },
  { name: "14-nautical-dusk", elevation: -9, side: "pm" },
  { name: "15-astronomical-dusk", elevation: -15, side: "pm" },
];

const ladder = (side) => KEYFRAMES.filter((k) => !k.side || k.side === side).sort((a, b) => a.elevation - b.elevation);
const LADDERS = { am: ladder("am"), pm: ladder("pm") };

/**
 * The photographs for where the sun is, as pairs of a name and how much of it: the two either side of the sun's
 * height. `has` says which there are to choose from. `still` is for a view that stays: it keeps to the nearer of the
 * two, since two laid over each other double every bush, but for the few minutes in which one gives way to the other.
 */
export function photographsFor(sun, { still = false, has = () => true } = {}) {
  const steps = LADDERS[sun.azimuth < 180 ? "am" : "pm"].filter((k) => has(k.name));
  if (!steps.length) return [];
  const over = steps.findIndex((k) => k.elevation >= sun.elevation);
  if (over < 1) return [[steps[over ? steps.length - 1 : 0].name, 1]]; // above them all, or below
  const lo = steps[over - 1];
  const hi = steps[over];
  let t = (sun.elevation - lo.elevation) / (hi.elevation - lo.elevation);
  if (still) t = Math.min(1, Math.max(0, (t - 0.45) / 0.1));
  return [[lo.name, 1 - t], [hi.name, t]].filter(([, amount]) => amount > 0);
}
