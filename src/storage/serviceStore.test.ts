const mem = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async (k: string) => mem.get(k) ?? null,
  setItem: async (k: string, v: string) => void mem.set(k, v),
}));

import { ServiceEntry } from '../service/serviceLog';
import { addEntry, cleanEntry, entriesFor, loadDismissed, loadService, MAX_ENTRIES, photosOf, removeEntry, removeVehicleEntries, saveDismissed, saveService } from './serviceStore';

const job = (id: string, over: Partial<ServiceEntry> = {}): ServiceEntry => ({
  id,
  vehicleId: 'v1',
  kind: 'oil',
  date: '2026-01-10',
  odometerKm: null,
  cost: null,
  notes: '',
  nextDueDate: '',
  nextDueKm: null,
  photos: [],
  ...over,
});

beforeEach(() => mem.clear());

describe('entries', () => {
  test('keeps the newest job first by date without changing the input', () => {
    const old = [job('a', { date: '2026-03-01' })];
    const next = addEntry(old, job('b', { date: '2026-05-01' }));
    expect(next.map((e) => e.id)).toEqual(['b', 'a']);
    expect(addEntry(next, job('c', { date: '2026-04-01' })).map((e) => e.id)).toEqual(['b', 'c', 'a']);
    expect(old).toHaveLength(1);
  });

  test('saving an existing id replaces it', () => {
    const next = addEntry([job('a', { notes: 'x' })], job('a', { notes: 'y' }));
    expect(next).toHaveLength(1);
    expect(next[0].notes).toBe('y');
  });

  test('caps the list', () => {
    let list: ServiceEntry[] = [];
    for (let i = 0; i < MAX_ENTRIES + 3; i++) list = addEntry(list, job(`j${i}`, { date: `2026-01-${String((i % 28) + 1).padStart(2, '0')}` }));
    expect(list).toHaveLength(MAX_ENTRIES);
  });

  test('removes one job, one vehicle\'s jobs, and filters by vehicle', () => {
    const list = [job('a'), job('b', { vehicleId: 'v2' }), job('c')];
    expect(removeEntry(list, 'a').map((e) => e.id)).toEqual(['b', 'c']);
    expect(entriesFor(list, 'v1').map((e) => e.id)).toEqual(['a', 'c']);
    expect(removeVehicleEntries(list, 'v1').map((e) => e.id)).toEqual(['b']);
  });
});

describe('cleanEntry', () => {
  test('drops records without the basics', () => {
    expect(cleanEntry(null)).toBeNull();
    expect(cleanEntry({ id: 'a' })).toBeNull();
  });
  test('falls back to safe values', () => {
    expect(cleanEntry({ id: 'a', vehicleId: 'v', date: '2026-01-01', kind: 'bogus' as never, cost: 'x' as never })).toMatchObject({
      kind: 'other',
      cost: null,
      odometerKm: null,
      notes: '',
      nextDueDate: '',
    });
  });
});

describe('photos in stored jobs', () => {
  const base = { id: 'a', vehicleId: 'v', date: '2026-01-01' };
  test('older jobs without photos load with none', () => expect(cleanEntry(base)?.photos).toEqual([]));
  test('keeps file names, drops junk, caps at three', () => {
    const e = cleanEntry({ ...base, photos: ['a.jpg', 5 as never, '', 'b.jpg', 'c.jpg', 'd.jpg'] });
    expect(e?.photos).toEqual(['a.jpg', 'b.jpg', 'c.jpg']);
  });
  test('a bad photos value becomes none', () => expect(cleanEntry({ ...base, photos: 'x' as never })?.photos).toEqual([]));
  test('photosOf lists every photo of the given jobs', () => {
    expect(photosOf([job('a', { photos: ['1.jpg'] }), job('b', { photos: ['2.jpg', '3.jpg'] }), job('c')])).toEqual(['1.jpg', '2.jpg', '3.jpg']);
  });
});

describe('loadService', () => {
  test('empty when nothing saved', async () => expect(await loadService()).toEqual([]));

  test('round-trips', async () => {
    await saveService([job('a', { cost: 50, nextDueKm: 60_000 }), job('b')]);
    const back = await loadService();
    expect(back.map((e) => e.id)).toEqual(['a', 'b']);
    expect(back[0]).toMatchObject({ cost: 50, nextDueKm: 60_000 });
  });

  test('skips bad records and survives corrupt storage', async () => {
    mem.set('obd.service', JSON.stringify([job('a'), { nope: true }]));
    expect((await loadService()).map((e) => e.id)).toEqual(['a']);
    mem.set('obd.service', '{not json');
    expect(await loadService()).toEqual([]);
    mem.set('obd.service', '{"a":1}');
    expect(await loadService()).toEqual([]);
  });
});

describe('dismissed rows', () => {
  test('empty by default and round-trips', async () => {
    expect(await loadDismissed()).toEqual([]);
    await saveDismissed(['a:soon', 'b:overdue']);
    expect(await loadDismissed()).toEqual(['a:soon', 'b:overdue']);
  });
  test('ignores corrupt or wrong-shaped storage', async () => {
    mem.set('obd.service.dismissed', '{bad');
    expect(await loadDismissed()).toEqual([]);
    mem.set('obd.service.dismissed', '[1,"ok"]');
    expect(await loadDismissed()).toEqual(['ok']);
  });
});
