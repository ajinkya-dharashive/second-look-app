import AsyncStorage from '@react-native-async-storage/async-storage';
import { DueItem, dueItems } from '../reminders/expiry';
import { hasVehicleDetails, migrateVehicle, newVehicleId, Vehicle, vehicleLabel } from './vehicleStore';

/** All saved vehicles and which one Home, scans and history are showing. */
export interface Garage {
  vehicles: Vehicle[];
  activeId: string | null;
}

export const EMPTY_GARAGE: Garage = { vehicles: [], activeId: null };

const LIST_KEY = 'obd.vehicles';
const ACTIVE_KEY = 'obd.activeVehicle';
const LEGACY_KEY = 'obd.vehicle'; // the single vehicle saved before multiple vehicles existed

export function activeVehicle(g: Garage): Vehicle | null {
  return g.vehicles.find((v) => v.id === g.activeId) ?? g.vehicles[0] ?? null;
}

/** Adds the vehicle, or replaces the one with the same id. The first vehicle becomes the active one. */
export function upsertVehicle(g: Garage, v: Vehicle): Garage {
  const exists = g.vehicles.some((x) => x.id === v.id);
  const vehicles = exists ? g.vehicles.map((x) => (x.id === v.id ? v : x)) : [...g.vehicles, v];
  return { vehicles, activeId: g.activeId && vehicles.some((x) => x.id === g.activeId) ? g.activeId : v.id };
}

/** Removes a vehicle; if it was the active one, the first remaining vehicle takes over. */
export function removeVehicle(g: Garage, id: string): Garage {
  const vehicles = g.vehicles.filter((v) => v.id !== id);
  const activeId = g.activeId === id || !vehicles.some((v) => v.id === g.activeId) ? (vehicles[0]?.id ?? null) : g.activeId;
  return { vehicles, activeId };
}

export function setActive(g: Garage, id: string): Garage {
  return g.vehicles.some((v) => v.id === id) ? { ...g, activeId: id } : g;
}

/** A due renewal, tagged with the vehicle it belongs to. */
export interface VehicleDue extends DueItem {
  vehicleId: string;
  vehicle: string | null;
}

/** Renewals that are expired or due soon across every vehicle, most urgent first. */
export function allDueItems(vehicles: Vehicle[], now: Date = new Date()): VehicleDue[] {
  return vehicles
    .flatMap((v) => dueItems(v, now).map((d) => ({ ...d, vehicleId: v.id, vehicle: vehicleLabel(v) })))
    .sort((a, b) => a.days - b.days);
}

/** Reads the saved garage, migrating the old single vehicle into the first entry. Never throws. */
export async function loadGarage(): Promise<Garage> {
  try {
    const list = await AsyncStorage.getItem(LIST_KEY);
    if (list) {
      const vehicles = (JSON.parse(list) as Partial<Vehicle>[]).map((v) => ({ ...migrateVehicle(v), id: v.id || newVehicleId() }));
      const active = await AsyncStorage.getItem(ACTIVE_KEY);
      return { vehicles, activeId: vehicles.some((v) => v.id === active) ? active : (vehicles[0]?.id ?? null) };
    }

    const legacy = await AsyncStorage.getItem(LEGACY_KEY);
    if (legacy) {
      const v = { ...migrateVehicle(JSON.parse(legacy)), id: newVehicleId() };
      if (hasVehicleDetails(v)) {
        const garage: Garage = { vehicles: [v], activeId: v.id };
        await saveGarage(garage); // the old key is left untouched
        return garage;
      }
    }
  } catch {
    // Corrupt or unavailable storage: start empty rather than crashing.
  }
  return EMPTY_GARAGE;
}

export async function saveGarage(g: Garage): Promise<void> {
  await AsyncStorage.setItem(LIST_KEY, JSON.stringify(g.vehicles));
  if (g.activeId) await AsyncStorage.setItem(ACTIVE_KEY, g.activeId);
  else await AsyncStorage.removeItem(ACTIVE_KEY);
}
