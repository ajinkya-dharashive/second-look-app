import type { DtcEntry, Urgency } from './dtcDatabase';

export type UrgencyFilter = Urgency | 'All';

/**
 * Library search: matches the code (partial is fine, e.g. "p03" or "0300"),
 * the description, category, causes and explanation. Sorted by code.
 */
export function filterCodes(entries: DtcEntry[], query: string, urgency: UrgencyFilter = 'All'): DtcEntry[] {
  const q = query.trim().toLowerCase();
  return entries
    .filter((e) => urgency === 'All' || e.urgency === urgency)
    .filter((e) => {
      if (!q) return true;
      const hay = `${e.code} ${e.short_description} ${e.category} ${e.likely_causes.join(' ')} ${e.explanation}`.toLowerCase();
      return hay.includes(q);
    })
    .sort((a, b) => a.code.localeCompare(b.code));
}
