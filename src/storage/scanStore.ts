import AsyncStorage from '@react-native-async-storage/async-storage';
import { ScanResult } from '../obd/scanner';

const KEY = 'obd.history';
const LEGACY_KEY = 'obd.lastScan'; // single saved scan, from before history existed
export const MAX_HISTORY = 100;

/** Newest first, capped so storage stays small. Pure, so it's easy to test. */
export function withScan(history: ScanResult[], scan: ScanResult): ScanResult[] {
  return [scan, ...history].slice(0, MAX_HISTORY);
}

/** The list without the scans taken at these moments. Pure; an unknown timestamp is ignored. */
export function removeScans(history: ScanResult[], timestamps: readonly number[]): ScanResult[] {
  const gone = new Set(timestamps);
  return history.filter((s) => !gone.has(s.timestamp));
}

/**
 * Does this scan belong to the vehicle? Scans saved before multiple vehicles have no id, so they are
 * matched by the label stored with them.
 */
export function scanBelongsTo(scan: ScanResult, v: { id: string; label: string | null }): boolean {
  return scan.vehicleId ? scan.vehicleId === v.id : (scan.vehicle ?? null) === v.label;
}

/** Every scan for a vehicle, newest first. */
export function scansFor(history: ScanResult[], v: { id: string; label: string | null }): ScanResult[] {
  return history.filter((s) => scanBelongsTo(s, v));
}

/** The same car's scans up to and including `scan`, newest first: what was known when that scan was taken. */
export function scansUpTo(history: ScanResult[], scan: ScanResult): ScanResult[] {
  const same = history.filter((s) => s.timestamp <= scan.timestamp && (scan.vehicleId ? s.vehicleId === scan.vehicleId : (s.vehicle ?? null) === (scan.vehicle ?? null)));
  return same.some((s) => s.timestamp === scan.timestamp) ? same : [scan, ...same];
}

/** The newest scan for a vehicle; with no vehicle chosen, the newest scan of all. */
export function latestScan(history: ScanResult[], v: { id: string; label: string | null } | null): ScanResult | null {
  if (!v) return history[0] ?? null;
  return history.find((s) => scanBelongsTo(s, v)) ?? null;
}

/** Gives scans taken before any vehicle was added to the first vehicle, so Home keeps showing them. */
export function claimUnassigned(history: ScanResult[], v: { id: string; label: string | null }): ScanResult[] {
  return history.map((s) => (!s.vehicleId && !s.vehicle ? { ...s, vehicleId: v.id, vehicle: v.label } : s));
}

export async function saveHistory(history: ScanResult[]): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(history));
}

/** Keeps only scans with the fields the screens rely on, so one bad record from storage cannot break them. */
export function cleanHistory(raw: unknown): ScanResult[] {
  if (!Array.isArray(raw)) return [];
  const isCode = (c: unknown) => typeof c === 'object' && c !== null && typeof (c as { code?: unknown }).code === 'string';
  return raw
    .filter((s): s is ScanResult => {
      if (typeof s !== 'object' || s === null) return false;
      const r = s as Partial<ScanResult>;
      return typeof r.timestamp === 'number' && Array.isArray(r.codes) && r.codes.every(isCode) && typeof r.live === 'object' && r.live !== null;
    })
    .map((s) => ({ ...s, pending: Array.isArray(s.pending) ? s.pending.filter(isCode) : undefined }));
}

export async function loadHistory(): Promise<ScanResult[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) return cleanHistory(JSON.parse(raw));

    // One-time migration: keep the scan that was saved before history existed.
    const legacy = await AsyncStorage.getItem(LEGACY_KEY);
    if (legacy) {
      const migrated = cleanHistory([JSON.parse(legacy)]);
      await saveHistory(migrated);
      return migrated;
    }
  } catch {
    // Corrupt or unavailable storage: start with an empty history rather than crashing.
  }
  return [];
}
