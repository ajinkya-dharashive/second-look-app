import { freezeRows, trimNote } from './freezeFrame';

const frame = { code: 'P0171', rpm: 2144, coolantC: 88, speedKmh: 54, loadPct: 40, shortTrimPct: 9.4, longTrimPct: -3.1 };

describe('freezeRows', () => {
  test('lists every reading with units and signed trims', () => {
    expect(freezeRows(frame)).toEqual([
      { label: 'Engine speed', value: '2144 rpm' },
      { label: 'Engine temperature', value: '88 °C' },
      { label: 'Driving speed', value: '54 km/h' },
      { label: 'Engine load', value: '40 %' },
      { label: 'Fuel trim, short term', value: '+9.4 %' },
      { label: 'Fuel trim, long term', value: '-3.1 %' },
    ]);
  });
  test('skips what the car did not report', () => {
    expect(freezeRows({ ...frame, rpm: null, loadPct: null, shortTrimPct: null, longTrimPct: null })).toHaveLength(2);
  });
});

describe('trimNote', () => {
  test('only when a trim is far from zero', () => {
    expect(trimNote(frame)).toBeNull();
    expect(trimNote({ ...frame, longTrimPct: -12 })).toMatch(/mechanic/);
    expect(trimNote({ ...frame, shortTrimPct: null, longTrimPct: null })).toBeNull();
  });
});
