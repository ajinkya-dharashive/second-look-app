import rawCodes from './dtc_codes.json';
import { filterCodes, UrgencyFilter } from './search';

export type Urgency = 'Critical' | 'Moderate' | 'Low' | 'Informational';

export interface DtcEntry {
  code: string;
  short_description: string;
  explanation: string;
  likely_causes: string[];
  urgency: Urgency;
  category: string;
  /** Where the entry came from. Absent on scans saved before this existed, which were all hand-written. */
  source?: 'curated' | 'imported' | 'unknown';
  /** True when the urgency was worked out by rules instead of decided by a person. */
  estimated?: boolean;
  /** True when the open code list's own reviewers had checked the entry (hand-written entries too). */
  reviewed?: boolean;
  /** False when the wording still has technical shorthand the app could not turn into everyday words. */
  plain?: boolean;
  /** Plain-words steps, in the order to try them. */
  fix_steps?: string[];
  diy?: 'easy' | 'moderate' | 'hard' | 'professional';
  /** Rough workshop price range, in rupees. */
  cost_inr?: { low: number; high: number };
  /** True only when driving can cause harm or a breakdown. */
  do_not_drive?: boolean;
}

export const URGENCIES: readonly Urgency[] = ['Critical', 'Moderate', 'Low', 'Informational'];

export interface SearchResult {
  entries: DtcEntry[];
  /** How many codes matched in all; `entries` stops at the limit. */
  total: number;
}

/** Where fault-code details come from. The phone uses the bundled database; tests and web use the hand-written list. */
export interface DtcStore {
  lookup(code: string): DtcEntry | null;
  search(query: string, urgency: UrgencyFilter, limit: number): SearchResult;
  count(): number;
}

const curated = (rawCodes as DtcEntry[]).map((e) => ({ ...e, source: 'curated' as const, estimated: false, reviewed: true, plain: true }));

/** The hand-written codes only. */
export function curatedEntries(): DtcEntry[] {
  return curated;
}

function curatedStore(): DtcStore {
  const byCode = new Map(curated.map((e) => [e.code, e]));
  return {
    lookup: (code) => byCode.get(code) ?? null,
    search: (query, urgency, limit) => {
      const all = filterCodes(curated, query, urgency);
      return { entries: all.slice(0, limit), total: all.length };
    },
    count: () => curated.length,
  };
}

let store: DtcStore = curatedStore();

/** Called once at startup on a phone, after the bundled database is ready. */
export function setDtcStore(next: DtcStore): void {
  store = next;
}

/**
 * Second digit 1 is always the car maker's own code. For body, chassis and network codes (B, C, U) so is 2.
 * The maker decides what these mean, and no open list of them exists.
 */
export function isMakerSpecific(code: string): boolean {
  const m = /^([PBCU])([0-3])/.exec(code);
  if (!m) return false;
  return m[2] === '1' || (m[1] !== 'P' && m[2] === '2');
}

function unknownEntry(code: string, make?: string): DtcEntry {
  const base = { code, likely_causes: [], urgency: 'Moderate' as const, source: 'unknown' as const, estimated: false, reviewed: false, plain: true };
  if (isMakerSpecific(code)) {
    const who = make?.trim() ? `${make.trim()} ` : '';
    return {
      ...base,
      short_description: 'Maker-specific code',
      category: 'Maker-specific',
      explanation: `The company that built the car decides what this code means, so it is different from one make to another. We do not have a list for it. Look it up in your ${who}owner's manual, or ask a ${who}workshop or dealer.`,
    };
  }
  return {
    ...base,
    short_description: 'Code not in our list',
    category: 'Unknown',
    explanation: 'This is a standard code, but we do not have details for it yet. A mechanic can read what it means for your car.',
  };
}

/** Never returns null: codes we do not know get an entry that says so in plain words. `make` personalises it. */
export function lookupDtc(code: string, make?: string): DtcEntry {
  const key = code.trim().toUpperCase();
  return store.lookup(key) ?? unknownEntry(key, make);
}

export function searchCodes(query: string, urgency: UrgencyFilter = 'All', limit = 200): SearchResult {
  return store.search(query, urgency, limit);
}

export function codeCount(): number {
  return store.count();
}
