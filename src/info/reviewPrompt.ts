import AsyncStorage from '@react-native-async-storage/async-storage';

export const RATE_KEY = 'obd.rate';

const DAY = 86_400_000;
/** The system prompt is shown only after this many real scans, over at least this many days, and not again for this long. */
export const MIN_SCANS = 3;
export const MIN_DAYS = 3;
export const REASK_DAYS = 120;

export interface RateState {
  /** Real scans that finished, demo scans not counted. */
  scans: number;
  /** When the app was first used, in ms. */
  firstUse: number;
  /** When the system prompt was last requested, or null. */
  lastAsked: number | null;
}

export const freshRateState = (now: number): RateState => ({ scans: 0, firstUse: now, lastAsked: null });

/** Counts one finished scan. */
export const withScan = (s: RateState): RateState => ({ ...s, scans: s.scans + 1 });

/**
 * Ask for a review only at a calm moment: after a scan that finished and did not find a serious problem, once the
 * app has been used a few times over a few days, and long after the last request. Never at launch, never after a failure.
 */
export function shouldAskForReview(s: RateState, now: number, calmResult: boolean): boolean {
  if (!calmResult || s.scans < MIN_SCANS) return false;
  if (now - s.firstUse < MIN_DAYS * DAY) return false;
  return s.lastAsked === null || now - s.lastAsked >= REASK_DAYS * DAY;
}

export const markAsked = (s: RateState, now: number): RateState => ({ ...s, lastAsked: now });

export async function loadRateState(now: number): Promise<RateState> {
  try {
    const raw = await AsyncStorage.getItem(RATE_KEY);
    if (raw) {
      const v = JSON.parse(raw) as Partial<RateState>;
      return {
        scans: typeof v.scans === 'number' ? v.scans : 0,
        firstUse: typeof v.firstUse === 'number' ? v.firstUse : now,
        lastAsked: typeof v.lastAsked === 'number' ? v.lastAsked : null,
      };
    }
  } catch {
    // Unreadable storage: start fresh.
  }
  return freshRateState(now);
}

/** Runs one read-modify-write of the stored state at a time, so two quick scans cannot lose a count. */
let queue: Promise<unknown> = Promise.resolve();
const serial = <T>(job: () => Promise<T>): Promise<T> => {
  const run = queue.then(job, job);
  queue = run.catch(() => {});
  return run;
};

/** Remembers the first launch, so "days of use" counts from then and not from the first scan. */
export const noteFirstUse = (now: number): Promise<void> =>
  serial(async () => {
    if ((await AsyncStorage.getItem(RATE_KEY)) === null) await saveRateState(freshRateState(now));
  });

/** Counts a finished real scan. True when the system review prompt should be requested now (already recorded as asked). */
export const recordScanForReview = (now: number, calmResult: boolean, available: () => Promise<boolean>): Promise<boolean> =>
  serial(async () => {
    let rate = withScan(await loadRateState(now));
    const ask = shouldAskForReview(rate, now, calmResult) && (await available());
    if (ask) rate = markAsked(rate, now);
    await saveRateState(rate);
    return ask;
  });

export async function saveRateState(s: RateState): Promise<void> {
  await AsyncStorage.setItem(RATE_KEY, JSON.stringify(s));
}
