import type { DtcEntry } from '../../dtc/dtcDatabase';
import { buildFullReport } from '../../obd/fullReport';
import type { FullCheckResult } from '../../obd/fullScan';
import { verdictSections } from './verdict';

const base = (over: Partial<FullCheckResult> = {}): FullCheckResult => ({
  timestamp: Date.UTC(2026, 10, 8),
  vin: null,
  calibrationId: null,
  supported: [],
  status: null,
  stored: [],
  pending: [],
  permanent: [],
  freeze: null,
  live: [],
  responders: [],
  batteryVolts: null,
  ...over,
});
const stored: DtcEntry[] = [{ code: 'P0300', short_description: 'Random misfire', explanation: 'x', likely_causes: [], urgency: 'Critical', category: 'Engine' }];

test('prints headline, score and findings with standard names', () => {
  const lines = verdictSections[0].text(base({ stored: [...stored] }), { vehicle: null, now: new Date(0) });
  const text = lines.join('\n');
  expect(text).toContain('SUMMARY');
  expect(text).toContain('Stop driving if you can');
  expect(text).toContain('Health score');
  expect(text).toContain('[STOP] P0300: Random misfire (P0300)');
});

test('comes first in the shared report, before the header', () => {
  const text = buildFullReport(base({ stored: [...stored] }), null, new Date(0));
  expect(text.indexOf('SUMMARY')).toBe(0);
  expect(text.indexOf('SUMMARY')).toBeLessThan(text.indexOf('Second Look: full OBD-II check'));
  expect(text).toContain('STORED DTCs (mode 03)');
});

test('a clean car still gets a summary', () => {
  expect(verdictSections[0].order).toBeLessThan(100);
  expect(verdictSections[0].text(base(), { vehicle: null, now: new Date(0) }).join('\n')).toContain('Nothing worrying was found');
});
