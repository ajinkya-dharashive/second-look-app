import { isAdapterError } from './obdParser';

export type ScanErrorKind =
  | 'connect'
  | 'init'
  | 'lost'
  | 'permission'
  | 'refused'
  | 'bluetooth'
  | 'cancelled'
  | 'busy'
  // Finer reasons, read from what the adapter says.
  | 'noData'
  | 'busFault'
  | 'lowVoltage'
  | 'badReply'
  | 'unsupported';

/** Every kind, so a test can check each one has screen text. */
export const SCAN_ERROR_KINDS: ScanErrorKind[] = [
  'connect', 'init', 'lost', 'permission', 'refused', 'bluetooth', 'cancelled', 'busy',
  'noData', 'busFault', 'lowVoltage', 'badReply', 'unsupported',
];

export class ScanError extends Error {
  constructor(
    public readonly kind: ScanErrorKind,
    message: string,
  ) {
    super(message);
    this.name = 'ScanError';
  }
}

/** One row per adapter result string: the first row whose pattern matches wins. */
export const ADAPTER_REPLY_TABLE: { pattern: RegExp; kind: ScanErrorKind }[] = [
  { pattern: /LV RESET|LOW VOLT/, kind: 'lowVoltage' },
  { pattern: /BUS INIT|CAN ERROR|BUS BUSY|BUS ERROR|FB ERROR|UNABLE TO CONNECT|STOPPED/, kind: 'busFault' },
  { pattern: /DATA ERROR|CHECKSUM|RX ERROR|BUFFER FULL|^\s*\?\s*$/, kind: 'badReply' },
  { pattern: /NO DATA/, kind: 'noData' },
];

/**
 * Names what the adapter's reply says went wrong, or null when the reply is not a problem. An adapter error that is
 * not in the table maps to 'init', the older generic kind.
 */
export function classifyAdapterReply(raw: string): ScanErrorKind | null {
  const text = raw.toUpperCase();
  for (const row of ADAPTER_REPLY_TABLE) if (row.pattern.test(text)) return row.kind;
  return isAdapterError(raw) ? 'init' : null;
}

/** A battery reading from ATRV ("12.4V") under 10 V is too low for the adapter to work reliably. */
export function isLowVoltage(atrvReply: string): boolean {
  const m = /(\d+(?:\.\d+)?)\s*V/i.exec(atrvReply);
  return !!m && parseFloat(m[1]) < 10;
}
