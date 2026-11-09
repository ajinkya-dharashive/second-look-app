const mem = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async (k: string) => mem.get(k) ?? null,
  setItem: async (k: string, v: string) => void mem.set(k, v),
}));

import { checkKey, cleanChecks, loadChecks, MAX_CHECKS, removeChecks, SavedCheck, saveChecks, withCheck, worthSaving } from './checkStore';

const modules = (timestamp: number, found = 1, cancelled = false): SavedCheck => ({
  kind: 'modules',
  timestamp,
  result: { timestamp, protocol: '6', scannable: true, probed: 10, modules: Array.from({ length: found }, () => ({ requestId: '7E0', responseId: '7E8', positive: true, read: { kind: 'none' as const } })), cancelled },
});
const full = (timestamp: number): SavedCheck => ({
  kind: 'full',
  timestamp,
  result: { timestamp, vin: null, calibrationId: null, supported: [], status: null, stored: [], pending: [], permanent: [], freeze: null, live: [], responders: [], batteryVolts: null },
});

beforeEach(() => mem.clear());

test('newest first, capped, same run replaces itself', () => {
  let list: SavedCheck[] = [];
  for (let i = 0; i < MAX_CHECKS + 5; i++) list = withCheck(list, full(i));
  expect(list).toHaveLength(MAX_CHECKS);
  expect(list[0].timestamp).toBe(MAX_CHECKS + 4);
  expect(withCheck(list, full(list[0].timestamp))).toHaveLength(MAX_CHECKS);
});

test('removeChecks removes by kind and time, so a full check and a module scan at the same moment are separate', () => {
  const list = [full(5), modules(5), full(4)];
  expect(checkKey(full(5))).not.toBe(checkKey(modules(5)));
  const next = removeChecks(list, [checkKey(full(5))]);
  expect(next.map(checkKey)).toEqual([checkKey(modules(5)), checkKey(full(4))]);
  expect(list).toHaveLength(3);
  expect(removeChecks(list, ['full999'])).toHaveLength(3);
  expect(removeChecks([], [checkKey(full(1))])).toEqual([]);
});

test('a stopped scan that found nothing is not worth saving', () => {
  expect(worthSaving(modules(1, 0, true))).toBe(false);
  expect(worthSaving(modules(1, 0, false))).toBe(true);
  expect(worthSaving(modules(1, 2, true))).toBe(true);
});

test('drops bad records and non-lists', () => {
  expect(cleanChecks('x')).toEqual([]);
  expect(cleanChecks([null, { kind: 'other', timestamp: 1, result: {} }, { kind: 'full', timestamp: 1, result: {} }, full(2), modules(3)])).toHaveLength(2);
});

test('a check saved before the optional fields existed still loads', async () => {
  const old = full(5);
  expect(old.result).not.toHaveProperty('mode06');
  expect(old.result).not.toHaveProperty('vinInfo');
  expect(old.result).not.toHaveProperty('extra');
  mem.set('obd.checks', JSON.stringify([old]));
  const loaded = await loadChecks();
  expect(loaded).toHaveLength(1);
  expect(loaded[0].timestamp).toBe(5);
});

test('round trip and corrupt storage', async () => {
  await saveChecks([full(1), modules(2)]);
  expect(await loadChecks()).toHaveLength(2);
  mem.set('obd.checks', '{bad');
  expect(await loadChecks()).toEqual([]);
});
