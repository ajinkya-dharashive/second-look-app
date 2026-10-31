const mem = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async (k: string) => mem.get(k) ?? null,
  setItem: async (k: string, v: string) => void mem.set(k, v),
}));

import { freshRateState, loadRateState, markAsked, MIN_DAYS, MIN_SCANS, REASK_DAYS, saveRateState, shouldAskForReview, withScan } from './reviewPrompt';

const DAY = 86_400_000;
const t0 = 1_000_000_000_000;
const used = (scans: number) => ({ ...freshRateState(t0), scans });

beforeEach(() => mem.clear());

describe('shouldAskForReview', () => {
  const later = t0 + MIN_DAYS * DAY;
  test('not before enough scans', () => expect(shouldAskForReview(used(MIN_SCANS - 1), later, true)).toBe(false));
  test('not before enough days', () => expect(shouldAskForReview(used(MIN_SCANS), t0 + DAY, true)).toBe(false));
  test('not after a worrying result', () => expect(shouldAskForReview(used(MIN_SCANS), later, false)).toBe(false));
  test('yes when all three are met', () => expect(shouldAskForReview(used(MIN_SCANS), later, true)).toBe(true));
  test('not again soon after asking, but again much later', () => {
    const asked = markAsked(used(MIN_SCANS), later);
    expect(shouldAskForReview(asked, later + 30 * DAY, true)).toBe(false);
    expect(shouldAskForReview(asked, later + REASK_DAYS * DAY, true)).toBe(true);
  });
});

test('counts a scan without changing the input', () => {
  const s = used(1);
  expect(withScan(s).scans).toBe(2);
  expect(s.scans).toBe(1);
});

test('keeps its state between launches, and survives damaged storage', async () => {
  expect(await loadRateState(t0)).toEqual(freshRateState(t0));
  await saveRateState({ scans: 4, firstUse: t0, lastAsked: t0 + DAY });
  expect(await loadRateState(t0 + 5 * DAY)).toEqual({ scans: 4, firstUse: t0, lastAsked: t0 + DAY });
  mem.set('obd.rate', '{bad');
  expect(await loadRateState(t0)).toEqual(freshRateState(t0));
});
