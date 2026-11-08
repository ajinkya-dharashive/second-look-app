/** Pure functions turning raw ELM327 text into codes and PID values. */

const TYPE_LETTERS = ['P', 'C', 'B', 'U'] as const;

/**
 * Decodes a Mode 03 reply into DTC strings. Empty array means no codes.
 *
 * `header` is the reply's mode byte: 43 for stored codes (Mode 03, the default), 47 for pending codes (Mode 07).
 *
 * Handles spaces on/off, multi-frame replies (`0:` / `1:` line prefixes),
 * a leading count byte (CAN) or not, `NO DATA`, and `0000` padding.
 */
export function parseDtcs(raw: string, header = '43'): string[] {
  const text = raw.toUpperCase();
  if (text.includes('NO DATA') || isAdapterError(raw)) {
    return [];
  }

  // Each ECU answers with its own message, and each message starts with the header byte. Messages are kept apart
  // so one ECU's header is never read as another's code data.
  const messages: string[] = [];
  for (const line of text.split(/[\r\n]+/)) {
    let l = line.trim();
    if (l === '' || l === '>' || l.startsWith('SEARCHING')) continue;
    // Multi-frame prefix like "0:" / "1:": frame 0 starts a message, later frames continue it.
    // A bare 3-digit length line is dropped.
    const prefix = /^([0-9A-F]):/.exec(l);
    if (prefix) {
      const body = l.slice(prefix[0].length).replace(/[^0-9A-F]/g, '');
      if (prefix[1] === '0' || messages.length === 0) messages.push(body);
      else messages[messages.length - 1] += body;
      continue;
    }
    if (/^[0-9A-F]{3}$/.test(l)) continue;
    messages.push(l.replace(/[^0-9A-F]/g, ''));
  }

  const codes: string[] = [];
  for (let hex of messages) {
    const start = hex.indexOf(header);
    if (start < 0) continue;
    hex = hex.slice(start + 2);

    // CAN replies carry a count byte after 43; legacy protocols do not.
    // With a count byte, the rest is a multiple of 4 hex chars plus 2.
    if (hex.length % 4 === 2) hex = hex.slice(2);

    for (let i = 0; i + 4 <= hex.length; i += 4) {
      const pair = hex.slice(i, i + 4);
      if (pair === '0000') continue;
      const code = decodeDtc(pair);
      if (!codes.includes(code)) codes.push(code);
    }
  }
  return codes;
}

/**
 * True when the adapter says it could not talk to the car ("UNABLE TO CONNECT", "CAN ERROR", "BUS BUSY", ...).
 * That is not the same as "NO DATA", which means the car answered with nothing to report.
 */
export function isAdapterError(raw: string): boolean {
  const text = raw.toUpperCase();
  if (text.includes('NO DATA')) return false;
  return /UNABLE|ERROR|BUS BUSY|STOPPED|BUFFER FULL/.test(text) || /^\s*\?\s*$/.test(text);
}

/** Four hex characters (two bytes) to a code such as P0171. */
function decodeDtc(pair: string): string {
  const value = parseInt(pair, 16);
  const type = TYPE_LETTERS[(value >> 14) & 0x3];
  const digit2 = (value >> 12) & 0x3;
  const rest = (value & 0xfff).toString(16).toUpperCase().padStart(3, '0');
  return `${type}${digit2}${rest}`;
}

export function dataBytes(raw: string, modePid: string): number[] | null {
  const hex = raw.toUpperCase().replace(/[^0-9A-F]/g, '');
  const i = hex.indexOf(modePid);
  if (i < 0) return null;
  const data = hex.slice(i + modePid.length);
  const bytes: number[] = [];
  for (let k = 0; k + 2 <= data.length; k += 2) bytes.push(parseInt(data.slice(k, k + 2), 16));
  return bytes;
}

export function parseRpm(raw: string): number | null {
  const b = dataBytes(raw, '410C');
  if (!b || b.length < 2) return null;
  return Math.floor((b[0] * 256 + b[1]) / 4);
}

export function parseCoolantTemp(raw: string): number | null {
  const b = dataBytes(raw, '4105');
  if (!b || b.length < 1) return null;
  return b[0] - 40;
}

export function parseSpeed(raw: string): number | null {
  const b = dataBytes(raw, '410D');
  if (!b || b.length < 1) return null;
  return b[0];
}

/** Freeze-frame (Mode 02) replies echo the frame number: `42 <pid> 00 <data>`. Null when the car has no frame to give. */
function freezeBytes(raw: string, pid: string): number[] | null {
  return dataBytes(raw, `42${pid}00`);
}

/** The code that caused the saved freeze frame (Mode 02, PID 02), or null when there is none. */
export function parseFreezeDtc(raw: string): string | null {
  const b = freezeBytes(raw, '02');
  if (!b || b.length < 2) return null;
  const pair = b[0].toString(16).padStart(2, '0') + b[1].toString(16).padStart(2, '0');
  return pair === '0000' ? null : decodeDtc(pair.toUpperCase());
}

const oneDecimal = (n: number) => Math.round(n * 10) / 10;

export function parseFreezeRpm(raw: string): number | null {
  const b = freezeBytes(raw, '0C');
  return b && b.length >= 2 ? Math.floor((b[0] * 256 + b[1]) / 4) : null;
}

export function parseFreezeCoolant(raw: string): number | null {
  const b = freezeBytes(raw, '05');
  return b && b.length >= 1 ? b[0] - 40 : null;
}

export function parseFreezeSpeed(raw: string): number | null {
  const b = freezeBytes(raw, '0D');
  return b && b.length >= 1 ? b[0] : null;
}

/** Calculated engine load, in percent. */
export function parseFreezeLoad(raw: string): number | null {
  const b = freezeBytes(raw, '04');
  return b && b.length >= 1 ? oneDecimal((b[0] * 100) / 255) : null;
}

/** Fuel trim, in percent: short-term is PID 06, long-term PID 07. Positive means the engine is adding fuel. */
export function parseFreezeTrim(raw: string, pid: '06' | '07'): number | null {
  const b = freezeBytes(raw, pid);
  return b && b.length >= 1 ? oneDecimal((b[0] * 100) / 128 - 100) : null;
}

/** Battery voltage as the adapter reports it (ATRV), e.g. "12.4V". Null when there is no plausible number. */
export function parseAdapterVoltage(raw: string): number | null {
  const m = /(\d{1,2}(?:\.\d{1,2})?)\s*V/i.exec(raw);
  const v = m ? Number(m[1]) : NaN;
  return v >= 6 && v <= 20 ? v : null;
}

/** Control module voltage from the car itself (Mode 01, PID 42), in volts. */
export function parseControlModuleVoltage(raw: string): number | null {
  const b = dataBytes(raw, '4142');
  if (!b || b.length < 2) return null;
  const v = (b[0] * 256 + b[1]) / 1000;
  return v >= 6 && v <= 20 ? oneDecimal(v) : null;
}
