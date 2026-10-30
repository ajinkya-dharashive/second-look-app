jest.mock('@react-native-async-storage/async-storage', () => ({}));

import { DASHBOARD_LIGHTS, filterLights } from './dashboard/dashboardLights';
import { curatedEntries } from './dtc/dtcDatabase';
import { filterCodes } from './dtc/search';
import { EMPTY_PROFILE, firstName, initials, isValidEmail } from './storage/profileStore';

describe('filterCodes', () => {
  const all = curatedEntries();

  test('no query returns everything, sorted by code', () => {
    const r = filterCodes(all, '');
    expect(r).toHaveLength(all.length);
    expect(r.map((e) => e.code)).toEqual([...r.map((e) => e.code)].sort());
  });

  test('matches an exact or partial code, case-insensitively', () => {
    expect(filterCodes(all, 'p0300').map((e) => e.code)).toContain('P0300');
    expect(filterCodes(all, 'P0300').map((e) => e.code)).toEqual(expect.arrayContaining(['P0300']));
    expect(filterCodes(all, '0171').map((e) => e.code)).toContain('P0171');
  });

  test('matches description and causes', () => {
    expect(filterCodes(all, 'misfire').length).toBeGreaterThan(3);
    expect(filterCodes(all, 'spark plug').map((e) => e.code)).toContain('P0301');
  });

  test('urgency filter narrows the list', () => {
    const critical = filterCodes(all, '', 'Critical');
    expect(critical.length).toBeGreaterThan(0);
    expect(critical.every((e) => e.urgency === 'Critical')).toBe(true);
  });

  test('no match returns an empty list', () => expect(filterCodes(all, 'zzzzzz')).toEqual([]));
});

describe('dashboard lights', () => {
  test('ids are unique and every entry is filled in', () => {
    expect(new Set(DASHBOARD_LIGHTS.map((l) => l.id)).size).toBe(DASHBOARD_LIGHTS.length);
    for (const l of DASHBOARD_LIGHTS) {
      expect(l.name && l.meaning && l.action).toBeTruthy();
    }
  });

  test('search by name or meaning', () => {
    expect(filterLights(DASHBOARD_LIGHTS, 'oil').map((l) => l.id)).toContain('oil-pressure');
    expect(filterLights(DASHBOARD_LIGHTS, 'overheating').map((l) => l.id)).toContain('coolant-temp');
    expect(filterLights(DASHBOARD_LIGHTS, '')).toHaveLength(DASHBOARD_LIGHTS.length);
  });
});

describe('profile helpers', () => {
  test('firstName and initials', () => {
    const p = { ...EMPTY_PROFILE, name: 'Ajinkya Dharashive' };
    expect(firstName(p)).toBe('Ajinkya');
    expect(initials(p)).toBe('AD');
    expect(initials({ ...EMPTY_PROFILE, name: 'Prince' })).toBe('P');
    expect(initials(EMPTY_PROFILE)).toBe('?');
    expect(firstName(EMPTY_PROFILE)).toBe('');
  });

  test('email validation allows empty', () => {
    expect(isValidEmail('')).toBe(true);
    expect(isValidEmail('a@b.co')).toBe(true);
    expect(isValidEmail('nope')).toBe(false);
    expect(isValidEmail('a b@c.d')).toBe(false);
  });
});
