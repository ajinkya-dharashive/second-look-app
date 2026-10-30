import { batteryVerdict, EMPTY_READINGS } from './battery';

const r = (over: Partial<typeof EMPTY_READINGS>) => ({ ...EMPTY_READINGS, ...over });

describe('batteryVerdict', () => {
  test('nothing measured gives no verdict', () => expect(batteryVerdict(EMPTY_READINGS)).toBeNull());

  test('healthy battery and charging', () => {
    const v = batteryVerdict(r({ off: 12.6, idle: 14.1, revved: 14.3 }))!;
    expect(v.level).toBe('ok');
    expect(v.advice).toHaveLength(2);
  });

  test('rest voltage bands', () => {
    expect(batteryVerdict(r({ off: 12.4, idle: 14 }))!.level).toBe('ok');
    expect(batteryVerdict(r({ off: 12.2, idle: 14 }))!.level).toBe('watch');
    expect(batteryVerdict(r({ off: 11.8, idle: 14 }))!.level).toBe('problem');
  });

  test('charging bands use the better of idle and revved', () => {
    expect(batteryVerdict(r({ idle: 13.2, revved: 14.2 }))!.level).toBe('ok');
    expect(batteryVerdict(r({ idle: 13.1 }))!.level).toBe('watch');
    expect(batteryVerdict(r({ idle: 12.5, revved: 12.6 }))!.level).toBe('problem');
    expect(batteryVerdict(r({ idle: 15.6 }))!.level).toBe('problem');
  });

  test('the worst part wins', () => {
    expect(batteryVerdict(r({ off: 12.7, idle: 12.6 }))!.level).toBe('problem');
    expect(batteryVerdict(r({ off: 12.1, idle: 14.2 }))!.level).toBe('watch');
  });

  test('asks for the missing reading', () => {
    expect(batteryVerdict(r({ off: 12.6 }))!.advice.at(-1)).toMatch(/engine running/);
    expect(batteryVerdict(r({ idle: 14.2 }))!.advice.at(-1)).toMatch(/engine off/);
  });
});
