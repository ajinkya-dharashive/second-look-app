import { buildScanText } from './scanReport';
import type { ScanResult } from './scanner';

const entry = { code: 'P0171', short_description: 'System too lean', explanation: '', likely_causes: [], urgency: 'Moderate', category: 'Fuel' } as ScanResult['codes'][number];

test('lists codes with urgency and the live readings', () => {
  const text = buildScanText({ timestamp: 0, vehicle: 'Swift', codes: [entry], live: { rpm: 800, coolantC: 90, speedKmh: 0 } } as ScanResult);
  expect(text).toContain('Vehicle: Swift');
  expect(text).toContain('P0171  System too lean  [Moderate]');
  expect(text).toContain('Engine speed: 800 rpm');
  expect(text).not.toContain('PENDING');
});

test('says none when there are no codes', () => {
  const text = buildScanText({ timestamp: 0, codes: [], pending: [], live: {} } as unknown as ScanResult);
  expect(text).toContain('FAULT CODES (0)\nnone');
  expect(text).toContain('PENDING CODES (0)');
});
