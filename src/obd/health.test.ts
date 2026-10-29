import { DtcEntry } from '../dtc/dtcDatabase';
import { bySeverity, healthScore } from './health';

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
    expect(healthScore([entry('A', 'Moderate'), entry('B', 'Low')])).toBe(86);
  });
  test('never goes below 0', () => {
    expect(healthScore([1, 2, 3, 4, 5].map((n) => entry(`C${n}`, 'Critical')))).toBe(0);
  });
});

describe('bySeverity', () => {
  test('orders most urgent first without mutating the input', () => {
    const input = [entry('L', 'Low'), entry('C', 'Critical'), entry('M', 'Moderate')];
    expect(bySeverity(input).map((e) => e.code)).toEqual(['C', 'M', 'L']);
    expect(input.map((e) => e.code)).toEqual(['L', 'C', 'M']);
  });
});
