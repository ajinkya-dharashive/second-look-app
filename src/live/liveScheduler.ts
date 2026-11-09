/** Readings that change quickly: polled every round. Everything else is polled every few rounds. */
export const FAST_PIDS: ReadonlySet<number> = new Set([0x0c, 0x0d, 0x11, 0x04, 0x10]);

/** One slow reading is asked for each time around, so a slow one comes up every `slowEvery` rounds. */
export const SLOW_EVERY = 4;

/**
 * Hands out the next PID to ask for. Fast ones come every round, slow ones (coolant, air temperature...) share the
 * rounds between them, so the fast ones refresh several times as often.
 */
export function makeScheduler(pids: readonly number[], slowEvery = SLOW_EVERY): () => number | null {
  const fast = pids.filter((p) => FAST_PIDS.has(p));
  const slow = pids.filter((p) => !FAST_PIDS.has(p));
  let round = 0;
  let queue: number[] = [];
  return () => {
    if (pids.length === 0) return null;
    while (queue.length === 0) {
      queue = [...fast, ...slow.filter((_, i) => i % slowEvery === round % slowEvery)];
      round++;
    }
    return queue.shift()!;
  };
}
