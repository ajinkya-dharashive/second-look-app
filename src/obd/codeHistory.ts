import { Urgency } from '../dtc/dtcDatabase';
import { ScanResult } from './scanner';

export type CodeStatus = 'new' | 'recurring' | 'gone';

export interface CodeTrack {
  code: string;
  short_description: string;
  urgency: Urgency;
  status: CodeStatus;
  /** When the code was first and last seen (scan timestamps). */
  firstSeen: number;
  lastSeen: number;
  /** In how many scans it appeared. */
  timesSeen: number;
}

const RANK: Record<CodeStatus, number> = { recurring: 0, new: 1, gone: 2 };

/**
 * What happened to each code across one vehicle's scans (newest first, as stored).
 * new = only in the latest scan; recurring = in the latest and an earlier scan; gone = seen before, not in the latest.
 * Recurring first, then new, then gone; most recently seen first within each.
 */
export function codeTimeline(scans: ScanResult[]): CodeTrack[] {
  if (scans.length === 0) return [];
  const latest = scans[0];
  const latestCodes = new Set(latest.codes.map((c) => c.code));
  const byCode = new Map<string, CodeTrack>();

  for (const scan of [...scans].reverse()) {
    for (const entry of scan.codes) {
      const seen = byCode.get(entry.code);
      if (seen) {
        seen.lastSeen = scan.timestamp;
        seen.timesSeen += 1;
        seen.short_description = entry.short_description;
        seen.urgency = entry.urgency;
      } else {
        byCode.set(entry.code, {
          code: entry.code,
          short_description: entry.short_description,
          urgency: entry.urgency,
          status: 'new',
          firstSeen: scan.timestamp,
          lastSeen: scan.timestamp,
          timesSeen: 1,
        });
      }
    }
  }

  for (const t of byCode.values()) {
    t.status = !latestCodes.has(t.code) ? 'gone' : t.timesSeen > 1 ? 'recurring' : 'new';
  }
  return [...byCode.values()].sort((a, b) => RANK[a.status] - RANK[b.status] || b.lastSeen - a.lastSeen);
}

const day = (ts: number) => new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const scansWord = (n: number) => `${n} ${n === 1 ? 'scan' : 'scans'}`;

/** One plain line for a code, e.g. "Back again · first seen 12 Oct · 3 scans". */
export function codeNote(t: CodeTrack): string {
  if (t.status === 'new') return `New in the latest scan · seen in ${scansWord(t.timesSeen)}`;
  if (t.status === 'gone') return `Gone · last seen ${day(t.lastSeen)} · first seen ${day(t.firstSeen)} · ${scansWord(t.timesSeen)}`;
  return `Back again · first seen ${day(t.firstSeen)} · ${scansWord(t.timesSeen)}`;
}

/** The note for a code in the latest scan only when it is a repeat; null for a first sighting. */
export function recurringNote(tracks: CodeTrack[], code: string): string | null {
  const t = tracks.find((x) => x.code === code);
  return t && t.status === 'recurring' ? codeNote(t) : null;
}
