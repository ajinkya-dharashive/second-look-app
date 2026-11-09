import { decodeVin, decodeYear, expectedCheckDigit, normalizeMake } from './vinDecode';
import wmi from './wmi.json';

const NOW = new Date('2026-11-10T00:00:00Z');

describe('decodeVin', () => {
  test('North American VIN with a valid check digit', () => {
    // Widely used public example VIN (Honda Accord).
    expect(decodeVin('1HGCM82633A004352', NOW)).toMatchObject({
      vin: '1HGCM82633A004352',
      valid: true,
      check: 'ok',
      year: 2003,
      make: 'Honda',
      country: 'United States',
      source: 'offline',
    });
  });

  test('Indian maker: make and country come from the WMI, a failed check digit is unverified not invalid', () => {
    // Real Maruti WMI (MA3); the rest is made up for the test.
    const r = decodeVin('MA3FJEB1SK1123456', NOW)!;
    expect(r).toMatchObject({ valid: true, make: 'Maruti Suzuki', country: 'India', check: 'unverified', year: 2019 });
  });

  test.each([
    ['MAT', 'Tata'],
    ['MA1', 'Mahindra'],
    ['MAL', 'Hyundai'],
    ['MAK', 'Honda'],
    ['MBJ', 'Toyota'],
    ['MZB', 'Kia'],
    ['MEX', 'Skoda'],
    ['MEE', 'Renault'],
    ['MDH', 'Nissan'],
    ['MAJ', 'Ford'],
  ])('Indian WMI %s is %s', (wmiCode, make) => {
    const r = decodeVin(`${wmiCode}FJEB1SK1123456`, NOW)!;
    expect(r.make).toBe(make);
    expect(r.country).toBe('India');
  });

  test('a bad check digit on a North American VIN is unverified, still valid', () => {
    expect(decodeVin('1HGCM82638A004352', NOW)).toMatchObject({ valid: true, check: 'unverified' });
  });

  test('I, O and Q make it invalid', () => {
    for (const bad of ['1HGCM82633A00435I', '1HGCM82633A00435O', 'Q1GCM82633A004352']) {
      expect(decodeVin(bad, NOW)).toMatchObject({ valid: false, check: 'invalid', year: null, make: null });
    }
  });

  test('wrong length is invalid and says how long it is', () => {
    expect(decodeVin('1HGCM8263', NOW)).toMatchObject({ valid: false });
    expect(decodeVin('1HGCM8263', NOW)!.problem).toContain('9');
    expect(decodeVin('1HGCM82633A0043521', NOW)!.valid).toBe(false);
  });

  test('lower case, spaces and dashes are accepted', () => {
    expect(decodeVin(' 1hgcm 8263-3a004352 ', NOW)).toMatchObject({ vin: '1HGCM82633A004352', valid: true, check: 'ok' });
  });

  test('nothing to decode gives null', () => {
    expect(decodeVin(null)).toBeNull();
    expect(decodeVin('')).toBeNull();
    expect(decodeVin('   ')).toBeNull();
  });

  test('unknown WMI keeps the country from the first characters', () => {
    expect(decodeVin('MBXFJEB1SK1123456', NOW)).toMatchObject({ make: null, country: 'India' });
    expect(decodeVin('WZZFJEB1SK1123456', NOW)).toMatchObject({ make: null, country: 'Germany' });
  });
});

describe('expectedCheckDigit', () => {
  test('digit and X cases', () => {
    expect(expectedCheckDigit('1HGCM82633A004352')).toBe('3');
    expect(expectedCheckDigit('1M8GDM9AXKP042788')).toBe('X');
  });
});

describe('decodeYear', () => {
  test('North America: a letter at position 7 means 2010 or later, a digit means the 1980s to 2000s', () => {
    expect(decodeYear('1M8GDM9AXKP042788', NOW)).toBe(1989); // position 7 is 9, year code K
    expect(decodeYear('1M8GDMAAXKP042788', NOW)).toBe(2019); // position 7 is A, year code K
  });

  test('elsewhere it is ambiguous: take the latest year that is not in the future', () => {
    expect(decodeYear('MA3FJEB1SK1123456', NOW)).toBe(2019);
    // Code T is 1996 or 2026; 2026 is not in the future in Nov 2026.
    expect(decodeYear('MA3FJEB1ST1123456', NOW)).toBe(2026);
    // Code A is 1980 or 2010 (2040 is not a code).
    expect(decodeYear('MA3FJEB1SA1123456', NOW)).toBe(2010);
  });

  test('next model year is allowed, two years ahead is not', () => {
    expect(decodeYear('MA3FJEB1SV1123456', NOW)).toBe(2027); // V = 1997 or 2027
    expect(decodeYear('MA3FJEB1SW1123456', NOW)).toBe(1998); // W = 1998 or 2028
  });

  test('digits and the cycle edge', () => {
    expect(decodeYear('MA3FJEB1S11123456', NOW)).toBe(2001);
    expect(decodeYear('MA3FJEB1S91123456', NOW)).toBe(2009);
    expect(decodeYear('MA3FJEB1SY1123456', NOW)).toBe(2000);
  });

  test('letters that are not year codes give null', () => {
    expect(decodeYear('MA3FJEB1SU1123456', NOW)).toBeNull();
    expect(decodeYear('MA3FJEB1SZ1123456', NOW)).toBeNull();
    expect(decodeYear('MA3FJEB1S01123456', NOW)).toBeNull();
  });
});

describe('wmi.json', () => {
  test('every row is a [make, country] pair under a 3-character key', () => {
    for (const [k, v] of Object.entries((wmi as { makes: Record<string, string[]> }).makes)) {
      expect(k).toMatch(/^[A-HJ-NPR-Z0-9]{3}$/);
      expect(v).toHaveLength(2);
      expect(v.every((s) => s.length > 0)).toBe(true);
    }
  });
});

describe('normalizeMake', () => {
  test('title case with acronyms kept', () => {
    expect(normalizeMake('MARUTI SUZUKI')).toBe('Maruti Suzuki');
    expect(normalizeMake(' bmw ')).toBe('BMW');
    expect(normalizeMake('HONDA')).toBe('Honda');
    expect(normalizeMake('mg')).toBe('MG');
    expect(normalizeMake('')).toBe('');
  });
});
