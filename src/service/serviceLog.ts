import { daysUntil, REMINDER_DAYS } from '../reminders/expiry';
import type { Vehicle } from '../storage/vehicleStore';

/** A distance reminder shows up this many kilometres before the job is due. */
export const KM_WARNING = 500;
const MAX_KM = 2_000_000;

export type ServiceKind = 'oil' | 'tyres' | 'brakes' | 'battery' | 'airFilter' | 'coolant' | 'other';

interface KindInfo {
  label: string;
  /** Usual gap before the next job, used to suggest a due date and distance. Null when there is no usual gap. */
  months: number | null;
  km: number | null;
}

export const SERVICE_KINDS: Record<ServiceKind, KindInfo> = {
  oil: { label: 'Oil change', months: 6, km: 10_000 },
  tyres: { label: 'Tyres', months: 60, km: 40_000 },
  brakes: { label: 'Brakes', months: 12, km: 30_000 },
  battery: { label: 'Battery', months: 36, km: null },
  airFilter: { label: 'Air filter', months: 12, km: 15_000 },
  coolant: { label: 'Coolant', months: 24, km: 40_000 },
  other: { label: 'Other job', months: null, km: null },
};

export const SERVICE_KIND_ORDER: readonly ServiceKind[] = ['oil', 'tyres', 'brakes', 'battery', 'airFilter', 'coolant', 'other'];

export interface ServiceEntry {
  id: string;
  vehicleId: string;
  kind: ServiceKind;
  /** ISO date (YYYY-MM-DD) the job was done. */
  date: string;
  odometerKm: number | null;
  cost: number | null;
  notes: string;
  /** When the next job is due; '' and null when not set. */
  nextDueDate: string;
  nextDueKm: number | null;
  /** File names of bill photos kept on this phone (not full paths, which can change between app updates). */
  photos: string[];
}

export const MAX_PHOTOS = 3;

/** Adds a photo unless the job already has the most allowed; never changes the input. */
export function addPhoto(photos: string[], name: string): string[] {
  return photos.length >= MAX_PHOTOS || photos.includes(name) ? photos : [...photos, name];
}

export function removePhoto(photos: string[], name: string): string[] {
  return photos.filter((p) => p !== name);
}

/** "45,200" or "45 200 km" -> 45200; null when empty, not a whole number, negative or absurdly large. */
export function parseKm(text: string): number | null {
  const digits = text.replace(/[,\s]|km$/gi, '');
  if (!/^\d+$/.test(digits)) return null;
  const n = Number(digits);
  return n <= MAX_KM ? n : null;
}

/** "1,250.50" -> 1250.5; null when empty or not a plain amount. */
export function parseAmount(text: string): number | null {
  const clean = text.replace(/,/g, '').trim();
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  return Number(clean);
}

export const formatKm = (km: number) => `${km.toLocaleString('en-US')} km`;

const pad = (n: number) => String(n).padStart(2, '0');

