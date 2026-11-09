const mem = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async (k: string) => mem.get(k) ?? null,
  setItem: async (k: string, v: string) => void mem.set(k, v),
}));

import { ScanResult } from '../obd/scanner';
import { cleanHistory, loadHistory, MAX_HISTORY, removeScans, saveHistory, scansFor, scansUpTo, withScan } from './scanStore';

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

describe('removeScans', () => {
  test('removes only the named scans, keeps the order and does not change the input', () => {
    const h = [scan(3), scan(2), scan(1)];
    expect(removeScans(h, [2]).map((s) => s.timestamp)).toEqual([3, 1]);
    expect(h).toHaveLength(3);
  });

  test('ignores unknown timestamps and copes with empty lists', () => {
    expect(removeScans([scan(1)], [99])).toHaveLength(1);
    expect(removeScans([], [1])).toEqual([]);
    expect(removeScans([scan(1)], [])).toHaveLength(1);
  });
});

describe('scansFor and scansUpTo', () => {
  const mk = (timestamp: number, vehicleId?: string, vehicle?: string): ScanResult => ({ ...scan(timestamp), vehicleId, vehicle });
  const all = [mk(4, 'b'), mk(3, 'a'), mk(2, 'b'), mk(1, 'a')];

  test('scansFor keeps one vehicle, newest first', () => {
    expect(scansFor(all, { id: 'a', label: null }).map((s) => s.timestamp)).toEqual([3, 1]);
  });

  test('scansUpTo gives what was known at that scan, for the same car', () => {
    expect(scansUpTo(all, all[1]).map((s) => s.timestamp)).toEqual([3, 1]);
    expect(scansUpTo(all, all[0]).map((s) => s.timestamp)).toEqual([4, 2]);
  });

  test('older scans without an id are matched by label', () => {
    const old = [mk(3, undefined, 'Civic'), mk(2, undefined, 'Polo'), mk(1, undefined, 'Civic')];
    expect(scansUpTo(old, old[0]).map((s) => s.timestamp)).toEqual([3, 1]);
  });

  test('a scan that is not in the history is still included', () => {
    expect(scansUpTo([mk(1, 'a')], mk(2, 'a')).map((s) => s.timestamp)).toEqual([2, 1]);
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

describe('cleanHistory', () => {
  const ok = { timestamp: 1, codes: [{ code: 'P0171' }], live: { rpm: null, coolantC: null, speedKmh: null } };
  test('keeps well-formed scans and drops the rest', () => {
    expect(cleanHistory([ok, null, 'x', { timestamp: 2 }, { ...ok, codes: [null] }])).toHaveLength(1);
  });
  test('anything that is not a list is empty', () => {
    expect(cleanHistory({ a: 1 })).toEqual([]);
  });
});
