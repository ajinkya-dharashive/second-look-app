import { ObdTransport } from '../ble/transport';
import { decodeLive, LIVE_PIDS, LivePid, parseSupportedPids, pidHex } from '../obd/fullCheck';
import { connectAdapter, initAdapterOnce, makeAsk } from '../obd/session';
import { ScanError } from '../obd/scanError';
import { makeScheduler } from './liveScheduler';

/** Gives up after this many unanswered requests in a row. */
export const MAX_MISSES = 3;
const REQUEST_TIMEOUT_MS = 1500;
const IDLE_MS = 80;
const RATE_WINDOW_MS = 2000;

export interface LiveHooks {
  /** The readings this car offers, once known. */
  onSupported: (pids: LivePid[]) => void;
  /** One new value (null when the car had no answer for that reading). */
  onSample: (pid: number, value: number | null, t: number) => void;
  /** Readings per second, measured over the last couple of seconds. */
  onRate: (perSecond: number) => void;
  /** Which readings to poll right now. Read again every round, so the owner can change the pick while it runs. */
  selection: () => readonly LivePid[];
  /** False while paused: the adapter stays connected but is not asked anything. */
  running: () => boolean;
  /** Time source and waiting, replaceable in tests. */
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

export type LiveEnd = 'stopped' | 'lost';

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Which of the known live readings the car offers. Asks 0100, then 0120, 0140, 0160 while the car says more follow. */
export async function discoverLivePids(ask: (cmd: string) => Promise<string>): Promise<LivePid[]> {
  const offered = new Set<number>();
  for (const base of [0x00, 0x20, 0x40, 0x60]) {
    if (base > 0 && !offered.has(base)) break;
    const list = parseSupportedPids(await ask(`01${pidHex(base)}`), base);
    if (!list) break;
    list.forEach((p) => offered.add(p));
  }
  return LIVE_PIDS.filter((p) => offered.has(p.pid));
}

/**
 * Connects, finds what the car offers, then polls the chosen readings one request at a time until `signal` fires
 * or the link is lost. The adapter is always disconnected on the way out. Connection failures are thrown as ScanError.
 */
export async function streamLive(t: ObdTransport, hooks: LiveHooks, signal: AbortSignal): Promise<LiveEnd> {
  const now = hooks.now ?? Date.now;
  const sleep = hooks.sleep ?? wait;
  try {
    await connectAdapter(t, 'live');
    await initAdapterOnce(t);
    // No retry: a reading asked for again is old by the time it comes back, and it halves the refresh rate on a miss.
    const ask = makeAsk(t, MAX_MISSES, REQUEST_TIMEOUT_MS, signal, { retries: 0 });
    hooks.onSupported(await discoverLivePids(ask));

    const start = now();
    const stamps: number[] = [];
    let lastRate = start;
    let picked: readonly LivePid[] | null = null;
    let next: () => number | null = () => null;
    while (!signal.aborted) {
      if (!hooks.running()) {
        await sleep(IDLE_MS);
        continue;
      }
      const sel = hooks.selection();
      if (sel !== picked) {
        picked = sel;
        next = makeScheduler(sel.map((p) => p.pid));
      }
      const pid = next();
      const def = sel.find((p) => p.pid === pid);
      if (pid === null || !def) {
        await sleep(IDLE_MS);
        continue;
      }
      const reply = await ask(`01${pidHex(pid)}`);
      const t1 = now();
      hooks.onSample(pid, decodeLive(reply, def), t1 - start);
      stamps.push(t1);
      while (stamps.length && stamps[0] < t1 - RATE_WINDOW_MS) stamps.shift();
      if (t1 - lastRate >= 500) {
        lastRate = t1;
        const span = Math.max(t1 - stamps[0], 1);
        hooks.onRate(stamps.length > 1 ? ((stamps.length - 1) * 1000) / span : 0);
      }
    }
    return 'stopped';
  } catch (e) {
    if (e instanceof ScanError && e.kind === 'cancelled') return 'stopped';
    if (e instanceof ScanError && e.kind === 'lost') return 'lost';
    throw e;
  } finally {
    await t.disconnect().catch(() => {});
  }
}
