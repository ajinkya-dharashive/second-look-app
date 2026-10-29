jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItem: async (k: string) => store.get(k) ?? null,
      setItem: async (k: string, v: string) => void store.set(k, v),
      removeItem: async (k: string) => void store.delete(k),
      clear: async () => store.clear(),
    },
  };
});

import AsyncStorage from '@react-native-async-storage/async-storage';
import { ScanResult } from '../obd/scanner';
import { claimUnassigned, latestScan, scanBelongsTo } from './scanStore';
import {
  activeVehicle,
  allDueItems,
  EMPTY_GARAGE,
  Garage,
  loadGarage,
  removeVehicle,
  saveGarage,
  setActive,
  upsertVehicle,
} from './garage';
import { EMPTY_VEHICLE, Vehicle } from './vehicleStore';

const car = (id: string, extra: Partial<Vehicle> = {}): Vehicle => ({ ...EMPTY_VEHICLE, id, make: id.toUpperCase(), ...extra });
const scan = (extra: Partial<ScanResult> = {}): ScanResult => ({ timestamp: 1, codes: [], live: { rpm: null, coolantC: null, speedKmh: null }, ...extra });

describe('garage', () => {
  test('the first vehicle added becomes active', () => {
    const g = upsertVehicle(EMPTY_GARAGE, car('a'));
    expect(g.activeId).toBe('a');
    expect(activeVehicle(g)?.id).toBe('a');
  });

  test('adding another keeps the active one; saving an existing id replaces it', () => {
    let g = upsertVehicle(EMPTY_GARAGE, car('a'));
    g = upsertVehicle(g, car('b'));
    expect(g.vehicles.map((v) => v.id)).toEqual(['a', 'b']);
    expect(g.activeId).toBe('a');
    g = upsertVehicle(g, car('b', { model: 'X' }));
    expect(g.vehicles).toHaveLength(2);
    expect(g.vehicles[1].model).toBe('X');
  });

  test('removing the active vehicle selects the first remaining one', () => {
    let g: Garage = { vehicles: [car('a'), car('b'), car('c')], activeId: 'b' };
    g = removeVehicle(g, 'b');
    expect(g.activeId).toBe('a');
    expect(g.vehicles.map((v) => v.id)).toEqual(['a', 'c']);
  });

  test('removing a different vehicle keeps the active one; removing the last leaves none', () => {
    let g: Garage = { vehicles: [car('a'), car('b')], activeId: 'b' };
    g = removeVehicle(g, 'a');
    expect(g.activeId).toBe('b');
    g = removeVehicle(g, 'b');
    expect(g).toEqual({ vehicles: [], activeId: null });
    expect(activeVehicle(g)).toBeNull();
  });

  test('setActive ignores unknown ids', () => {
    const g: Garage = { vehicles: [car('a'), car('b')], activeId: 'a' };
    expect(setActive(g, 'b').activeId).toBe('b');
    expect(setActive(g, 'zzz')).toBe(g);
  });
});

describe('allDueItems', () => {
  const now = new Date(2026, 5, 1);
  test('collects across vehicles, names each one, most urgent first', () => {
    const vs = [
      car('a', { pucExpiry: '2026-06-10' }), // 9 days
      car('b', { insuranceExpiry: '2026-05-30' }), // expired 2 days ago
      car('c', { pucExpiry: '2027-01-01' }), // not due
    ];
    const due = allDueItems(vs, now);
    expect(due.map((d) => [d.vehicleId, d.kind])).toEqual([
      ['b', 'insurance'],
      ['a', 'puc'],
    ]);
    expect(due[0].vehicle).toBe('B');
  });
});

describe('loadGarage', () => {
  beforeEach(() => (AsyncStorage as any).clear());

  test('empty storage gives an empty garage', async () => {
    expect(await loadGarage()).toEqual(EMPTY_GARAGE);
  });

  test('round-trips the list and the active vehicle', async () => {
    await saveGarage({ vehicles: [car('a'), car('b')], activeId: 'b' });
    const g = await loadGarage();
    expect(g.vehicles.map((v) => v.id)).toEqual(['a', 'b']);
    expect(g.activeId).toBe('b');
  });

  test('migrates the old single vehicle (with a VIN) into the first entry', async () => {
    await AsyncStorage.setItem('obd.vehicle', JSON.stringify({ make: 'BMW', vin: 'WBA123' }));
    const g = await loadGarage();
    expect(g.vehicles).toHaveLength(1);
    expect(g.vehicles[0].make).toBe('BMW');
    expect(g.vehicles[0].chassisNumber).toBe('WBA123');
    expect(g.vehicles[0].id).toBeTruthy();
    expect(g.activeId).toBe(g.vehicles[0].id);
    expect(await AsyncStorage.getItem('obd.vehicle')).not.toBeNull(); // left untouched
    expect((await loadGarage()).vehicles[0].id).toBe(g.vehicles[0].id); // stable on reload
  });

  test('an old, empty vehicle record does not create a vehicle', async () => {
    await AsyncStorage.setItem('obd.vehicle', JSON.stringify(EMPTY_VEHICLE));
    expect(await loadGarage()).toEqual(EMPTY_GARAGE);
  });

  test('corrupt storage loads as empty', async () => {
    await AsyncStorage.setItem('obd.vehicles', '{not json');
    expect(await loadGarage()).toEqual(EMPTY_GARAGE);
  });
});

describe('scans per vehicle', () => {
  const a = { id: 'a', label: 'Honda City' };
  const b = { id: 'b', label: 'BMW' };

  test('matches by vehicle id', () => {
    expect(scanBelongsTo(scan({ vehicleId: 'a' }), a)).toBe(true);
    expect(scanBelongsTo(scan({ vehicleId: 'a' }), b)).toBe(false);
  });

  test('older scans without an id match by label', () => {
    expect(scanBelongsTo(scan({ vehicle: 'Honda City' }), a)).toBe(true);
    expect(scanBelongsTo(scan({ vehicle: 'Honda City' }), b)).toBe(false);
  });

  test('latestScan picks the newest for the vehicle, or the newest overall with no vehicle', () => {
    const h = [scan({ vehicleId: 'b', timestamp: 3 }), scan({ vehicleId: 'a', timestamp: 2 }), scan({ vehicleId: 'a', timestamp: 1 })];
    expect(latestScan(h, a)?.timestamp).toBe(2);
    expect(latestScan(h, null)?.timestamp).toBe(3);
    expect(latestScan(h, { id: 'c', label: null })).toBeNull();
  });

  test('claimUnassigned hands only vehicle-less scans to the new vehicle', () => {
    const h = [scan({ timestamp: 2 }), scan({ vehicleId: 'b', vehicle: 'BMW', timestamp: 1 })];
    const out = claimUnassigned(h, a);
    expect(out[0]).toMatchObject({ vehicleId: 'a', vehicle: 'Honda City' });
    expect(out[1]).toMatchObject({ vehicleId: 'b', vehicle: 'BMW' });
  });
});
