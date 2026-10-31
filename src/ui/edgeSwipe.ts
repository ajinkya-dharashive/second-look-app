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

/**
 * Follows one touch from where it began. React Native's gesture state only knows where a touch was when something
 * claimed it, which is already a little way in from the edge, so the real starting point is remembered here.
 */
export function edgeSwipeTracker() {
  let startX = Infinity;
  let startY = 0;
  return {
    begin(x: number, y: number) {
      startX = x;
      startY = y;
    },
    /** Whether the touch, now at (x, y), looks like the start of an edge swipe. */
    starts: (x: number, y: number) => startsBackSwipe(startX, x - startX, y - startY),
    /** Whether the touch, lifted at (x, y), counts as "go back". */
    completes: (x: number, y: number) => completesBackSwipe(startX, x - startX, y - startY),
  };
}
