// A line that something travels along: Switchyard's tracks, and the bank's tubes.

/** A line through these points, by how far along it. */
export function lineOf(shape) {
  const path = [[shape[0][0], shape[0][1], 0]];
  for (const [x, y] of shape.slice(1)) {
    const [px, py, sum] = path.at(-1);
    path.push([x, y, sum + Math.hypot(x - px, y - py)]);
  }
  const long = path.at(-1)[2];
  return {
    long,
    shape,
    at(far) {
      const d = Math.min(long, Math.max(0, far));
      let i = 1;
      while (i < path.length - 1 && path[i][2] < d) i++;
      const [[ax, ay, a], [bx, by, b]] = [path[i - 1], path[i]];
      const t = b > a ? (d - a) / (b - a) : 0;
      return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t, turn: Math.atan2(by - ay, bx - ax) };
    },
  };
}

/** The same line with its corners rounded, as far as the stretches between them leave room. */
export function rounded(points, radius) {
  const out = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const [[ax, ay], [x, y], [bx, by]] = points.slice(i - 1, i + 2);
    const [before, after] = [Math.hypot(ax - x, ay - y), Math.hypot(bx - x, by - y)];
    if (before < 0.5 || after < 0.5) continue;
    const r = Math.min(radius, before / 2, after / 2);
    const [sx, sy] = [x + ((ax - x) / before) * r, y + ((ay - y) / before) * r];
    const [ex, ey] = [x + ((bx - x) / after) * r, y + ((by - y) / after) * r];
    for (let k = 0; k <= 10; k++) {
      const t = k / 10;
      out.push([(1 - t) ** 2 * sx + 2 * t * (1 - t) * x + t * t * ex, (1 - t) ** 2 * sy + 2 * t * (1 - t) * y + t * t * ey]);
    }
  }
  return [...out, points.at(-1)];
}

/** Strokes a line on a canvas. */
export function trace(pen, { shape }) {
  pen.beginPath();
  shape.forEach(([x, y], i) => (i ? pen.lineTo(x, y) : pen.moveTo(x, y)));
  pen.stroke();
}
