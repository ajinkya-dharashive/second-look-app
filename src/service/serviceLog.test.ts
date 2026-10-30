import { EMPTY_VEHICLE } from '../storage/vehicleStore';
import { addMonthsIso, addPhoto, ageText, monthsSince, partsAge, costTotal, currentJobs, dismissKey, dueServices, parseAmount, parseKm, removePhoto, ServiceEntry, suggestNext, visibleDue, withOdometer } from './serviceLog';

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h, 0, 0);

const job = (over: Partial<ServiceEntry> = {}): ServiceEntry => ({
  id: 'e1',
  vehicleId: 'v1',
  kind: 'oil',
  date: '2026-01-10',
  odometerKm: 40_000,
  cost: null,
  notes: '',
  nextDueDate: '',
  nextDueKm: null,
  photos: [],
  ...over,
});

describe('parseKm', () => {
  test('reads plain and formatted numbers', () => {
    expect(parseKm('45200')).toBe(45200);
    expect(parseKm('45,200')).toBe(45200);
    expect(parseKm('45 200 km')).toBe(45200);
  });
  test('rejects empty, decimals, negatives and absurd values', () => {
    for (const bad of ['', 'abc', '12.5', '-5', '3000000']) expect(parseKm(bad)).toBeNull();
  });
});

describe('parseAmount', () => {
  test('accepts whole amounts and up to two decimals', () => {
    expect(parseAmount('1,250.50')).toBe(1250.5);
    expect(parseAmount('800')).toBe(800);
  });
  test('rejects the rest', () => {
    for (const bad of ['', 'x', '1.234', '-3']) expect(parseAmount(bad)).toBeNull();
  });
});

describe('addMonthsIso and suggestNext', () => {
  test('adds months and keeps the day', () => expect(addMonthsIso('2026-01-10', 6)).toBe('2026-07-10'));
  test('clamps to the end of a shorter month and rolls the year', () => {
    expect(addMonthsIso('2026-08-31', 6)).toBe('2027-02-28');
    expect(addMonthsIso('2026-11-15', 3)).toBe('2027-02-15');
  });
  test('bad input gives an empty string', () => expect(addMonthsIso('nope', 3)).toBe(''));
  test('suggests the usual gap for the kind', () => {
    expect(suggestNext('oil', '2026-01-10', 40_000)).toEqual({ nextDueDate: '2026-07-10', nextDueKm: 50_000 });
  });
  test('leaves out what is not known or usual', () => {
    expect(suggestNext('oil', '2026-01-10', null)).toEqual({ nextDueDate: '2026-07-10', nextDueKm: null });
    expect(suggestNext('tyres', '2026-01-10', 40_000)).toEqual({ nextDueDate: '2031-01-10', nextDueKm: 80_000 });
    expect(suggestNext('other', '2026-01-10', 40_000)).toEqual({ nextDueDate: '', nextDueKm: null });
    expect(suggestNext('battery', '2026-01-10', 40_000)).toEqual({ nextDueDate: '2029-01-10', nextDueKm: null });
  });
});

describe('costTotal', () => {
  test('adds the costs and ignores missing ones', () => {
    expect(costTotal([job({ cost: 100.1 }), job({ cost: 200.2 }), job({ cost: null })])).toBe(300.3);
    expect(costTotal([])).toBe(0);
  });
});

describe('dueServices', () => {
  const now = at(2026, 7, 1);

  test('nothing is due when the dates and distance are far away', () => {
    expect(dueServices([job({ nextDueDate: '2026-12-01', nextDueKm: 60_000 })], 45_000, now)).toEqual([]);
  });

  test('due within 15 days by date', () => {
    const [d] = dueServices([job({ nextDueDate: '2026-07-10' })], null, now);
    expect(d).toMatchObject({ status: 'soon', by: 'date', detail: 'due in 9 days', label: 'Oil change' });
  });

  test('overdue by date', () => {
    const [d] = dueServices([job({ nextDueDate: '2026-06-20' })], null, now);
    expect(d).toMatchObject({ status: 'overdue', by: 'date', detail: 'overdue by 11 days' });
  });

  test('due by distance within 500 km, and overdue past it', () => {
    expect(dueServices([job({ nextDueKm: 50_000 })], 49_700, now)[0]).toMatchObject({ status: 'soon', by: 'distance', detail: 'due in 300 km' });
    expect(dueServices([job({ nextDueKm: 50_000 })], 50_400, now)[0]).toMatchObject({ status: 'overdue', by: 'distance', detail: 'overdue by 400 km' });
  });

  test('a distance reminder needs an odometer reading', () => {
    expect(dueServices([job({ nextDueKm: 50_000 })], null, now)).toEqual([]);
  });

  test('reports the more urgent of date and distance, once', () => {
    const due = dueServices([job({ nextDueDate: '2026-07-12', nextDueKm: 50_000 })], 50_100, now);
    expect(due).toHaveLength(1);
    expect(due[0].by).toBe('distance');
  });

  test('only the newest job of a kind counts', () => {
    const older = job({ id: 'old', date: '2025-01-01', nextDueDate: '2025-07-01' });
    const newer = job({ id: 'new', date: '2026-06-01', nextDueDate: '2026-12-01' });
    expect(dueServices([older, newer], null, now)).toEqual([]);
    expect(currentJobs([older, newer]).map((e) => e.id)).toEqual(['new']);
  });

  test('"other" jobs each count on their own', () => {
    const a = job({ id: 'a', kind: 'other', nextDueDate: '2026-07-05' });
    const b = job({ id: 'b', kind: 'other', nextDueDate: '2026-07-08' });
    expect(dueServices([a, b], null, now).map((d) => d.entry.id)).toEqual(['a', 'b']);
  });

  test('most urgent first across kinds', () => {
    const oil = job({ id: 'oil', kind: 'oil', nextDueDate: '2026-07-10' });
    const brakes = job({ id: 'brakes', kind: 'brakes', nextDueDate: '2026-06-25' });
    expect(dueServices([oil, brakes], null, now).map((d) => d.entry.id)).toEqual(['brakes', 'oil']);
  });
});

