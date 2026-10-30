import AsyncStorage from '@react-native-async-storage/async-storage';
import { MAX_PHOTOS, SERVICE_KINDS, ServiceEntry, ServiceKind } from '../service/serviceLog';

const KEY = 'obd.service';
const DISMISSED_KEY = 'obd.service.dismissed';
export const MAX_ENTRIES = 500;

export const newEntryId = () => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Newest job first (by date, then by the order they were added). Pure. */
export function addEntry(entries: ServiceEntry[], entry: ServiceEntry): ServiceEntry[] {
  const without = entries.filter((e) => e.id !== entry.id);
  return [entry, ...without].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)).slice(0, MAX_ENTRIES);
}

export function removeEntry(entries: ServiceEntry[], id: string): ServiceEntry[] {
  return entries.filter((e) => e.id !== id);
}

/** One vehicle's jobs, in the stored (newest first) order. */
export function entriesFor(entries: ServiceEntry[], vehicleId: string): ServiceEntry[] {
  return entries.filter((e) => e.vehicleId === vehicleId);
}

/** Drops a deleted vehicle's jobs: they are private records about that car and nothing can show them any more. */
export function removeVehicleEntries(entries: ServiceEntry[], vehicleId: string): ServiceEntry[] {
  return entries.filter((e) => e.vehicleId !== vehicleId);
}

/** Keeps only well-formed entries, so one bad record from storage cannot break the screen. */
export function cleanEntry(raw: Partial<ServiceEntry> | null | undefined): ServiceEntry | null {
  if (!raw || typeof raw.id !== 'string' || typeof raw.vehicleId !== 'string' || typeof raw.date !== 'string') return null;
  const kind: ServiceKind = raw.kind && raw.kind in SERVICE_KINDS ? raw.kind : 'other';
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  return {
    id: raw.id,
    vehicleId: raw.vehicleId,
    kind,
    date: raw.date,
    odometerKm: num(raw.odometerKm),
    cost: num(raw.cost),
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    nextDueDate: typeof raw.nextDueDate === 'string' ? raw.nextDueDate : '',
    nextDueKm: num(raw.nextDueKm),
    photos: Array.isArray(raw.photos) ? raw.photos.filter((p): p is string => typeof p === 'string' && p !== '').slice(0, MAX_PHOTOS) : [],
  };
}

export async function saveService(entries: ServiceEntry[]): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(entries));
}

export async function loadService(): Promise<ServiceEntry[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) {
      const list = JSON.parse(raw) as Partial<ServiceEntry>[];
      return Array.isArray(list) ? list.map(cleanEntry).filter((e): e is ServiceEntry => e !== null) : [];
    }
  } catch {
    // Corrupt or unavailable storage: start empty rather than crashing.
  }
  return [];
}

/** Bill photo file names of the given jobs, so they can be deleted along with them. */
export function photosOf(entries: ServiceEntry[]): string[] {
  return entries.flatMap((e) => e.photos);
}

/** Home due rows the owner has dismissed (keys from `dismissKey`). Never throws. */
export async function loadDismissed(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(DISMISSED_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((k): k is string => typeof k === 'string') : [];
  } catch {
    return [];
  }
}

export async function saveDismissed(keys: string[]): Promise<void> {
  await AsyncStorage.setItem(DISMISSED_KEY, JSON.stringify(keys));
}
