const mem = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async (k: string) => mem.get(k) ?? null,
  setItem: async (k: string, v: string) => void mem.set(k, v),
}));

import { loadTipDismissed, saveTipDismissed, shouldShowFirstTip } from './firstTip';

beforeEach(() => mem.clear());

test('shows only before a first scan and until closed', () => {
  expect(shouldShowFirstTip(false, false)).toBe(true);
  expect(shouldShowFirstTip(true, false)).toBe(false);
  expect(shouldShowFirstTip(false, true)).toBe(false);
});

test('remembers being closed', async () => {
  expect(await loadTipDismissed()).toBe(false);
  await saveTipDismissed();
  expect(await loadTipDismissed()).toBe(true);
});
