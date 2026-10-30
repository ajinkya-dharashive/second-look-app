import { DtcEntry, Urgency } from '../dtc/dtcDatabase';

const PENALTY: Record<Urgency, number> = { Critical: 25, Moderate: 10, Low: 4, Informational: 1 };

export type VerdictLevel = 'stop' | 'careful' | 'ok';

export interface Verdict {
  level: VerdictLevel;
  /** The worst urgency among the codes, or null when there are none. */
  worst: Urgency | null;
  headline: string;
  advice: string;
}

/** The score can never look healthy while the verdict says to be careful. */
const SCORE_CAP: Record<VerdictLevel, number> = { stop: 40, careful: 80, ok: 100 };

/**
 * One plain answer to "what should I do now?" from the worst code found. An estimate, not a mechanic's opinion.
 * The health score is capped by the same level, so the two never disagree.
 */
export function verdict(codes: DtcEntry[]): Verdict {
  if (codes.length === 0) {
    return { level: 'ok', worst: null, headline: 'Safe to drive', advice: 'No fault codes were found. Nothing to do right now.' };
  }
  const worst = bySeverity(codes)[0].urgency;
  if (worst === 'Critical') {
    return {
      level: 'stop',
      worst,
      headline: 'Stop driving if you can',
      advice: 'At least one serious problem was found. Pull over somewhere safe, switch off, and get the car checked before driving further. This is an estimate.',
    };
  }
  if (worst === 'Moderate') {
    return {
      level: 'careful',
      worst,
      headline: 'Drive carefully to a workshop',
      advice: 'Something needs attention soon. Short, gentle trips are usually fine, but get it checked this week. This is an estimate.',
    };
  }
  return {
    level: 'ok',
    worst,
    headline: 'Safe to drive',
    advice: 'Only minor items were found. Mention them at your next service. This is an estimate.',
  };
}

/** Rough 0-100 health estimate from the active codes; 100 means no codes. Not a manufacturer metric. */
export function healthScore(codes: DtcEntry[]): number {
  const total = codes.reduce((sum, c) => sum + PENALTY[c.urgency], 0);
  return Math.max(0, Math.min(100 - total, SCORE_CAP[verdict(codes).level]));
}

const RANK: Record<Urgency, number> = { Critical: 0, Moderate: 1, Low: 2, Informational: 3 };

/** Most urgent first; stable for equal urgency. */
export function bySeverity(codes: DtcEntry[]): DtcEntry[] {
  return [...codes].sort((a, b) => RANK[a.urgency] - RANK[b.urgency]);
}