describe('withOdometer', () => {
  const car = { ...EMPTY_VEHICLE, id: 'v1', odometerKm: '45000' };
  test('raises the odometer', () => expect(withOdometer(car, 46_000).odometerKm).toBe('46000'));
  test('never lowers it', () => expect(withOdometer(car, 40_000)).toBe(car));
  test('ignores an unknown reading', () => expect(withOdometer(car, null)).toBe(car));
  test('fills an empty odometer', () => expect(withOdometer({ ...car, odometerKm: '' }, 1000).odometerKm).toBe('1000'));
});

describe('photos', () => {
  test('adds up to three and no more', () => {
    let p: string[] = [];
    for (const n of ['a', 'b', 'c', 'd']) p = addPhoto(p, n);
    expect(p).toEqual(['a', 'b', 'c']);
  });
  test('ignores a repeat and does not change the input', () => {
    const p = ['a'];
    expect(addPhoto(p, 'a')).toBe(p);
    addPhoto(p, 'b');
    expect(p).toEqual(['a']);
  });
  test('removes one by name', () => expect(removePhoto(['a', 'b'], 'a')).toEqual(['b']));
});

describe('dismissing Home rows', () => {
  const now = at(2026, 7, 1);
  const soon = () => dueServices([job({ id: 'a', nextDueDate: '2026-07-10' })], null, now);
  test('a dismissed row is hidden', () => {
    const due = soon();
    expect(visibleDue(due, [dismissKey(due[0])])).toEqual([]);
    expect(visibleDue(due, [])).toHaveLength(1);
  });
  test('the row comes back when it becomes overdue', () => {
    const key = dismissKey(soon()[0]);
    const later = dueServices([job({ id: 'a', nextDueDate: '2026-07-10' })], null, at(2026, 7, 12));
    expect(later[0].status).toBe('overdue');
    expect(visibleDue(later, [key])).toHaveLength(1);
  });
  test('a newer job of the same kind is not hidden by the old dismissal', () => {
    const key = dismissKey(soon()[0]);
    const newer = dueServices([job({ id: 'b', nextDueDate: '2026-07-10' })], null, now);
    expect(visibleDue(newer, [key])).toHaveLength(1);
  });
});

describe('parts age', () => {
  const now = at(2026, 7, 15);
  test('whole months since a date', () => {
    expect(monthsSince('2026-01-15', now)).toBe(6);
    expect(monthsSince('2026-01-16', now)).toBe(5);
    expect(monthsSince('2027-01-01', now)).toBe(0);
    expect(monthsSince('bad', now)).toBe(0);
  });
  test('age in words', () => {
    expect(ageText(0)).toBe('less than a month old');
    expect(ageText(1)).toBe('1 month old');
    expect(ageText(27)).toBe('2 years 3 months old');
    expect(ageText(36)).toBe('3 years old');
    expect(ageText(13)).toBe('1 year 1 month old');
  });
  test('only tyres and battery, newest job of each', () => {
    const list = [
      job({ id: 'a', kind: 'tyres', date: '2021-01-10' }),
      job({ id: 'b', kind: 'tyres', date: '2024-01-10' }),
      job({ id: 'c', kind: 'battery', date: '2022-06-01' }),
      job({ id: 'd', kind: 'oil', date: '2026-01-01' }),
    ];
    const ages = partsAge(list, now);
    expect(ages.map((a) => a.kind).sort()).toEqual(['battery', 'tyres']);
    expect(ages.find((a) => a.kind === 'tyres')).toMatchObject({ months: 30, status: 'ok' });
  });
  test('flags parts that are getting old', () => {
    const [tyre] = partsAge([job({ kind: 'tyres', date: '2021-07-01' })], now);
    expect(tyre.status).toBe('old');
    const [battery] = partsAge([job({ kind: 'battery', date: '2023-05-01' })], now);
    expect(battery.status).toBe('watch');
    expect(partsAge([], now)).toEqual([]);
  });
});
