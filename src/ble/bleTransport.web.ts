import { ObdTransport, TransportError } from './transport';

// Web has no BLE path in this app; the simulator is used instead.
export const ADAPTERS_SUPPORTED = false;

export interface AdapterInfo {
  id: string;
  name: string;
  rssi: number | null;
}

export class BlePermissionError extends Error {}

export async function ensurePermissions(): Promise<void> {}

export async function bluetoothPermissionNeeded(): Promise<boolean> {
  return false;
}

export function scanForAdapters(_onFound: (a: AdapterInfo) => void, onDone: (error?: Error) => void): () => void {
  onDone(new Error('Bluetooth is not available in the browser'));
  return () => {};
}

export const looksLikeObd = (_name: string) => false;

export class BleTransport implements ObdTransport {
  constructor(_deviceId: string) {}
  async connect(): Promise<void> {
    throw new TransportError('Bluetooth is not available in the browser');
  }
  async send(): Promise<string> {
    throw new TransportError('not connected');
  }
  async disconnect(): Promise<void> {}
  onConnectionChange(): () => void {
    return () => {};
  }
}
