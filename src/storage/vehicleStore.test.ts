jest.mock('@react-native-async-storage/async-storage', () => ({}));

import {
  cleanId,
  cleanRegistration,
  EMPTY_VEHICLE,
  isValidRegistration,
  MAX_ID_LENGTH,
  MAX_REGISTRATION_LENGTH,
  migrateVehicle,
  vehicleIdLine,
  vehicleLabel,
} from './vehicleStore';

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
  test('a vehicle saved before the odometer existed gets an empty one', () => {
    expect(migrateVehicle({ make: 'Honda' }).odometerKm).toBe('');
    expect(migrateVehicle({ make: 'Honda', odometerKm: '45000' }).odometerKm).toBe('45000');
  });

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
  test('prefers the registration, then the chassis, then the engine number', () => {
    expect(vehicleIdLine({ ...EMPTY_VEHICLE, registrationNumber: 'MH12AB1234', chassisNumber: 'CH1', engineNumber: 'EN1' })).toBe('MH12AB1234');
    expect(vehicleIdLine({ ...EMPTY_VEHICLE, chassisNumber: 'CH1', engineNumber: 'EN1' })).toBe('CH1');
    expect(vehicleIdLine({ ...EMPTY_VEHICLE, engineNumber: 'EN1' })).toBe('EN1');
    expect(vehicleIdLine(EMPTY_VEHICLE)).toBe('');
  });
});

describe('cleanRegistration', () => {
  test('upper-cases and drops spaces and dashes', () => expect(cleanRegistration('mh 12-ab 1234')).toBe('MH12AB1234'));
  test('caps the length', () => expect(cleanRegistration('A1'.repeat(20))).toHaveLength(MAX_REGISTRATION_LENGTH));
  test('empty stays empty', () => expect(cleanRegistration('')).toBe(''));
});

describe('isValidRegistration', () => {
  test.each(['MH12AB1234', 'mh 12 ab 1234', 'DL1CAB1234', 'KA051234', 'MH121234', 'TN09A1', '22BH1234AA', '23bh0001a'])('accepts %s', (plate) => {
    expect(isValidRegistration(plate)).toBe(true);
  });
  test.each(['', 'MH', '1234', 'ABCDEF', 'MH12AB', '12345678', 'MH12ABCD1234', '22BH12AA'])('rejects %s', (plate) => {
    expect(isValidRegistration(plate)).toBe(false);
  });
});

describe('migrateVehicle for the registration and notes', () => {
  test('older vehicles get empty values', () => {
    const v = migrateVehicle({ make: 'Honda' });
    expect(v).toMatchObject({ registrationNumber: '', fastagBalance: '', fastagChecked: '', challanStatus: '', challanChecked: '' });
  });
});
