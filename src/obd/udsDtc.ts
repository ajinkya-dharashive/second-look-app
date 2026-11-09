/** Reading fault memory from a control unit that is not the engine, with the UDS "read DTC information" service. Pure. */

export interface UdsDtc {
  /** The three code bytes as six hex digits, exactly as the unit sent them. */
  raw: string;
  /** The first two bytes in the usual letter-and-digits form, such as P0171 or U1008. Only meaningful for units that use that format. */
  sae: string;
  /** The third byte, the failure type. */
  failureType: string;
  /** The status byte. */
  status: number;
}

const TYPE_LETTERS = ['P', 'C', 'B', 'U'] as const;

/** Two bytes to a code such as P0171 (the same layout as the ordinary OBD-II codes). */
function saeCode(hi: number, lo: number): string {
  const value = hi * 256 + lo;
  const rest = (value & 0xfff).toString(16).toUpperCase().padStart(3, '0');
  return `${TYPE_LETTERS[(value >> 14) & 0x3]}${(value >> 12) & 0x3}${rest}`;
}

const hex2 = (n: number) => n.toString(16).toUpperCase().padStart(2, '0');

/** The hex digits of a reply with the adapter's own framing removed: headers, length lines and "0:" frame numbers. */
function replyHex(raw: string): string {
  return raw
    .toUpperCase()
    .split(/[\r\n]+/)
    .map((l) => l.trim())
    .filter((l) => l !== '' && l !== '>' && !l.startsWith('SEARCHING'))
    .filter((l) => !/^[0-9A-F]{3}\s+[0-9A-F]{2,3}$/.test(l))
    .map((l) => l.replace(/^[0-9A-F]:/, ''))
    .join('')
    .replace(/[^0-9A-F]/g, '');
}

/**
 * With headers on, the adapter prints each CAN frame as it arrived: "7E8 10 0B 59 02 FF ..." (first frame),
 * "7E8 21 ..." (next frames), or "7E8 03 59 02 FF" (a short reply alone). This joins the frames into the message
 * the unit sent, dropping the address, the frame-number bytes and the padding after the end. Null when the reply
 * is not in that form (for example the numbered "0:" form the adapter uses with headers off).
 */
function framedPayload(raw: string): string | null {
  const lines = raw
    .toUpperCase()
    .split(/[\r\n]+/)
    .map((l) => l.trim())
    .filter((l) => l !== '' && l !== '>' && !l.startsWith('SEARCHING'));
  if (lines.length === 0 || lines.some((l) => l.includes(':'))) return null;
  const frames = lines.map((l) => /^[0-9A-F]{3}((?:\s+[0-9A-F]{2}){2,8})$/.exec(l));
  if (frames.some((m) => m === null)) return null;
  const bytes: number[] = [];
  let expected: number | null = null;
  for (const m of frames) {
    const b = (m as RegExpExecArray)[1].trim().split(/\s+/).map((h) => parseInt(h, 16));
    const kind = b[0] >> 4;
    if (kind === 0) bytes.push(...b.slice(1, 1 + (b[0] & 0xf)));
    else if (kind === 1) {
      expected = ((b[0] & 0xf) << 8) | b[1];
      bytes.push(...b.slice(2));
    } else if (kind === 2) bytes.push(...b.slice(1));
    else return null;
  }
  return bytes
    .slice(0, expected ?? bytes.length)
    .map(hex2)
    .join('');
}

export type UdsReadResult =
  | { kind: 'faults'; dtcs: UdsDtc[] }
  /** The unit answered but refused or does not know the request; `code` is the reason byte it gave (0x11 and 0x12 mean "not supported"). */
  | { kind: 'refused'; code: number }
  | { kind: 'none' };

/**
 * Reads the reply to `19 02 FF`: `59 02 <availability> (code, code, code, status)*`. The reply may start with an
 * address header (when headers are on) and may arrive in several frames.
 */
export function parseUdsDtcs(raw: string): UdsReadResult {
  const hex = framedPayload(raw) ?? replyHex(raw);
  const negative = hex.indexOf('7F19');
  if (negative >= 0 && hex.length >= negative + 6) return { kind: 'refused', code: parseInt(hex.slice(negative + 4, negative + 6), 16) };
  const at = hex.indexOf('5902');
  if (at < 0) return { kind: 'none' };
  const bytes: number[] = [];
  for (let i = at + 4; i + 2 <= hex.length; i += 2) bytes.push(parseInt(hex.slice(i, i + 2), 16));
  // The first byte is the availability mask; the faults follow in groups of four.
  const dtcs: UdsDtc[] = [];
  for (let i = 1; i + 4 <= bytes.length; i += 4) {
    const [a, b, c, status] = bytes.slice(i, i + 4);
    if (a === 0 && b === 0 && c === 0) continue; // padding
    dtcs.push({ raw: `${hex2(a)}${hex2(b)}${hex2(c)}`, sae: saeCode(a, b), failureType: hex2(c), status });
  }
  return { kind: 'faults', dtcs };
}

/** What each bit of a status byte means, as [mask, plain words, standard name]. */
const STATUS_BITS: readonly [number, string, string][] = [
  [0x01, 'happening now', 'Test failed'],
  [0x02, 'happened on this drive', 'Test failed this operation cycle'],
  [0x04, 'noticed, not yet confirmed', 'Pending DTC'],
  [0x08, 'confirmed', 'Confirmed DTC'],
  [0x10, 'not checked since last erased', 'Test not completed since last clear'],
  [0x20, 'happened since last erased', 'Test failed since last clear'],
  [0x40, 'not checked on this drive', 'Test not completed this operation cycle'],
  [0x80, 'asked for a warning light', 'Warning indicator requested'],
];

export function describeStatus(status: number): string[] {
  return STATUS_BITS.filter(([mask]) => (status & mask) !== 0).map(([, text]) => text);
}

/** The same bits in the standard names a scan tool uses. */
export function describeStatusStandard(status: number): string[] {
  return STATUS_BITS.filter(([mask]) => (status & mask) !== 0).map(([, , standard]) => standard);
}

/** A fault that is happening or confirmed, as opposed to an old one the unit only remembers. */
export const isActiveFault = (status: number): boolean => (status & 0x09) !== 0;

// --- Finding units: the reply to a "tester present" request, sent with headers on ---

export interface UnitReply {
  /** The address the answer came from, such as 77D. */
  responseId: string;
  /** A normal answer, or the unit said it does not handle the request. Both mean a unit is there. */
  positive: boolean;
}

/** Reads a reply to `3E 00` sent with headers on: "<id> 02 7E 00" or "<id> 03 7F 3E <reason>". Null when nobody answered. */
export function parseUnitReply(raw: string): UnitReply | null {
  for (const line of raw.toUpperCase().split(/[\r\n]+/)) {
    const m = /^\s*([0-9A-F]{3})\s+[0-9A-F]{2}\s+(7E|7F)\b/.exec(line);
    if (m) return { responseId: m[1], positive: m[2] === '7E' };
  }
  return null;
}
