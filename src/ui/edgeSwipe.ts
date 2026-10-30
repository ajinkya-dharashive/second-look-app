/** How close to the left edge a swipe must start (points), how far it must travel, and how straight it must be. */
export const EDGE_WIDTH = 28;
export const MIN_TRAVEL = 70;
const MIN_START_MOVE = 12;

/** True when a drag that started at `x0` looks like the start of an edge swipe to the right. */
export function startsBackSwipe(x0: number, dx: number, dy: number): boolean {
  return x0 <= EDGE_WIDTH && dx > MIN_START_MOVE && Math.abs(dy) < dx;
}

/** True when the finished drag counts as "go back". */
export function completesBackSwipe(
  x0: number,
  dx: number,
  dy: number,
): boolean {
  return x0 <= EDGE_WIDTH && dx >= MIN_TRAVEL && Math.abs(dy) < dx / 2;
}
