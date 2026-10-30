import { cleanDescription, estimateUrgency, mapObdex, ObdexEntry } from './importMap';

const entry = (over: Partial<ObdexEntry> = {}): ObdexEntry => ({
  code: 'p0420',
  category: 'powertrain',
  title: { en: 'Catalyst System Efficiency Below Threshold Bank 1' },
  description: { en: 'The ECM checks the catalyst. It sets the MIL when the catalyst is weak. A third sentence follows here.' },
  common_causes: [
    { likelihood: 'low', label: { en: 'Exhaust leak' } },
    { likelihood: 'high', label: { en: 'Catalyst aged' } },
    { likelihood: 'medium', label: { en: 'Rear O2 sensor slow' } },
  ],
  flags: { mil: true, emissions_relevant: true },
  ...over,
});

describe('estimateUrgency', () => {
  test('misfires and loss of oil pressure are critical', () => {
    expect(estimateUrgency('Cylinder 3 Misfire Detected')).toBe('Critical');
    expect(estimateUrgency('Engine Oil Pressure Too Low')).toBe('Critical');
    expect(estimateUrgency('Brake System Pressure Loss')).toBe('Critical');
  });
  test('parts that keep the engine running count as critical, sensors included', () => {
    expect(estimateUrgency('Engine Oil Pressure Sensor Circuit')).toBe('Critical');
    expect(estimateUrgency('Crankshaft Position Sensor A Circuit')).toBe('Critical');
    expect(estimateUrgency('Injector Circuit Cylinder 2')).toBe('Critical');
    expect(estimateUrgency('Incorrect Gear Ratio')).toBe('Critical');
    expect(estimateUrgency('Gear 1 Incorrect Ratio')).toBe('Critical');
    expect(estimateUrgency('Fan 1 Control Circuit')).toBe('Critical');
  });
  test('emissions-only faults are low, but not when the car may limp', () => {
    expect(estimateUrgency('Evaporative Emission System Small Leak', { emissions_relevant: true })).toBe('Low');
    expect(estimateUrgency('Evaporative Emission System Small Leak', { emissions_relevant: true, limp_mode_possible: true })).toBe('Moderate');
  });
  test('anything unclear is moderate, never low', () => {
    expect(estimateUrgency('Some Unfamiliar Module Fault')).toBe('Moderate');
    expect(estimateUrgency('Some Unfamiliar Module Fault', { emissions_relevant: true })).toBe('Moderate');
  });
  test('the description can mark a safety problem the title does not name', () => {
    expect(estimateUrgency('Left Side Deployment Control', {}, 'A fault in this airbag deployment circuit. Safety-critical.')).toBe('Critical');
    expect(estimateUrgency('Lost Communication with Engine Module', {}, 'The engine will not start while the message is missing.')).toBe('Critical');
  });
  test('reserved codes are informational', () => {
    expect(estimateUrgency('Reserved by Document')).toBe('Informational');
  });
});

describe('mapObdex', () => {
  const row = mapObdex(entry({ reviewed: '2026-10-09' }));
  test('puts plain words into the user-facing text', () => {
    expect(row.explanation).toContain('engine computer');
    expect(row.explanation).toContain('check engine light');
    expect(row.explanation).not.toMatch(/\bECM\b|\bMIL\b/);
  });
  test('keeps the explanation short', () => {
    expect(row.explanation).toBe('The engine computer checks the catalyst. It sets the check engine light when the catalyst is weak. A third sentence follows here.');
    const long = mapObdex(entry({ description: { en: 'One. '.repeat(200) } }));
    expect(long.explanation.length).toBeLessThanOrEqual(320);
  });
  test('orders causes most likely first and plain-words them', () => {
    expect(row.likely_causes).toEqual(['Catalyst aged', 'Rear oxygen sensor slow', 'Exhaust leak']);
  });
  test('marks the row as imported with an estimated rating', () => {
    expect(row.code).toBe('P0420');
    expect(row.category).toBe('Powertrain');
    expect(row).toMatchObject({ source: 'imported', estimated: 1, reviewed: 1, plain: 1, urgency: 'Low' });
  });
  test('flags wording that still has unexplained abbreviations', () => {
    expect(mapObdex(entry({ description: { en: 'The IMRC actuator is stuck.' } })).plain).toBe(0);
  });
  test('an entry nobody reviewed is marked that way', () => {
    expect(mapObdex(entry()).reviewed).toBe(0);
  });
  test('caps the number of causes', () => {
    const many = Array.from({ length: 9 }, (_, i) => ({ likelihood: 'high', label: { en: `Cause ${i}` } }));
    expect(mapObdex(entry({ common_causes: many })).likely_causes).toHaveLength(4);
  });
});

describe('cleanDescription', () => {
  test('drops the repeated title and the empty boilerplate sentence', () => {
    expect(cleanDescription('Ride Height Sensor', 'Ride Height Sensor: the control module has detected this fault condition. Without it the car cannot self-level.')).toBe('Without it the car cannot self-level.');
  });
  test('boilerplate with nothing after it becomes an honest plain sentence', () => {
    expect(cleanDescription('Some Part', 'Some Part: the control module has detected this fault condition.')).toContain('no more details');
  });
  test('a title prefix alone is removed and the sentence capitalised', () => {
    expect(cleanDescription('Deployment Control', 'Deployment Control: the restraints module saw a fault.')).toBe('The restraints module saw a fault.');
  });
  test('ordinary descriptions are left alone', () => {
    expect(cleanDescription('Any', 'The engine computer checks the catalyst.')).toBe('The engine computer checks the catalyst.');
  });
});
