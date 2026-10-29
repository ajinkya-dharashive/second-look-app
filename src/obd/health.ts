import { DtcEntry, Urgency } from '../dtc/dtcDatabase';

const PENALTY: Record<Urgency, number> = { Critical: 25, Moderate: 10, Low: 4, Informational: 1 };

/** Rough 0-100 health estimate from the active codes; 100 means no codes. Not a manufacturer metric. */
export function healthScore(codes: DtcEntry[]): number {
  const total = codes.reduce((sum, c) => sum + PENALTY[c.urgency], 0);
  return Math.max(0, 100 - total);
}

const RANK: Record<Urgency, number> = { Critical: 0, Moderate: 1, Low: 2, Informational: 3 };

/** Most urgent first; stable for equal urgency. */
export function bySeverity(codes: DtcEntry[]): DtcEntry[] {
  return [...codes].sort((a, b) => RANK[a.urgency] - RANK[b.urgency]);
}
