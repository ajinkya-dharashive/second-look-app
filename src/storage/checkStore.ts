import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FullCheckResult } from '../obd/fullScan';
import type { ModulesResult } from '../obd/modulesScan';

const KEY = 'obd.checks';
/** A full run holds far more than a standard scan, so fewer are kept. */
export const MAX_CHECKS = 30;

interface Stamp {
  timestamp: number;
  /** Label and id of the vehicle when the run was taken. */
  vehicle?: string | null;
  vehicleId?: string;
}

export type SavedCheck = (Stamp & { kind: 'full'; result: FullCheckResult }) | (Stamp & { kind: 'modules'; result: ModulesResult });

/** Newest first, capped. A run taken at the same moment replaces the older copy. */
export function withCheck(list: SavedCheck[], check: SavedCheck): SavedCheck[] {
  return [check, ...list.filter((c) => !(c.kind === check.kind && c.timestamp === check.timestamp))].slice(0, MAX_CHECKS);
}

/** A saved run is told apart by its kind and the moment it ran, the same rule `withCheck` uses to replace one. */
export const checkKey = (check: Pick<SavedCheck, 'kind' | 'timestamp'>): string => `${check.kind}${check.timestamp}`;

/** The list without the runs with these keys (see `checkKey`). Pure; an unknown key is ignored. */
export function removeChecks(list: SavedCheck[], keys: readonly string[]): SavedCheck[] {
  const gone = new Set(keys);
  return list.filter((c) => !gone.has(checkKey(c)));
}

/** A stopped scan that found nothing says nothing worth keeping. */
export function worthSaving(check: SavedCheck): boolean {
  return !(check.kind === 'modules' && check.result.cancelled && check.result.modules.length === 0);
}

/** Keeps only records with the fields the screens rely on, so one bad record cannot break History. */
export function cleanChecks(raw: unknown): SavedCheck[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((c): c is SavedCheck => {
    if (typeof c !== 'object' || c === null) return false;
    const r = c as { kind?: unknown; timestamp?: unknown; result?: unknown };
    if (typeof r.timestamp !== 'number' || typeof r.result !== 'object' || r.result === null) return false;
    const res = r.result as Record<string, unknown>;
    if (r.kind === 'full') return Array.isArray(res.stored) && Array.isArray(res.pending) && Array.isArray(res.permanent) && Array.isArray(res.live) && Array.isArray(res.responders);
    if (r.kind === 'modules') return Array.isArray(res.modules);
    return false;
  });
}

export async function saveChecks(list: SavedCheck[]): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(list));
}

export async function loadChecks(): Promise<SavedCheck[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) return cleanChecks(JSON.parse(raw));
  } catch {
    // Corrupt or unavailable storage: start empty rather than crash.
  }
  return [];
}
