const mem = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async (k: string) => mem.get(k) ?? null,
  setItem: async (k: string, v: string) => void mem.set(k, v),
}));

import { ScanResult } from '../obd/scanner';
import { loadHistory, MAX_HISTORY, saveHistory, withScan } from './scanStore';

const scan = (timestamp: number): ScanResult => ({
  timestamp,
  codes: [],
  live: { rpm: null, coolantC: null, speedKmh: null },
});

beforeEach(() => mem.clear());

describe('withScan', () => {
  test('puts the newest scan first without mutating the input', () => {
    const old = [scan(1)];
    expect(withScan(old, scan(2)).map((s) => s.timestamp)).toEqual([2, 1]);
    expect(old).toHaveLength(1);
  });

  test('caps the list', () => {
    let h: ScanResult[] = [];
    for (let i = 0; i < MAX_HISTORY + 5; i++) h = withScan(h, scan(i));
    expect(h).toHaveLength(MAX_HISTORY);
    expect(h[0].timestamp).toBe(MAX_HISTORY + 4);
  });
});

describe('loadHistory', () => {
  test('empty when nothing saved', async () => expect(await loadHistory()).toEqual([]));

  test('round-trips', async () => {
    await saveHistory([scan(5), scan(4)]);
    expect((await loadHistory()).map((s) => s.timestamp)).toEqual([5, 4]);
  });

  test('migrates the legacy single scan once', async () => {
    mem.set('obd.lastScan', JSON.stringify(scan(9)));
    expect((await loadHistory()).map((s) => s.timestamp)).toEqual([9]);
    expect(mem.has('obd.history')).toBe(true);
  });

  test('survives corrupt data', async () => {
    mem.set('obd.history', '{not json');
    expect(await loadHistory()).toEqual([]);
  });
});
