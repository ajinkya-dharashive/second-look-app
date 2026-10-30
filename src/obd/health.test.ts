import { DtcEntry } from '../dtc/dtcDatabase';
import { bySeverity, healthScore, verdict } from './health';

const entry = (code: string, urgency: DtcEntry['urgency']): DtcEntry => ({
  code,
  short_description: code,
  explanation: '',
  likely_causes: [],
  urgency,
  category: 'x',
});

describe('healthScore', () => {
  test('no codes is 100', () => expect(healthScore([])).toBe(100));
  test('subtracts by urgency', () => {
    expect(healthScore([entry('A', 'Low'), entry('B', 'Low'), entry('C', 'Informational')])).toBe(91);
  });
  test('a code that needs care keeps the score at 80 or below', () => {
    expect(healthScore([entry('A', 'Moderate')])).toBe(80);
    expect(healthScore([entry('A', 'Moderate'), entry('B', 'Low')])).toBe(80);
    expect(healthScore([entry('A', 'Moderate'), entry('B', 'Moderate'), entry('C', 'Moderate')])).toBe(70);
  });
  test('a critical code keeps the score at 40 or below', () => {
    expect(healthScore([entry('A', 'Critical')])).toBe(40);
    expect(healthScore([entry('A', 'Critical'), entry('B', 'Critical'), entry('C', 'Moderate')])).toBe(40);
    expect(healthScore([entry('A', 'Critical'), entry('B', 'Critical'), entry('C', 'Critical')])).toBe(25);
  });
  test('never goes below 0', () => {
    expect(healthScore([1, 2, 3, 4, 5].map((n) => entry(`C${n}`, 'Critical')))).toBe(0);
  });
});

describe('verdict', () => {
  test('no codes is safe to drive', () => {
    expect(verdict([])).toMatchObject({ level: 'ok', worst: null, headline: 'Safe to drive' });
  });
  test('only minor codes are still ok', () => {
    expect(verdict([entry('A', 'Low'), entry('B', 'Informational')])).toMatchObject({ level: 'ok', worst: 'Low' });
  });
  test('a moderate code means drive carefully', () => {
    expect(verdict([entry('A', 'Low'), entry('B', 'Moderate')])).toMatchObject({ level: 'careful', worst: 'Moderate' });
  });
  test('any critical code means stop', () => {
    expect(verdict([entry('A', 'Moderate'), entry('B', 'Critical')])).toMatchObject({ level: 'stop', worst: 'Critical' });
  });
  test('says it is an estimate when codes were found', () => {
    expect(verdict([entry('A', 'Low')]).advice).toContain('estimate');
  });
  test('the score never looks healthier than the verdict', () => {
    const cases = [[], [entry('A', 'Low')], [entry('A', 'Moderate')], [entry('A', 'Critical')]];
    const cap = { ok: 100, careful: 80, stop: 40 };
    for (const codes of cases) expect(healthScore(codes)).toBeLessThanOrEqual(cap[verdict(codes).level]);
  });
});

describe('bySeverity', () => {
  test('orders most urgent first without mutating the input', () => {
    const input = [entry('L', 'Low'), entry('C', 'Critical'), entry('M', 'Moderate')];
    expect(bySeverity(input).map((e) => e.code)).toEqual(['C', 'M', 'L']);
    expect(input.map((e) => e.code)).toEqual(['L', 'C', 'M']);
  });
});
