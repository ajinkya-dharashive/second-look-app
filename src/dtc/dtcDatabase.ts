import rawCodes from './dtc_codes.json';

export type Urgency = 'Critical' | 'Moderate' | 'Low' | 'Informational';

export interface DtcEntry {
  code: string;
  short_description: string;
  explanation: string;
  likely_causes: string[];
  urgency: Urgency;
  category: string;
}

export const URGENCIES: readonly Urgency[] = ['Critical', 'Moderate', 'Low', 'Informational'];

// Loaded once at startup into an in-memory map for O(1) lookup.
const byCode = new Map<string, DtcEntry>(
  (rawCodes as DtcEntry[]).map((e) => [e.code, e]),
);

export function allEntries(): DtcEntry[] {
  return [...byCode.values()];
}

/** Never returns null: unmapped codes get a generic fallback entry. */
export function lookupDtc(code: string): DtcEntry {
  const key = code.trim().toUpperCase();
  return (
    byCode.get(key) ?? {
      code: key,
      short_description: 'Unrecognized code',
      explanation:
        'This code is not in the built-in list. It may be manufacturer-specific. Check your vehicle manufacturer documentation.',
      likely_causes: [],
      urgency: 'Moderate',
      category: 'Unknown',
    }
  );
}
