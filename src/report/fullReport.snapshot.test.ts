import type { FullCheckResult } from '../obd/fullScan';
import { coreSections } from './sections/core';
import fixture from './__fixtures__/fullReport.fixture.json';

// The fixture was captured from buildFullReport before it became registry-driven. It must never change by accident.
const fx = fixture as Record<string, unknown>;
const now = new Date(Date.UTC(2026, 10, 8, 10, 0, 0));
// Sections added by later plans (verdict, VIN, Mode 06, ...) change the full report on purpose, and each has its own
// test. This one pins the core sections only, joined the same way buildFullReport joins them.
const core = (r: FullCheckResult, vehicle: string | null) =>
  coreSections
    .map((s) => s.text(r, { vehicle, now }))
    .filter((lines) => lines.length > 0)
    .map((lines) => lines.join('\n'))
    .join('\n\n');
const expected = (key: string) => (fx[key] as string).split('{{DATE}}').join(now.toLocaleString());

describe.each(['twoCodes', 'noCodes'])('report text for the simulator (%s) is unchanged', (sc) => {
  const r = fx[`${sc}-json`] as FullCheckResult;
  test('with a vehicle name', () => {
    expect(core(r, '2016 Honda City')).toBe(expected(`${sc}-v`));
  });
  test('without a vehicle name', () => {
    expect(core(r, null)).toBe(expected(`${sc}-n`));
  });
});
