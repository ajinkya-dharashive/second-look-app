import { buildFullReport, NOT_CHECKED_STANDARD } from './fullReport';
import type { FullCheckResult } from './fullScan';
import { parseMonitorStatus } from './fullCheck';

const entry = (code: string, short_description: string) => ({ code, short_description }) as FullCheckResult['stored'][number];

const result = (over: Partial<FullCheckResult> = {}): FullCheckResult => ({
  timestamp: Date.UTC(2026, 10, 8, 10, 0, 0),
  vin: 'WVWZZZ1KZ6W000001',
  calibrationId: '61A031',
  supported: [4, 5],
  status: parseMonitorStatus('41 01 82 07 65 05'),
  stored: [entry('P0171', 'System too lean (Bank 1)')],
  pending: [],
  permanent: [entry('P0171', 'System too lean (Bank 1)')],
  freeze: { code: 'P0171', rpm: 2144, coolantC: 88, speedKmh: 54, loadPct: 40, shortTrimPct: 9.4, longTrimPct: -12 },
  live: [
    { pid: 0x05, label: 'Engine temperature', standard: 'Engine coolant temperature', unit: '°C', value: 88 },
    { pid: 0x07, label: 'Fuel mixture correction (learned)', standard: 'Long-term fuel trim, bank 1', unit: '%', value: -12 },
  ],
  responders: ['7E8', '7E9'],
  batteryVolts: 13.8,
  ...over,
});

test('uses the standard names a garage expects', () => {
  const text = buildFullReport(result(), '2016 Honda City');
  for (const t of [
    'Vehicle: 2016 Honda City',
    'VIN: WVWZZZ1KZ6W000001',
    'Calibration ID: 61A031',
    'MIL: ON',
    'MIL AND READINESS MONITORS',
    '[not complete] Catalyst',
    '[not complete] Evaporative system (EVAP)',
    'STORED DTCs (mode 03)',
    'PENDING DTCs (mode 07)',
    'PERMANENT DTCs (mode 0A)',
    'P0171',
    'FREEZE FRAME FOR P0171',
    'Long-term fuel trim: -12 %',
    'LIVE DATA (mode 01)',
    'Engine coolant temperature [PID 05]: 88 °C',
    'Long-term fuel trim, bank 1 [PID 07]: -12 %  (far from zero)',
    'Battery voltage at the OBD port: 13.8 V',
    '7E8  Engine control unit (ECU)',
    '7E9  Transmission control unit (TCU)',
    NOT_CHECKED_STANDARD,
  ]) {
    expect(text).toContain(t);
  }
});

test('leaves the plain-words labels to the screen', () => {
  const text = buildFullReport(result(), null);
  for (const t of ['Exhaust cleaner', 'Fuel mixture correction', 'Car computer', 'health tests', 'Problems the car has saved']) expect(text).not.toContain(t);
});

test('says None for empty lists', () => {
  const text = buildFullReport(result(), null);
  expect(text).toMatch(/PENDING DTCs \(mode 07\)\n  None/);
  expect(text).not.toContain('Vehicle:');
});

test('copes with a car that gave very little', () => {
  const text = buildFullReport(result({ vin: null, calibrationId: null, status: null, stored: [], permanent: [], freeze: null, live: [], responders: [], batteryVolts: null }), null);
  expect(text).toContain('The car did not report readiness monitors.');
  expect(text).toContain('None reported');
  expect(text).toContain('Unknown');
  expect(text).not.toContain('VIN:');
});
