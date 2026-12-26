// The catalogue's stars as points on the sky of a date, with their brightness and colour. The graphics card turns
// them over Santa Fe (scene.js).

import { PACKED } from "./stars-data.js";

const RAD = Math.PI / 180;
const ARCSEC = RAD / 3600;

/** Every star as a unit vector in the equatorial frame of the date, with its magnitude and B-V. */
export function precessed(date) {
  const T = (date.getTime() / 86400000 + 2440587.5 - 2451545) / 36525;
  // IAU 1976 precession angles.
  const zeta = (2306.2181 * T + 0.30188 * T * T) * ARCSEC;
  const z = (2306.2181 * T + 1.09468 * T * T) * ARCSEC;
  const theta = (2004.3109 * T - 0.42665 * T * T) * ARCSEC;
  const bytes = Uint8Array.from(atob(PACKED), (c) => c.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  const out = [];
  for (let i = 0; i < bytes.length; i += 6) {
    const ra0 = (view.getUint16(i, true) / 65536) * 2 * Math.PI;
    const dec0 = ((view.getUint16(i + 2, true) / 65535) * 180 - 90) * RAD;
    const A = Math.cos(dec0) * Math.sin(ra0 + zeta);
    const B = Math.cos(theta) * Math.cos(dec0) * Math.cos(ra0 + zeta) - Math.sin(theta) * Math.sin(dec0);
    const C = Math.sin(theta) * Math.cos(dec0) * Math.cos(ra0 + zeta) + Math.cos(theta) * Math.sin(dec0);
    const ra = Math.atan2(A, B) + z;
    const flat = Math.hypot(A, B);
    out.push({ x: flat * Math.cos(ra), y: flat * Math.sin(ra), z: C, mag: bytes[i + 4] / 25 - 1.6, bv: bytes[i + 5] / 100 - 0.4 });
  }
  return out;
}

/** A star's colour from its B-V index, as display RGB from 0 to 1 (after Ballesteros's temperature formula). */
export function starColor(bv) {
  const t = 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));
  // A rough black-body tint, kept pale: stars look nearly white to the eye.
  const r = t < 6600 ? 1 : Math.min(1, 1.29 * Math.pow(t / 100 - 60, -0.1332));
  const g = t < 6600 ? Math.min(1, 0.39 * Math.log(t / 100) - 0.634) : Math.min(1, 1.13 * Math.pow(t / 100 - 60, -0.0755));
  const b = t >= 6600 ? 1 : t < 1900 ? 0 : Math.min(1, 0.543 * Math.log(t / 100 - 10) - 1.196);
  const pale = 0.55;
  return [r, g, b].map((v) => Math.min(1, Math.max(0, v)) * (1 - pale) + pale);
}
