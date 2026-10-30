import { SCAN_STEPS, stepInfo, stepState } from './scanSteps';

describe('stepState', () => {
  test('steps before the current one are done, after it waiting', () => {
    expect(SCAN_STEPS.map((s) => stepState(s.id, 'codes'))).toEqual(['done', 'done', 'current', 'waiting']);
  });
  test('before any step reports, the first is current', () => {
    expect(SCAN_STEPS.map((s) => stepState(s.id, ''))).toEqual(['current', 'waiting', 'waiting', 'waiting']);
  });
  test('the last step leaves the rest done', () => {
    expect(SCAN_STEPS.map((s) => stepState(s.id, 'live'))).toEqual(['done', 'done', 'done', 'current']);
  });
});

describe('wording', () => {
  test('every step has a heading and a one-sentence explanation', () => {
    for (const s of SCAN_STEPS) {
      expect(s.title.length).toBeGreaterThan(0);
      expect(s.detail.endsWith('.')).toBe(true);
    }
  });
  test('no technical shorthand reaches the screen', () => {
    const text = SCAN_STEPS.map((s) => `${s.title} ${s.detail}`).join(' ');
    for (const word of ['OBD', 'ELM', 'DTC', 'PID', 'ECU', 'ECM', 'CAN', 'Mode', 'BLE', 'adapter']) {
      expect(text).not.toContain(word);
    }
  });
  test('an unknown step falls back to the first', () => {
    expect(stepInfo('')).toBe(SCAN_STEPS[0]);
  });
});
