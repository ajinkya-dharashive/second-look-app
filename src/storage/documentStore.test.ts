const mem = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async (k: string) => mem.get(k) ?? null,
  setItem: async (k: string, v: string) => void mem.set(k, v),
}));

import { loadDocuments, saveDocuments } from './documentStore';

beforeEach(() => mem.clear());

test('empty when nothing saved', async () => expect(await loadDocuments()).toEqual({}));

test('round-trips', async () => {
  await saveDocuments({ v1: { rc: ['a.jpg'] } });
  expect(await loadDocuments()).toEqual({ v1: { rc: ['a.jpg'] } });
});

test('corrupt storage gives none', async () => {
  mem.set('obd.documents', '{bad');
  expect(await loadDocuments()).toEqual({});
});
