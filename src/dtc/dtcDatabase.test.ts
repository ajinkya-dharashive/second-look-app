import { allEntries, lookupDtc, URGENCIES } from './dtcDatabase';

describe('dtc database', () => {
  const entries = allEntries();

  test('has no duplicate codes', () => {
    expect(new Set(entries.map((e) => e.code)).size).toBe(entries.length);
  });

  test.each(entries.map((e) => [e.code, e] as const))('%s is well formed', (_code, e) => {
    expect(e.code).toMatch(/^P0[0-9A-F]{3}$/);
    expect(URGENCIES).toContain(e.urgency);
    expect(e.short_description.length).toBeGreaterThan(0);
    expect(e.explanation.length).toBeGreaterThan(0);
    expect(e.category.length).toBeGreaterThan(0);
    expect(Array.isArray(e.likely_causes)).toBe(true);
  });

  test('looks up a known code', () => {
    expect(lookupDtc('P0300').urgency).toBe('Critical');
    expect(lookupDtc('p0420').urgency).toBe('Low');
  });

  test('falls back for an unmapped code instead of failing', () => {
    const e = lookupDtc('P1234');
    expect(e.code).toBe('P1234');
    expect(e.short_description).toBe('Unrecognized code');
  });

  test('simulator codes all resolve to real entries', () => {
    for (const c of ['P0171', 'P0300', 'P0420', 'P0442', 'P0133', 'P0606']) {
      expect(lookupDtc(c).short_description).not.toBe('Unrecognized code');
    }
  });
});
