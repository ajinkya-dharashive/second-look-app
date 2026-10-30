/** Expiry dates (PUC, insurance) and the reminder window. All dates are local calendar dates. */

export const REMINDER_DAYS = 15;
const REMINDER_HOUR = 9; // reminders fire at 9:00 local time

export type ExpiryKind = 'puc' | 'insurance';
export type ExpiryStatus = 'none' | 'expired' | 'soon' | 'ok';

const pad = (n: number) => String(n).padStart(2, '0');

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const atReminderHour = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), REMINDER_HOUR, 0, 0);

function isoToDate(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

/** "14/11/2026" -> "2026-11-14"; null if it is not a real calendar date (leap years included). */
export function parseDate(input: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(input.trim());
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1) return null;
  if (day > new Date(year, month, 0).getDate()) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** A local calendar date as "YYYY-MM-DD", from a Date (such as one chosen in a date picker). */
export function dateToIso(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "14/11/2026" -> that day as a local Date, or null when it is not a real date. Used to start a date picker on what is typed. */
export function textToDate(text: string): Date | null {
  const iso = parseDate(text);
  return iso ? isoToDate(iso) : null;
}

/** "2026-11-14" -> "14/11/2026"; empty string for anything that is not a stored date. */
export function formatDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

/** Inserts the slashes while typing: "1411" -> "14/11", "14112026" -> "14/11/2026". */
export function maskDate(raw: string): string {
  const d = raw.replace(/\D/g, '').slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

/** Whole calendar days from today to the expiry date: 0 is today, negative is already expired. */
export function daysUntil(iso: string, now: Date = new Date()): number | null {
  const expiry = isoToDate(iso);
  if (!expiry) return null;
  return Math.round((expiry.getTime() - startOfDay(now).getTime()) / 86_400_000);
}

export function expiryStatus(iso: string, now: Date = new Date()): ExpiryStatus {
  const days = iso ? daysUntil(iso, now) : null;
  if (days === null) return 'none';
  if (days < 0) return 'expired';
  return days <= REMINDER_DAYS ? 'soon' : 'ok';
}

/** "expires in 12 days", "expires today", "expired 3 days ago". */
export function describeExpiry(days: number): string {
  if (days < -1) return `expired ${-days} days ago`;
  if (days === -1) return 'expired yesterday';
  if (days === 0) return 'expires today';
  if (days === 1) return 'expires tomorrow';
  return `expires in ${days} days`;
}

/**
 * When to send the reminder for a document, or null for none.
 * Normally 15 days before expiry at 9:00. If that moment has already passed, the next 9:00 as long as it is
 * still on or before the expiry day. Expired documents get no notification (Home shows them instead).
 */
export function reminderTime(iso: string, now: Date = new Date()): Date | null {
  const expiry = isoToDate(iso);
  const days = daysUntil(iso, now);
  if (!expiry || days === null || days < 0) return null;

  const early = atReminderHour(addDays(expiry, -REMINDER_DAYS));
  if (early.getTime() > now.getTime()) return early;

  let next = atReminderHour(now);
  if (next.getTime() <= now.getTime()) next = atReminderHour(addDays(startOfDay(now), 1));
  const endOfExpiryDay = addDays(expiry, 1).getTime() - 1;
  return next.getTime() <= endOfExpiryDay ? next : null;
}

export const EXPIRY_LABEL: Record<ExpiryKind, string> = { puc: 'PUC', insurance: 'Insurance' };

export interface DueItem {
  kind: ExpiryKind;
  label: string;
  iso: string;
  days: number;
  status: 'expired' | 'soon';
}

/** Documents that are expired or within the reminder window, most urgent first. */
export function dueItems(dates: { pucExpiry: string; insuranceExpiry: string }, now: Date = new Date()): DueItem[] {
  const entries: [ExpiryKind, string][] = [
    ['puc', dates.pucExpiry],
    ['insurance', dates.insuranceExpiry],
  ];
  const out: DueItem[] = [];
  for (const [kind, iso] of entries) {
    const status = expiryStatus(iso, now);
    const days = iso ? daysUntil(iso, now) : null;
    if ((status === 'expired' || status === 'soon') && days !== null) {
      out.push({ kind, label: EXPIRY_LABEL[kind], iso, days, status });
    }
  }
  return out.sort((a, b) => a.days - b.days);
}
