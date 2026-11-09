import type { Vehicle } from '../storage/vehicleStore';
import { normalizeMake } from './vinDecode';
import type { VinInfo } from './vinTypes';

/** Extra facts only the online lookup knows. */
export interface VinExtras {
  model?: string | null;
}

const empty = (s: string) => s.trim() === '';

/**
 * Fills the empty year, make, model and chassis number of a vehicle from a decoded VIN. Anything the owner already
 * typed is kept as it is. Returns the same object when nothing changed.
 */
export function mergeVinIntoVehicle(v: Vehicle, info: VinInfo, extras: VinExtras = {}): Vehicle {
  if (!info.valid) return v;
  const next = { ...v };
  if (empty(v.year) && info.year) next.year = String(info.year);
  if (empty(v.make) && info.make) next.make = normalizeMake(info.make);
  if (empty(v.model) && extras.model) next.model = extras.model.trim();
  if (empty(v.chassisNumber)) next.chassisNumber = info.vin;
  const changed = (Object.keys(next) as (keyof Vehicle)[]).some((k) => next[k] !== v[k]);
  return changed ? next : v;
}

/** Names of the fields a merge filled, for a "Filled: year, make" message. */
export function fieldsFilled(before: Vehicle, after: Vehicle): string[] {
  const names: [keyof Vehicle, string][] = [['year', 'year'], ['make', 'make'], ['model', 'model'], ['chassisNumber', 'chassis number']];
  return names.filter(([k]) => before[k] !== after[k]).map(([, n]) => n);
}

// A hand-off between the result screen's "Use for my vehicle" button and the vehicle form, which is on another page.
let pending: { info: VinInfo; extras: VinExtras } | null = null;

export function setPendingVin(info: VinInfo, extras: VinExtras = {}): void {
  pending = { info, extras };
}

/** The VIN waiting to be used, without clearing it (safe inside a state initialiser). */
export function peekPendingVin(): { info: VinInfo; extras: VinExtras } | null {
  return pending;
}

/** Returns and clears the VIN waiting to be used. */
export function takePendingVin(): { info: VinInfo; extras: VinExtras } | null {
  const p = pending;
  pending = null;
  return p;
}
