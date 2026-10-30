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
  /** Number plate, upper case with no spaces (e.g. MH12AB1234). Required when saving the vehicle form. */
  registrationNumber: string;
  /** Last things the owner noted from the FASTag and e-challan checks; typed in by hand, never fetched. */
  fastagBalance: string;
  /** ISO date the FASTag balance was noted, '' when not set. */
  fastagChecked: string;
  challanStatus: '' | 'none' | 'pending';
  challanChecked: string;
  /** Kilometres as typed by the owner ('' when unknown). Most cars do not report it over OBD2. */
  odometerKm: string;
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
  registrationNumber: '',
  fastagBalance: '',
  fastagChecked: '',
  challanStatus: '',
  challanChecked: '',
  odometerKm: '',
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

/** Short line for the Home chip and lists: the registration number, else the chassis number, else the engine number, else empty. */
export function vehicleIdLine(v: Vehicle): string {
  return v.registrationNumber || v.chassisNumber || v.engineNumber;
}

export const MAX_REGISTRATION_LENGTH = 12;

/** Tidies a number plate as typed: upper case, letters and digits only. "mh 12-ab 1234" becomes "MH12AB1234". */
export function cleanRegistration(text: string): string {
  return text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, MAX_REGISTRATION_LENGTH);
}

// State letters, district number, up to three series letters, then the number (MH12AB1234, DL1CAB1234, MH121234).
const STANDARD_PLATE = /^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{1,4}$/;
// Bharat series: year, BH, four digits, one or two letters (22BH1234AA).
const BHARAT_PLATE = /^\d{2}BH\d{4}[A-Z]{1,2}$/;

/** True for the usual Indian plate shapes. Used only to catch typing slips, so it is deliberately not strict about which states exist. */
export function isValidRegistration(text: string): boolean {
  const plate = cleanRegistration(text);
  return STANDARD_PLATE.test(plate) || BHARAT_PLATE.test(plate);
}
