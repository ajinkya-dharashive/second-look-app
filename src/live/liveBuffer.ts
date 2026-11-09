/** How much history the chart keeps. */
export const CHART_WINDOW_MS = 60_000;

export interface Point {
  /** Milliseconds since the stream started. */
  t: number;
  v: number;
}

/** Appends a point and drops everything older than the window. Returns a new array; the old one is left alone. */
export function pushPoint(points: readonly Point[], p: Point, windowMs = CHART_WINDOW_MS): Point[] {
  const cutoff = p.t - windowMs;
  let start = 0;
  while (start < points.length && points[start].t < cutoff) start++;
  const out = start === 0 ? points.slice() : points.slice(start);
  out.push(p);
  return out;
}
