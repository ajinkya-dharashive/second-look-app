import { FAQ, LICENCES, PRIVACY, supportMailto } from './content';

test('every question, answer and privacy line has words', () => {
  for (const f of FAQ) {
    expect(f.question.trim().length).toBeGreaterThan(5);
    expect(f.answer.trim().length).toBeGreaterThan(20);
  }
  for (const s of PRIVACY) {
    expect(s.heading).not.toBe('');
    expect(s.lines.length).toBeGreaterThan(0);
  }
  for (const l of LICENCES) expect(Object.values(l).every((v) => v.trim() !== '')).toBe(true);
});

test('questions are not repeated', () => {
  const q = FAQ.map((f) => f.question);
  expect(new Set(q).size).toBe(q.length);
});

describe('supportMailto', () => {
  test('is null until an address is set', () => {
    expect(supportMailto('', '1.0.0', 'ios 18')).toBeNull();
    expect(supportMailto('  ', '1.0.0', 'ios 18')).toBeNull();
  });
  test('adds the version and phone, encoded', () => {
    const url = supportMailto('help@example.com', '1.0.0', 'android 15 · OnePlus IV2201')!;
    expect(url.startsWith('mailto:help@example.com?subject=')).toBe(true);
    expect(decodeURIComponent(url)).toContain('Second Look 1.0.0');
    expect(decodeURIComponent(url)).toContain('android 15 · OnePlus IV2201');
  });
});
