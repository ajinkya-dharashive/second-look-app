import wmi from './wmi.json';
import type { VinInfo } from './vinTypes';

/** What decodeVin returns: a VinInfo plus how far the check digit could be trusted. */
export type VinDecoded = VinInfo & {
  /** 'ok' = the check digit adds up. 'unverified' = it does not, which is normal for cars made outside North America. 'invalid' = the VIN is not a VIN at all. */
  check: 'ok' | 'unverified' | 'invalid';
  /** Why the VIN is invalid, in plain words. Absent when valid. */
  problem?: string;
};

interface WmiTable {
  makes: Record<string, [string, string]>;
  countryByPrefix: Record<string, string>;
  countryByFirst: Record<string, string>;
}
const TABLE = wmi as unknown as WmiTable;

/** Upper-cases and drops spaces and dashes, so pasted or typed VINs compare cleanly. */
export function normalizeVin(raw: string): string {
  return raw.toUpperCase().replace(/[\s-]/g, '');
}

const LETTER_VALUE: Record<string, number> = {
  A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8,
  J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9,
  S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9,
};
const WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];

/** The check digit a VIN should have at position 9 (ISO 3779 / US rule), or null if it has a bad character. */
export function expectedCheckDigit(vin: string): string | null {
  let sum = 0;
  for (let i = 0; i < 17; i++) {
    const c = vin[i];
    const v = c >= '0' && c <= '9' ? Number(c) : LETTER_VALUE[c];
    if (v === undefined) return null;
    sum += v * WEIGHTS[i];
  }
  const r = sum % 11;
  return r === 10 ? 'X' : String(r);
}

const YEAR_CODES = 'ABCDEFGHJKLMNPRSTVWXY123456789';

/**
 * Model year from position 10. The code repeats every 30 years (K is 1989 or 2019). North American cars say which
 * with position 7 (a letter means 2010 or later). Anywhere else it is ambiguous, so we take the latest year that
 * is not in the future (next year is allowed, because a new model year goes on sale early).
 */
export function decodeYear(vin: string, now: Date = new Date()): number | null {
  const idx = YEAR_CODES.indexOf(vin[9]);
  if (idx < 0) return null;
  const old = 1980 + idx;
  const recent = old + 30;
  const northAmerica = '12345'.includes(vin[0]);
  if (northAmerica) return /[A-Z]/.test(vin[6]) ? recent : old;
  return recent <= now.getFullYear() + 1 ? recent : old;
}

function lookupMake(vin: string): { make: string | null; country: string | null } {
  const hit = TABLE.makes[vin.slice(0, 3)];
  if (hit) return { make: hit[0], country: hit[1] };
  return { make: null, country: TABLE.countryByPrefix[vin.slice(0, 2)] ?? TABLE.countryByFirst[vin[0]] ?? null };
}

/** Decodes a VIN on the device. Null for nothing to decode. Never throws. */
export function decodeVin(raw: string | null | undefined, now: Date = new Date()): VinDecoded | null {
  if (!raw || !raw.trim()) return null;
  const vin = normalizeVin(raw);
  const bad = (problem: string): VinDecoded => ({ vin, valid: false, year: null, make: null, country: null, source: 'offline', check: 'invalid', problem });
  if (vin.length !== 17) return bad(`A VIN has 17 characters. This one has ${vin.length}.`);
  if (/[IOQ]/.test(vin)) return bad('A VIN never uses the letters I, O or Q. Check for a look-alike with 1 or 0.');
  if (!/^[A-Z0-9]{17}$/.test(vin)) return bad('A VIN has only letters and digits.');
  const { make, country } = lookupMake(vin);
  return {
    vin,
    valid: true,
    year: decodeYear(vin, now),
    make,
    country,
    source: 'offline',
    check: expectedCheckDigit(vin) === vin[8] ? 'ok' : 'unverified',
  };
}

const ACRONYMS = new Set(['BMW', 'MG', 'GMC', 'BYD', 'TVS', 'DS', 'SEAT', 'KTM']);

/**
 * Tidies a make into the form the app shows and passes to lookupDtc: title case ("MARUTI SUZUKI" becomes
 * "Maruti Suzuki"), acronyms kept upper case, trimmed. The DTC text only prints the make, it never compares it.
 */
export function normalizeMake(raw: string): string {
  return raw
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (ACRONYMS.has(w.toUpperCase()) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()))
    .join(' ');
}
