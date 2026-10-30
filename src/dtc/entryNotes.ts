import type { DtcEntry } from './dtcDatabase';

/**
 * Plain-words notes about how far to trust an entry. Hand-written codes and codes we have no details for
 * need none; codes from the open list say what is a guess and what has not been double-checked.
 */
export function entryNotes(entry: DtcEntry): string[] {
  if (entry.source !== 'imported') return [];
  const notes: string[] = [];
  if (entry.estimated) notes.push('How urgent this is: our best guess. A person has not rated this code.');
  if (!entry.reviewed) notes.push('This explanation comes from a free public code list and has not been double-checked.');
  if (entry.plain === false) notes.push('Some words here are technical. Tap "Explain in simple words" for an easier version.');
  return notes;
}

/** The assistant is asked for simpler wording when the entry itself is technical. */
export function starterQuestion(entry: DtcEntry): string {
  return entry.plain === false
    ? `Explain ${entry.code} in very simple words, as if I know nothing about cars. Is it safe to keep driving?`
    : `Explain ${entry.code} in simple terms. Is it safe to keep driving?`;
}
