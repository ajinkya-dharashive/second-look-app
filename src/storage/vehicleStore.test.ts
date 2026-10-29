jest.mock('@react-native-async-storage/async-storage', () => ({}));

import { cleanId, EMPTY_VEHICLE, MAX_ID_LENGTH, migrateVehicle, vehicleIdLine, vehicleLabel } from './vehicleStore';

describe('vehicleLabel', () => {
  test('joins year, make and model', () => {
    expect(vehicleLabel({ ...EMPTY_VEHICLE, year: '2021', make: 'BMW', model: 'M340i' })).toBe('2021 BMW M340i');
  });

  test('works with partial details', () => {
    expect(vehicleLabel({ ...EMPTY_VEHICLE, make: 'Honda' })).toBe('Honda');
  });

  test('falls back to the nickname, then null', () => {
    expect(vehicleLabel({ ...EMPTY_VEHICLE, nickname: 'Daily' })).toBe('Daily');
    expect(vehicleLabel(EMPTY_VEHICLE)).toBeNull();
  });
});

describe('cleanId (chassis and engine numbers)', () => {
  test('upper-cases and drops spaces and symbols but keeps dashes', () => {
    expect(cleanId('ma3 ezfc1s-00 123')).toBe('MA3EZFC1S-00123');
    expect(cleanId('k12m.#$ 5678')).toBe('K12M5678');
  });

  test('empty stays empty (both fields are optional)', () => expect(cleanId('')).toBe(''));

  test('caps the length', () => {
    expect(cleanId('A'.repeat(60))).toHaveLength(MAX_ID_LENGTH);
  });

  test('does not reject short or unusual numbers', () => {
    expect(cleanId('1234')).toBe('1234');
  });
});

describe('migrateVehicle', () => {
  test('an old single VIN becomes the chassis number', () => {
    const v = migrateVehicle({ make: 'BMW', vin: 'WBA5U9C06MFG58261' });
    expect(v.chassisNumber).toBe('WBA5U9C06MFG58261');
    expect(v.engineNumber).toBe('');
    expect('vin' in v).toBe(false);
  });

  test('a stored chassis number wins over a leftover vin', () => {
    expect(migrateVehicle({ chassisNumber: 'NEW1', vin: 'OLD1' }).chassisNumber).toBe('NEW1');
  });

  test('fills in defaults for fields saved before they existed', () => {
    const v = migrateVehicle({ make: 'Honda' });
    expect(v.pucExpiry).toBe('');
    expect(v.insuranceExpiry).toBe('');
    expect(v.engineNumber).toBe('');
  });
});

describe('vehicleIdLine', () => {
  test('prefers the chassis number, then the engine number', () => {
    expect(vehicleIdLine({ ...EMPTY_VEHICLE, chassisNumber: 'CH1', engineNumber: 'EN1' })).toBe('CH1');
    expect(vehicleIdLine({ ...EMPTY_VEHICLE, engineNumber: 'EN1' })).toBe('EN1');
    expect(vehicleIdLine(EMPTY_VEHICLE)).toBe('');
  });
});
