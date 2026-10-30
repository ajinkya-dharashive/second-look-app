import { codeCount, curatedEntries, isMakerSpecific, lookupDtc, searchCodes, URGENCIES } from './dtcDatabase';

describe('hand-written codes', () => {
  const entries = curatedEntries();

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

  test('are marked as hand-written, rated by a person and checked', () => {
    expect(lookupDtc('P0300')).toMatchObject({ source: 'curated', estimated: false, reviewed: true, plain: true });
  });
});

describe('lookup', () => {
  test('looks up a known code, in any case', () => {
    expect(lookupDtc('P0300').urgency).toBe('Critical');
    expect(lookupDtc('p0420').urgency).toBe('Low');
  });

  test('simulator codes all resolve to real entries', () => {
    for (const c of ['P0171', 'P0300', 'P0420', 'P0442', 'P0133', 'P0606']) {
      expect(lookupDtc(c).source).not.toBe('unknown');
    }
  });

  test('searching the default list works', () => {
    const r = searchCodes('misfire');
    expect(r.total).toBeGreaterThan(0);
    expect(r.entries.every((e) => /misfire/i.test(`${e.short_description} ${e.explanation}`))).toBe(true);
    expect(codeCount()).toBe(curatedEntries().length);
  });

  test('a search can be capped, and still reports how many matched', () => {
    const r = searchCodes('', 'All', 5);
    expect(r.entries).toHaveLength(5);
    expect(r.total).toBe(curatedEntries().length);
  });
});

describe('codes we do not know', () => {
  test('a maker-specific code says so, in plain words, and names the make', () => {
    const e = lookupDtc('P1234', 'Honda');
    expect(e).toMatchObject({ source: 'unknown', short_description: 'Maker-specific code', category: 'Maker-specific' });
    expect(e.explanation).toContain('Honda owner');
    expect(e.explanation).toContain('Honda workshop');
  });
  test('without a make it still reads naturally', () => {
    const e = lookupDtc('P1234');
    expect(e.explanation).toContain("your owner's manual");
    expect(e.explanation).not.toMatch(/undefined|null/);
  });
  test('a standard code we have no details for is not called maker-specific', () => {
    const e = lookupDtc('P0FFF');
    expect(e.short_description).toBe('Code not in our list');
    expect(e.explanation).toContain('standard code');
  });
  test('which codes belong to the maker', () => {
    for (const c of ['P1000', 'B1000', 'C1234', 'U1000', 'B2000', 'C2000', 'U2000']) expect(isMakerSpecific(c)).toBe(true);
    for (const c of ['P0300', 'P2002', 'P3000', 'B0020', 'C0035', 'U0100', 'xyz']) expect(isMakerSpecific(c)).toBe(false);
  });
  test('no scary or technical words in the messages', () => {
    for (const c of ['P1234', 'P0FFF']) {
      expect(lookupDtc(c).explanation).not.toMatch(/\b(DTC|OBD|ECU|SAE|PID)\b/);
    }
  });
});