/** Adds whole months to an ISO date, keeping the day or the last day of a shorter month. */
export function addMonthsIso(iso: string, months: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return '';
  const total = Number(m[1]) * 12 + (Number(m[2]) - 1) + months;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  const day = Math.min(Number(m[3]), new Date(year, month, 0).getDate());
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** A suggested date and distance for the next job, from the usual gap for that kind. */
export function suggestNext(kind: ServiceKind, dateIso: string, odometerKm: number | null): { nextDueDate: string; nextDueKm: number | null } {
  const info = SERVICE_KINDS[kind];
  return {
    nextDueDate: info.months && dateIso ? addMonthsIso(dateIso, info.months) : '',
    nextDueKm: info.km && odometerKm !== null ? odometerKm + info.km : null,
  };
}

export function costTotal(entries: ServiceEntry[]): number {
  return Math.round(entries.reduce((sum, e) => sum + (e.cost ?? 0), 0) * 100) / 100;
}

export interface ServiceDue {
  entry: ServiceEntry;
  label: string;
  status: 'overdue' | 'soon';
  /** Which limit was reached first. */
  by: 'date' | 'distance';
  /** Plain words, e.g. "due in 9 days" or "due in 300 km". */
  detail: string;
  /** Used to order the list: smaller is more urgent. */
  urgencyRank: number;
}

function dateDue(entry: ServiceEntry, now: Date): Omit<ServiceDue, 'entry' | 'label'> | null {
  const days = entry.nextDueDate ? daysUntil(entry.nextDueDate, now) : null;
  if (days === null || days > REMINDER_DAYS) return null;
  const detail = days < -1 ? `overdue by ${-days} days` : days === -1 ? 'overdue by 1 day' : days === 0 ? 'due today' : days === 1 ? 'due tomorrow' : `due in ${days} days`;
  return { status: days < 0 ? 'overdue' : 'soon', by: 'date', detail, urgencyRank: days };
}

function distanceDue(entry: ServiceEntry, odometerKm: number | null): Omit<ServiceDue, 'entry' | 'label'> | null {
  if (entry.nextDueKm === null || odometerKm === null) return null;
  const left = entry.nextDueKm - odometerKm;
  if (left > KM_WARNING) return null;
  const detail = left < 0 ? `overdue by ${formatKm(-left)}` : left === 0 ? 'due now' : `due in ${formatKm(left)}`;
  // A distance is turned into rough days (about 40 km a day) only so both kinds can be ordered together.
  return { status: left <= 0 ? 'overdue' : 'soon', by: 'distance', detail, urgencyRank: Math.round(left / 40) };
}

/**
 * The jobs that still count for reminders: only the newest entry of each kind (an older oil change is not due
 * once there is a newer one); "other" jobs each count on their own.
 */
export function currentJobs(entries: ServiceEntry[]): ServiceEntry[] {
  const newest = new Map<ServiceKind, ServiceEntry>();
  const others: ServiceEntry[] = [];
  for (const e of entries) {
    if (e.kind === 'other') {
      others.push(e);
      continue;
    }
    const seen = newest.get(e.kind);
    if (!seen || e.date > seen.date || (e.date === seen.date && (e.odometerKm ?? 0) > (seen.odometerKm ?? 0))) newest.set(e.kind, e);
  }
  return [...newest.values(), ...others];
}

/**
 * Jobs that are due or coming up for one vehicle, by date or by distance, most urgent first.
 * `odometerKm` is what the owner last typed, or null.
 */
export function dueServices(entries: ServiceEntry[], odometerKm: number | null, now: Date = new Date()): ServiceDue[] {
  const out: ServiceDue[] = [];
  for (const entry of currentJobs(entries)) {
    const byDate = dateDue(entry, now);
    const byDistance = distanceDue(entry, odometerKm);
    const pick = byDate && byDistance ? (byDate.urgencyRank <= byDistance.urgencyRank ? byDate : byDistance) : (byDate ?? byDistance);
    if (pick) out.push({ entry, label: SERVICE_KINDS[entry.kind].label, ...pick });
  }
  return out.sort((a, b) => a.urgencyRank - b.urgencyRank);
}

/** Identifies one due row at one level of urgency, so a dismissed row returns if it gets worse (due soon to overdue). */
export const dismissKey = (d: ServiceDue): string => `${d.entry.id}:${d.status}`;

/** The due rows the owner has not dismissed from Home. */
export function visibleDue(due: ServiceDue[], dismissed: string[]): ServiceDue[] {
  return due.filter((d) => !dismissed.includes(dismissKey(d)));
}

/** The vehicle with its odometer raised to `km`; never lowered, so an older job cannot roll it back. */
export function withOdometer(vehicle: Vehicle, km: number | null): Vehicle {
  if (km === null) return vehicle;
  const current = parseKm(vehicle.odometerKm);
  return current !== null && current >= km ? vehicle : { ...vehicle, odometerKm: String(km) };
}

/** Parts that wear out with age as well as use: how many whole months old they are before the car's maker or tyre makers advise a change. */
const PART_LIFE: Partial<Record<ServiceKind, { watchMonths: number; oldMonths: number }>> = {
  tyres: { watchMonths: 48, oldMonths: 60 },
  battery: { watchMonths: 36, oldMonths: 48 },
};

export interface PartAge {
  kind: ServiceKind;
  label: string;
  /** ISO date it was fitted (the date of the newest job of that kind). */
  fitted: string;
  months: number;
  status: 'ok' | 'watch' | 'old';
  /** E.g. "2 years 3 months old". */
  text: string;
}

/** Whole months from an ISO date to `now`; 0 for a future or unreadable date. */
export function monthsSince(iso: string, now: Date = new Date()): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return 0;
  let months = (now.getFullYear() - Number(m[1])) * 12 + (now.getMonth() + 1 - Number(m[2]));
  if (now.getDate() < Number(m[3])) months -= 1;
  return Math.max(0, months);
}

export function ageText(months: number): string {
  if (months < 1) return 'less than a month old';
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const part = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;
  if (years === 0) return `${part(rest, 'month')} old`;
  return `${rest === 0 ? part(years, 'year') : `${part(years, 'year')} ${part(rest, 'month')}`} old`;
}

/** How old this vehicle's tyres and battery are, from the newest Tyres and Battery job. Parts never logged are left out. */
export function partsAge(entries: ServiceEntry[], now: Date = new Date()): PartAge[] {
  const out: PartAge[] = [];
  for (const job of currentJobs(entries)) {
    const life = PART_LIFE[job.kind];
    if (!life) continue;
    const months = monthsSince(job.date, now);
    out.push({
      kind: job.kind,
      label: SERVICE_KINDS[job.kind].label,
      fitted: job.date,
      months,
      status: months >= life.oldMonths ? 'old' : months >= life.watchMonths ? 'watch' : 'ok',
      text: ageText(months),
    });
  }
  return out;
}
