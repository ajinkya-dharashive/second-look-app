import { curatedEntries, URGENCIES } from './dtcDatabase';

// Quality gate for the hand-written fix data. The rupee ranges are a rough guide for a workshop bill
// including parts, not a quote, and the app says so wherever it shows them.
const entries = curatedEntries();

describe('curated fix data', () => {
  test('every entry has a do-not-drive decision', () => {
    expect(entries.filter((e) => typeof e.do_not_drive !== 'boolean').map((e) => e.code)).toEqual([]);
  });

  test('every Critical entry has an explicit decision', () => {
    for (const e of entries.filter((x) => x.urgency === 'Critical')) expect(typeof e.do_not_drive).toBe('boolean');
  });

  test('fix steps are real sentences, 2 to 5 of them', () => {
    for (const e of entries.filter((x) => x.fix_steps)) {
      const steps = e.fix_steps!;
      expect([e.code, steps.length >= 2 && steps.length <= 5]).toEqual([e.code, true]);
      for (const s of steps) expect(s.trim().length).toBeGreaterThan(8);
    }
  });

  test('every entry has a DIY level', () => {
    for (const e of entries) expect(['easy', 'moderate', 'hard', 'professional']).toContain(e.diy);
  });

  test('cost ranges are sane', () => {
    for (const e of entries.filter((x) => x.cost_inr)) {
      const { low, high } = e.cost_inr!;
      expect([e.code, low >= 0 && high >= 0 && low <= high]).toEqual([e.code, true]);
    }
  });

  test('the common codes all have fix steps', () => {
    const common = ['P0300', 'P0301', 'P0302', 'P0303', 'P0304', 'P0305', 'P0306', 'P0171', 'P0174', 'P0172', 'P0175', 'P0420', 'P0430', 'P0440', 'P0441', 'P0442', 'P0443', 'P0444', 'P0445', 'P0446', 'P0447', 'P0448', 'P0449', 'P0450', 'P0451', 'P0452', 'P0453', 'P0455', 'P0456', 'P0457', 'P0113', 'P0112', 'P0335', 'P0340', 'P0101', 'P0102', 'P0103', 'P0130', 'P0131', 'P0132', 'P0133', 'P0134', 'P0135', 'P0136', 'P0137', 'P0138', 'P0139', 'P0141', 'P0500', 'P0562', 'P0563', 'P0217', 'P0115', 'P0116', 'P0117', 'P0118', 'P0125', 'P0128', 'P0401', 'P0299'];
    const have = new Map(entries.map((e) => [e.code, e]));
    expect(common.filter((c) => !have.get(c)?.fix_steps?.length)).toEqual([]);
  });

  test('Low and Informational codes are never marked do-not-drive', () => {
    for (const e of entries) {
      expect(URGENCIES).toContain(e.urgency);
      if (e.urgency === 'Informational' || e.urgency === 'Low') expect([e.code, e.do_not_drive]).toEqual([e.code, false]);
    }
  });
});
