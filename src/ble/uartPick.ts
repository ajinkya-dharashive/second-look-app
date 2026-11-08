/** Choosing which Bluetooth characteristics carry an OBD2 adapter's serial line. Pure, so it can be tested without a phone. */

export interface CharInfo {
  uuid: string;
  /** Can be written to, with or without a response. */
  write: boolean;
  /** Can notify or indicate. */
  notify: boolean;
}

export interface ServiceInfo {
  uuid: string;
  chars: CharInfo[];
}

export interface UartPick {
  serviceUuid: string;
  writeUuid: string;
  notifyUuid: string;
}

/** "0000fff0-0000-1000-8000-00805f9b34fb" to "fff0"; other UUIDs are returned in lower case. */
export function shortUuid(uuid: string): string {
  const u = uuid.toLowerCase();
  return u.startsWith('0000') && u.endsWith('-0000-1000-8000-00805f9b34fb') ? u.slice(4, 8) : u;
}

/**
 * Standard Bluetooth services such as Generic Access (1800), Tx Power (1804), Battery (180f) and Device
 * Information (180a). They are assigned numbers 1800 to 185f and are never an adapter's serial line, but a
 * simple scan of "something writable plus something notifiable" can wrongly pair them up.
 */
export const isStandardService = (uuid: string): boolean => /^18[0-5][0-9a-f]$/.test(shortUuid(uuid));

// Serial services that ELM327 adapters are known to use, tried first.
const KNOWN_UART = [
  'ffe0',
  'fff0',
  '18f0',
  '6e400001-b5a3-f393-e0a9-e50e24dcca9e', // Nordic UART
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2', // iCar / Vgate
  '49535343-fe7d-4ae5-8fa9-9fafd205e455', // ISSC transparent UART
];

/**
 * Picks the write and notify characteristics, both from the same service: one that does both (FFE1 style), or
 * a separate pair in one service (FFF1 and FFF2 style). Known serial services come first. Null when the adapter
 * shows nothing that looks like a serial line.
 */
export function pickUart(services: readonly ServiceInfo[]): UartPick | null {
  const found: { pick: UartPick; known: number; rank: number; order: number }[] = [];
  services.forEach((s, order) => {
    if (isStandardService(s.uuid)) return;
    const both = s.chars.find((c) => c.write && c.notify);
    const write = s.chars.find((c) => c.write);
    const notify = s.chars.find((c) => c.notify);
    const known = KNOWN_UART.indexOf(shortUuid(s.uuid));
    if (both) found.push({ pick: { serviceUuid: s.uuid, writeUuid: both.uuid, notifyUuid: both.uuid }, known: known < 0 ? 99 : known, rank: 0, order });
    else if (write && notify) found.push({ pick: { serviceUuid: s.uuid, writeUuid: write.uuid, notifyUuid: notify.uuid }, known: known < 0 ? 99 : known, rank: 1, order });
  });
  found.sort((a, b) => a.known - b.known || a.rank - b.rank || a.order - b.order);
  return found[0]?.pick ?? null;
}
