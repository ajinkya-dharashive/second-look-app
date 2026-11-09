import { vinSections } from './vin';
import { buildFullReport } from '../../obd/fullReport';
import type { FullCheckResult } from '../../obd/fullScan';

const base = { vin: '1HGCM82633A004352' } as unknown as FullCheckResult;
const ctx = { vehicle: null, now: new Date('2026-11-10T00:00:00Z') };

describe('vin report section', () => {
  test('prints year, make and country, labelled unverified', () => {
    const lines = vinSections[0].text(base, ctx);
    expect(lines[0]).toBe('VEHICLE (decoded from VIN, unverified)');
    expect(lines).toContain('  Year: 2003');
    expect(lines).toContain('  Make: Honda');
    expect(lines).toContain('  Country of manufacture: United States');
  });

  test('skipped without a VIN or with an invalid one', () => {
    expect(vinSections[0].text({ vin: null } as unknown as FullCheckResult, ctx)).toEqual([]);
    expect(vinSections[0].text({ vin: 'ABC' } as unknown as FullCheckResult, ctx)).toEqual([]);
  });

  test('sits between the header and the readiness section of the full report', () => {
    const r = { ...base, stored: [], pending: [], permanent: [], live: [], responders: [], status: null, freeze: null, batteryVolts: null, calibrationId: null, timestamp: 0 } as unknown as FullCheckResult;
    const text = buildFullReport(r, null, ctx.now);
    expect(text.indexOf('VIN: 1HGCM82633A004352')).toBeLessThan(text.indexOf('VEHICLE (decoded'));
    expect(text.indexOf('VEHICLE (decoded')).toBeLessThan(text.indexOf('MIL AND READINESS'));
  });
});
