import type { DtcEntry } from './dtcDatabase';

/** How hard a repair is, in plain words. Shared by the code dialog and the expanded code rows. */
export const DIY_LABEL: Record<NonNullable<DtcEntry['diy']>, string> = {
  easy: 'Easy: no tools or basic hand tools',
  moderate: 'Moderate: some skill and tools',
  hard: 'Hard: best left to someone experienced',
  professional: 'Leave it to a workshop',
};

export const rupees = (n: number): string => `₹${Math.round(n).toLocaleString('en-IN')}`;
