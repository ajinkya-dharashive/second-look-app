import AsyncStorage from '@react-native-async-storage/async-storage';

export interface Vehicle {
  /** Stable id, so scans and reminders can point at one vehicle. Empty only on EMPTY_VEHICLE. */
  id: string;
  nickname: string;
  year: string;
  make: string;
  model: string;
  /** Both optional. Formats vary a lot between makes and countries, so they are not strictly validated. */
  chassisNumber: string;
  engineNumber: string;
  /** ISO dates (YYYY-MM-DD), empty when not set. */
  pucExpiry: string;
  insuranceExpiry: string;
}

export const MAX_ID_LENGTH = 25;

export const EMPTY_VEHICLE: Vehicle = {
  id: '',
  nickname: '',
  year: '',
  make: '',
  model: '',
  chassisNumber: '',
  engineNumber: '',
  pucExpiry: '',
  insuranceExpiry: '',
};

export const newVehicleId = () => `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** A blank vehicle with a fresh id, for the "add vehicle" form. */
export const newVehicle = (): Vehicle => ({ ...EMPTY_VEHICLE, id: newVehicleId() });

/** True if the user has filled in anything at all. */
export function hasVehicleDetails(v: Vehicle): boolean {
  return Object.entries(v).some(([k, val]) => k !== 'id' && val !== '');
}

/** Older saves had a single `vin` field; it was the chassis number, so it carries over to that. */
export function migrateVehicle(stored: Partial<Vehicle> & { vin?: string }): Vehicle {
  const { vin, ...rest } = stored;
  return { ...EMPTY_VEHICLE, ...rest, chassisNumber: rest.chassisNumber ?? vin ?? '' };
}

/** "2021 BMW M340i", falling back to the nickname, or null if nothing is set. */
export function vehicleLabel(v: Vehicle): string | null {
  const name = [v.year, v.make, v.model].filter(Boolean).join(' ');
  return name || v.nickname || null;
}

/** Tidies a chassis or engine number as typed: upper case, letters, digits and dashes only, length-capped. */
export function cleanId(text: string): string {
  return text.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, MAX_ID_LENGTH);
}

/** Short line for the Home chip: the chassis number, else the engine number, else empty. */
export function vehicleIdLine(v: Vehicle): string {
  return v.chassisNumber || v.engineNumber;
}
