import AsyncStorage from '@react-native-async-storage/async-storage';
import type { VinInfo } from './vinTypes';
import { normalizeMake } from './vinDecode';

/**
 * NHTSA vPIC. GET https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVin/<vin>?format=json answers
 * { Count, Message, SearchCriteria, Results: [{ Variable, VariableId, Value, ValueId }, ...] }:
 * one row per variable, Value a string ("" or null when unknown). The vPIC docs page names the endpoint and says
 * output is key-value pairs but does not print the JSON, so the field names here were checked against a live
 * response (Variable "Make", "Model", "Model Year", "Displacement (L)", "Engine Number of Cylinders", ...).
 */
export const VPIC_URL = 'https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVin/';
export const ONLINE_TIMEOUT_MS = 6000;
const KEY = 'vin.onlineLookup';

export interface OnlineVin extends VinInfo {
  model: string | null;
  /** "3.0 L, 6 cylinders, Gasoline", or null. */
  engine: string | null;
}

export const ONLINE_LABEL = 'Look up model and engine online. Sends only the VIN to the US government vehicle database (NHTSA).';

interface VpicRow {
  Variable?: unknown;
  Value?: unknown;
}

function pick(rows: VpicRow[], name: string): string | null {
  const row = rows.find((r) => r?.Variable === name);
  const v = typeof row?.Value === 'string' ? row.Value.trim() : '';
  return v && v.toLowerCase() !== 'not applicable' ? v : null;
}

/** Reads a vPIC DecodeVin reply on top of what the offline decode found. Null when it has no make (a failed lookup). */
export function parseVpic(json: unknown, offline: VinInfo): OnlineVin | null {
  const rows = (json as { Results?: unknown } | null)?.Results;
  if (!Array.isArray(rows)) return null;
  const make = pick(rows, 'Make');
  if (!make) return null;
  const yearText = pick(rows, 'Model Year');
  const year = yearText && /^\d{4}$/.test(yearText) ? Number(yearText) : offline.year;
  const disp = pick(rows, 'Displacement (L)');
  const cyl = pick(rows, 'Engine Number of Cylinders');
  const fuel = pick(rows, 'Fuel Type - Primary');
  const plant = pick(rows, 'Plant Country');
  const parts = [
    disp && Number.isFinite(Number(disp)) ? `${Math.round(Number(disp) * 10) / 10} L` : null,
    cyl ? `${cyl} cylinders` : null,
    fuel,
  ].filter((p): p is string => !!p);
  return {
    ...offline,
    make: normalizeMake(make),
    year,
    country: plant ? normalizeMake(plant.replace(/\s*\(.*\)\s*$/, '')) : offline.country,
    source: 'online',
    model: pick(rows, 'Model'),
    engine: parts.length ? parts.join(', ') : null,
  };
}

export type FetchLike = (url: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; json(): Promise<unknown> }>;

/**
 * The optional online lookup. With `enabled` false it returns null at once and never touches the network.
 * Six seconds, no retries; any failure returns null so the caller keeps the offline result.
 */
export async function decodeOnline(
  offline: VinInfo,
  enabled: boolean,
  fetchFn: FetchLike = fetch as unknown as FetchLike,
  timeoutMs: number = ONLINE_TIMEOUT_MS,
): Promise<OnlineVin | null> {
  if (!enabled || !offline.valid) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchFn(`${VPIC_URL}${encodeURIComponent(offline.vin)}?format=json`, { signal: controller.signal });
    if (!res.ok) return null;
    return parseVpic(await res.json(), offline);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** The switch in the vehicle form. Off unless the owner turned it on. */
export async function loadOnlineEnabled(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(KEY)) === '1';
  } catch {
    return false;
  }
}

export async function saveOnlineEnabled(on: boolean): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    // Not saved; the switch just starts off next time.
  }
}
