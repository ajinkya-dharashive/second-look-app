import { deriveGuidance, isGeneralGuidance, withDerivedGuidance } from './derive';
import type { DtcEntry } from './dtcDatabase';

const imported = (short_description: string): DtcEntry => ({
  code: 'P2999', short_description, explanation: 'x', likely_causes: [], urgency: 'Moderate', category: 'Powertrain', source: 'imported', estimated: true, reviewed: false, plain: true,
});

describe('derived guidance for imported codes', () => {
  test('gives a generic step and sends the owner to a workshop', () => {
    const e = withDerivedGuidance(imported('Oxygen sensor circuit slow response (Bank 3)'));
    expect(e.fix_steps?.[0]).toBe('Get the oxygen sensor circuit checked.');
    expect(e.diy).toBe('professional');
    expect(e.cost_inr).toBeUndefined();
    expect(e.do_not_drive).toBeUndefined();
    expect(isGeneralGuidance(e)).toBe(true);
  });

  test('says nothing when the area is not clear', () => {
    const e = withDerivedGuidance(imported('Reserved by the standard'));
    expect(e.fix_steps).toBeUndefined();
    expect(isGeneralGuidance(e)).toBe(false);
    expect(deriveGuidance(e)).toBeNull();
  });

  test('never touches hand-written entries', () => {
    const e = { ...imported('Oxygen sensor circuit'), source: 'curated' as const };
    expect(withDerivedGuidance(e)).toBe(e);
    expect(isGeneralGuidance({ ...e, fix_steps: ['a'] })).toBe(false);
  });

  test('keeps steps an imported entry already has', () => {
    const e = { ...imported('Oxygen sensor circuit'), fix_steps: ['Own step.'] };
    expect(withDerivedGuidance(e)).toBe(e);
  });
});
