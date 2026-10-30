import { CHECKS_PRIVACY, lastNoted, VEHICLE_CHECKS } from './checks';

describe('VEHICLE_CHECKS', () => {
  test('has e-challan, PUC and FASTag in that order', () => {
    expect(VEHICLE_CHECKS.map((c) => c.id)).toEqual(['challan', 'puc', 'fastag']);
  });
  test('official pages are https Parivahan sites', () => {
    for (const c of VEHICLE_CHECKS.filter((x) => x.url)) expect(c.url).toMatch(/^https:\/\/[a-z]+\.parivahan\.gov\.in\//);
  });
  test('FASTag has no page, because only the issuing bank knows the balance', () => {
    expect(VEHICLE_CHECKS.find((c) => c.id === 'fastag')?.url).toBeNull();
  });
  test('says the number stays on the phone', () => expect(CHECKS_PRIVACY).toContain('stays on your phone'));
});

describe('lastNoted', () => {
  test('nothing noted gives null', () => expect(lastNoted('', '02/11/2026')).toBeNull());
  test('shows the value and date', () => expect(lastNoted('₹ 450', '02/11/2026')).toBe('Last noted: ₹ 450 on 02/11/2026'));
  test('works without a date', () => expect(lastNoted('No fines', '')).toBe('Last noted: No fines'));
});
