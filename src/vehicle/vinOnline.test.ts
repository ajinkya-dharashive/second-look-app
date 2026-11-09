import { decodeVin } from './vinDecode';
import { decodeOnline, parseVpic } from './vinOnline';

jest.mock('@react-native-async-storage/async-storage', () => ({}));

const offline = decodeVin('1HGCM82633A004352', new Date('2026-11-10T00:00:00Z'))!;

// Shape of a real vPIC DecodeVin reply (trimmed).
const reply = {
  Count: 136,
  Message: 'Results returned successfully',
  SearchCriteria: 'VIN:1HGCM82633A004352',
  Results: [
    { Value: '0', ValueId: '0', Variable: 'Error Code', VariableId: 143 },
    { Value: 'HONDA', ValueId: '474', Variable: 'Make', VariableId: 26 },
    { Value: 'Accord', ValueId: '1861', Variable: 'Model', VariableId: 28 },
    { Value: '2003', ValueId: '', Variable: 'Model Year', VariableId: 29 },
    { Value: '6', ValueId: '', Variable: 'Engine Number of Cylinders', VariableId: 9 },
    { Value: '2.998832712', ValueId: '', Variable: 'Displacement (L)', VariableId: 13 },
    { Value: 'Gasoline', ValueId: '4', Variable: 'Fuel Type - Primary', VariableId: 24 },
    { Value: 'UNITED STATES (USA)', ValueId: '6', Variable: 'Plant Country', VariableId: 75 },
    { Value: null, ValueId: '', Variable: 'Trim', VariableId: 38 },
  ],
};

describe('parseVpic', () => {
  test('reads make, model, year, engine and plant country', () => {
    expect(parseVpic(reply, offline)).toMatchObject({
      source: 'online',
      make: 'Honda',
      model: 'Accord',
      year: 2003,
      engine: '3 L, 6 cylinders, Gasoline',
      country: 'United States',
      vin: offline.vin,
    });
  });

  test('no make means the lookup failed', () => {
    const empty = { Results: reply.Results.map((r) => (r.Variable === 'Make' ? { ...r, Value: '' } : r)) };
    expect(parseVpic(empty, offline)).toBeNull();
  });

  test('junk gives null, never throws', () => {
    for (const junk of [null, undefined, 'x', {}, { Results: 'no' }, { Results: [null, 5] }]) expect(parseVpic(junk, offline)).toBeNull();
  });

  test('missing year and engine fall back to the offline year and null engine', () => {
    const slim = { Results: [{ Variable: 'Make', Value: 'HONDA' }] };
    expect(parseVpic(slim, offline)).toMatchObject({ year: 2003, model: null, engine: null });
  });
});

describe('decodeOnline', () => {
  test('switched off: returns null and never calls fetch', async () => {
    const fetchFn = jest.fn();
    const originalFetch = globalThis.fetch;
    const globalFetch = jest.fn();
    globalThis.fetch = globalFetch as unknown as typeof fetch;
    try {
      expect(await decodeOnline(offline, false, fetchFn)).toBeNull();
      expect(await decodeOnline(offline, false)).toBeNull();
    } finally {
      globalThis.fetch = originalFetch;
    }
    expect(fetchFn).not.toHaveBeenCalled();
    expect(globalFetch).not.toHaveBeenCalled();
  });

  test('switched on: sends only the VIN, one call', async () => {
    const fetchFn = jest.fn().mockResolvedValue({ ok: true, json: async () => reply });
    const r = await decodeOnline(offline, true, fetchFn);
    expect(r?.model).toBe('Accord');
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn.mock.calls[0][0]).toBe('https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVin/1HGCM82633A004352?format=json');
  });

  test('an invalid VIN is never sent', async () => {
    const fetchFn = jest.fn();
    expect(await decodeOnline(decodeVin('123')!, true, fetchFn)).toBeNull();
    expect(fetchFn).not.toHaveBeenCalled();
  });

  test('failures are silent and not retried', async () => {
    const down = jest.fn().mockRejectedValue(new Error('offline'));
    expect(await decodeOnline(offline, true, down)).toBeNull();
    expect(down).toHaveBeenCalledTimes(1);
    const bad = jest.fn().mockResolvedValue({ ok: false, json: async () => ({}) });
    expect(await decodeOnline(offline, true, bad)).toBeNull();
    const garbled = jest.fn().mockResolvedValue({ ok: true, json: async () => { throw new Error('bad json'); } });
    expect(await decodeOnline(offline, true, garbled)).toBeNull();
  });

  test('gives up after the timeout', async () => {
    const slow = jest.fn((_url: string, init?: { signal?: AbortSignal }) => new Promise((_res, rej) => init?.signal?.addEventListener('abort', () => rej(new Error('aborted')))));
    expect(await decodeOnline(offline, true, slow as never, 20)).toBeNull();
  });
});
