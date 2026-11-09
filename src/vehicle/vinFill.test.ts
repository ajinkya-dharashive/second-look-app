import { EMPTY_VEHICLE } from '../storage/vehicleStore';
import { decodeVin } from './vinDecode';
import { fieldsFilled, mergeVinIntoVehicle, setPendingVin, takePendingVin } from './vinFill';

jest.mock('@react-native-async-storage/async-storage', () => ({}));

const NOW = new Date('2026-11-10T00:00:00Z');
const info = decodeVin('1HGCM82633A004352', NOW)!;

describe('mergeVinIntoVehicle', () => {
  test('fills empty year, make and chassis number', () => {
    const v = mergeVinIntoVehicle(EMPTY_VEHICLE, info);
    expect(v).toMatchObject({ year: '2003', make: 'Honda', chassisNumber: '1HGCM82633A004352', model: '' });
  });

  test('never overwrites what the owner typed', () => {
    const typed = { ...EMPTY_VEHICLE, year: '2004', make: 'Acura', chassisNumber: 'MY OWN' };
    expect(mergeVinIntoVehicle(typed, info)).toBe(typed);
  });

  test('fills only the empty fields', () => {
    const v = mergeVinIntoVehicle({ ...EMPTY_VEHICLE, make: 'Acura' }, info);
    expect(v).toMatchObject({ year: '2003', make: 'Acura' });
  });

  test('model comes only from the online extras, and only when empty', () => {
    expect(mergeVinIntoVehicle(EMPTY_VEHICLE, info, { model: 'Accord' }).model).toBe('Accord');
    expect(mergeVinIntoVehicle({ ...EMPTY_VEHICLE, model: 'City' }, info, { model: 'Accord' }).model).toBe('City');
  });

  test('a blank-looking field counts as empty', () => {
    expect(mergeVinIntoVehicle({ ...EMPTY_VEHICLE, make: '  ' }, info).make).toBe('Honda');
  });

  test('an invalid VIN fills nothing', () => {
    expect(mergeVinIntoVehicle(EMPTY_VEHICLE, decodeVin('123', NOW)!)).toBe(EMPTY_VEHICLE);
  });

  test('make is saved in the display form the DTC text prints', () => {
    const maruti = decodeVin('MA3FJEB1SK1123456', NOW)!;
    expect(mergeVinIntoVehicle(EMPTY_VEHICLE, { ...maruti, make: 'MARUTI SUZUKI' }).make).toBe('Maruti Suzuki');
  });

  test('fieldsFilled names what changed', () => {
    const after = mergeVinIntoVehicle(EMPTY_VEHICLE, info);
    expect(fieldsFilled(EMPTY_VEHICLE, after)).toEqual(['year', 'make', 'chassis number']);
  });
});

describe('pending hand-off', () => {
  test('is taken once', () => {
    setPendingVin(info);
    expect(takePendingVin()?.info).toBe(info);
    expect(takePendingVin()).toBeNull();
  });
});
