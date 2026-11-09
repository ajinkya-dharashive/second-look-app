/**
 * Mode 06: the car's own test results (SAE J1979 / ISO 15031-5). Each test gives a value and the limits it must stay
 * inside, so a value near a limit is a part getting weak before it sets a code. All parsing here is pure.
 *
 * Reply layout on CAN (ISO 15765-4):
 *   request `06 <MID>`; reply `46 <MID>` then any number of 8-byte records:
 *   TID (1) | UASID (1) | test value (2) | minimum limit (2) | maximum limit (2), all big-endian.
 * MIDs 00, 20, 40 ... E0 are not tests: each answers with a bit mask of the MIDs in the next block of 32.
 */
import { replyBlocks } from './fullCheck';
import type { Mode06Result, Mode06Test } from './mode06Types';

/** No more than this many monitors are read in one check. */
export const MAX_MIDS = 24;
/** The whole Mode 06 step stops asking after this long. */
export const MODE06_BUDGET_MS = 10_000;

const hex2 = (n: number) => n.toString(16).padStart(2, '0').toUpperCase();

// --- Unit and scaling IDs ---

interface Scale {
  signed: boolean;
  /** Value per bit. */
  scale: number;
  /** Unit text; '' for a plain count or ratio. */
  unit: string;
  offset?: number;
}

const u = (scale: number, unit: string, offset?: number): Scale => ({ signed: false, scale, unit, offset });
const s = (scale: number, unit: string): Scale => ({ signed: true, scale, unit });

/**
 * The unit and scaling IDs (UASID) of SAE J1979 Annex / ISO 15031-5. Any ID not listed is left raw; a scale is never guessed.
 * 0x2E (a yes/no flag) is deliberately not here: it has no scale.
 */
export const UASID_TABLE: Readonly<Record<number, Scale>> = {
  0x01: u(1, ''),
  0x02: u(0.1, ''),
  0x03: u(0.01, ''),
  0x04: u(0.001, ''),
  0x05: u(0.0000305, ''),
  0x06: u(0.000305, ''),
  0x07: u(0.25, 'rpm'),
  0x08: u(0.01, 'km/h'),
  0x09: u(1, 'km/h'),
  0x0a: u(0.122, 'mV'),
  0x0b: u(0.001, 'V'),
  0x0c: u(0.01, 'V'),
  0x0d: u(0.00390625, 'mA'),
  0x0e: u(0.001, 'A'),
  0x0f: u(0.01, 'A'),
  0x10: u(1, 'ms'),
  0x11: u(100, 'ms'),
  0x12: u(1, 's'),
  0x13: u(1, 'mΩ'),
  0x14: u(1, 'Ω'),
  0x15: u(1, 'kΩ'),
  0x16: u(0.1, '°C', -40),
  0x17: u(0.01, 'kPa'),
  0x18: u(0.0117, 'kPa'),
  0x19: u(0.079, 'kPa'),
  0x1a: u(1, 'kPa'),
  0x1b: u(10, 'kPa'),
  0x1c: u(0.01, '°'),
  0x1d: u(0.5, '°'),
  0x1e: u(0.0000305, 'λ'),
  0x1f: u(0.05, 'air/fuel ratio'),
  0x20: u(0.00390625, 'ratio'),
  0x21: u(1, 'mHz'),
  0x22: u(1, 'Hz'),
  0x23: u(1, 'kHz'),
  0x24: u(1, 'counts'),
  0x25: u(1, 'km'),
  0x26: u(0.1, 'mV/ms'),
  0x27: u(0.01, 'g/s'),
  0x28: u(1, 'g/s'),
  0x29: u(0.25, 'Pa/s'),
  0x2a: u(0.001, 'kg/h'),
  0x2b: u(1, 'counts'),
  0x2c: u(0.01, 'g'),
  0x2d: u(0.01, 'mg'),
  0x2f: u(0.01, '%'),
  0x30: u(0.001526, '%'),
  0x31: u(0.001, 'L'),
  0x32: u(0.0000305, 'in'),
  0x33: u(0.00024414, 'ratio'),
  0x34: u(1, 'min'),
  0x35: u(10, 'ms'),
  0x36: u(0.01, 'g'),
  0x37: u(0.1, 'g'),
  0x38: u(1, 'g'),
  0x39: u(0.01, '%', -327.68),
  0x3a: u(0.001, 'g'),
  0x3b: u(0.0001, 'g'),
  0x3c: u(0.1, 'µs'),
  0x3d: u(0.01, 'mA'),
  0x3e: u(0.00006103516, 'mm²'),
  0x3f: u(0.01, 'L'),
  0x40: u(1, 'ppm'),
  0x41: u(0.01, 'µA'),
  0x81: s(1, ''),
  0x82: s(0.1, ''),
  0x83: s(0.01, ''),
  0x84: s(0.001, ''),
  0x85: s(0.0000305, ''),
  0x86: s(0.000305, ''),
  0x87: s(1, 'ppm'),
  0x8a: s(0.122, 'mV'),
  0x8b: s(0.001, 'V'),
  0x8c: s(0.01, 'V'),
  0x8d: s(0.00390625, 'mA'),
  0x8e: s(0.001, 'A'),
  0x90: s(1, 'ms'),
  0x96: s(0.1, '°C'),
  0x99: s(0.1, 'kPa'),
  0x9c: s(0.01, '°'),
  0x9d: s(0.5, '°'),
  0xa8: s(1, 'g/s'),
  0xa9: s(0.25, 'Pa/s'),
  0xad: s(0.01, 'mg'),
  0xae: s(0.1, 'mg'),
  0xaf: s(0.01, '%'),
  0xb0: s(0.003052, '%'),
  0xb1: s(2, 'mV/s'),
  0xfc: s(0.01, 'kPa'),
  0xfd: s(0.001, 'kPa'),
  0xfe: s(0.25, 'Pa'),
};

const toSigned16 = (n: number) => (n >= 0x8000 ? n - 0x10000 : n);
// Seven significant digits removes floating-point noise such as 0.30000000000000004.
const tidy = (n: number) => Number(n.toPrecision(7));

/** One 16-bit raw field converted by its UASID. An unknown UASID gives the raw number and an empty unit. */
export function scaleValue(raw: number, uasid: number): { value: number; unit: string; known: boolean } {
  const sc = UASID_TABLE[uasid];
  if (!sc) return { value: raw, unit: '', known: false };
  const n = sc.signed ? toSigned16(raw) : raw;
  return { value: tidy(n * sc.scale + (sc.offset ?? 0)), unit: sc.unit, known: true };
}

/** Pass when the value is inside the limits, ends included. Null when either limit is missing. */
export function computePass(value: number, min: number | null, max: number | null): boolean | null {
  if (min === null || max === null) return null;
  return value >= min && value <= max;
}

// --- Plain names for the monitors ---

const bankSensor = (i: number) => `bank ${(i >> 2) + 1} sensor ${(i & 3) + 1}`;

function buildNames(): Record<number, string> {
  const n: Record<number, string> = {};
  for (let i = 0; i < 16; i++) {
    n[0x01 + i] = `Exhaust sensor, ${bankSensor(i)} (O2 sensor monitor)`;
    n[0x41 + i] = `Exhaust sensor heater, ${bankSensor(i)} (O2 sensor heater monitor)`;
  }
  for (let b = 1; b <= 4; b++) {
    n[0x20 + b] = `Exhaust cleaner, bank ${b} (Catalyst monitor)`;
    n[0x30 + b] = `Exhaust recycling, bank ${b} (EGR monitor)`;
    n[0x34 + b] = `Valve timing, bank ${b} (VVT monitor)`;
    n[0x60 + b] = `Exhaust cleaner heater, bank ${b} (Heated catalyst monitor)`;
    n[0x70 + b] = `Extra exhaust air, system ${b} (Secondary air monitor)`;
  }
  n[0x39] = 'Fuel tank leak test, 0.150 in hole (EVAP monitor)';
  n[0x3a] = 'Fuel tank leak test, 0.090 in hole (EVAP monitor)';
  n[0x3b] = 'Fuel tank leak test, 0.040 in hole (EVAP monitor)';
  n[0x3c] = 'Fuel tank leak test, 0.020 in hole (EVAP monitor)';
  n[0x3d] = 'Fuel vapour purge flow (EVAP purge flow monitor)';
  for (let b = 1; b <= 4; b++) n[0x80 + b] = `Fuel mixture control, bank ${b} (Fuel system monitor)`;
  n[0x85] = 'Turbo pressure, bank 1 (Boost pressure monitor)';
  n[0x86] = 'Turbo pressure, bank 2 (Boost pressure monitor)';
  n[0x90] = 'NOx trap, bank 1 (NOx absorber monitor)';
  n[0x91] = 'NOx trap, bank 2 (NOx absorber monitor)';
  n[0x98] = 'NOx exhaust cleaner, bank 1 (NOx catalyst monitor)';
  n[0x99] = 'NOx exhaust cleaner, bank 2 (NOx catalyst monitor)';
  n[0xa1] = 'Engine misfires, all cylinders (Misfire monitor)';
  for (let c = 1; c <= 12; c++) n[0xa1 + c] = `Engine misfires, cylinder ${c} (Misfire monitor)`;
  n[0xb0] = 'Soot filter, bank 1 (PM filter monitor)';
  n[0xb1] = 'Soot filter, bank 2 (PM filter monitor)';
  return n;
}

/** Plain name with the standard name in brackets, by monitor ID. IDs outside this list show as "Monitor 0xNN". */
export const MID_NAMES: Readonly<Record<number, string>> = buildNames();

export const midName = (mid: number) => MID_NAMES[mid] ?? `Monitor 0x${hex2(mid)}`;

/** A monitor ID that only lists the next block of monitor IDs (00, 20, 40 ... E0). */
export const isSupportMid = (mid: number) => mid % 0x20 === 0;

// --- Parsing ---

/**
 * The monitor IDs offered by a `06 <base>` reply (`46 <base> A B C D`), or null when the reply is not that: no data,
 * a negative response (`7F 06 ..`), or too short.
 */
export function parseSupportedMids(raw: string, base: number): number[] | null {
  const want = `46${hex2(base)}`;
  for (const block of replyBlocks(raw)) {
    if (!block.startsWith(want) || block.length < want.length + 8) continue;
    const bytes = [0, 1, 2, 3].map((i) => parseInt(block.slice(want.length + i * 2, want.length + i * 2 + 2), 16));
    const out: number[] = [];
    for (let i = 0; i < 32; i++) if (bytes[i >> 3] & (0x80 >> (i % 8))) out.push(base + i + 1);
    return out;
  }
  return null;
}

/**
 * The test records in a `06 <mid>` reply. Records that are cut short are dropped; a negative response, no data or a
 * reply for another monitor gives []. When one car unit sends several messages for the monitor, all are used and a
 * test number seen twice keeps its first record.
 */
export function parseMode06Records(raw: string, mid: number): Mode06Test[] {
  const head = `46${hex2(mid)}`;
  const seen = new Set<number>();
  const out: Mode06Test[] = [];
  for (const block of replyBlocks(raw)) {
    if (!block.startsWith(head)) continue;
    for (let at = head.length; at + 16 <= block.length; at += 16) {
      const b = Array.from({ length: 8 }, (_, i) => parseInt(block.slice(at + i * 2, at + i * 2 + 2), 16));
      const [tid, uasid] = b;
      if (seen.has(tid)) continue;
      seen.add(tid);
      const rawVal = b[2] * 256 + b[3];
      const rawMin = b[4] * 256 + b[5];
      const rawMax = b[6] * 256 + b[7];
      const known = UASID_TABLE[uasid] !== undefined;
      const value = scaleValue(rawVal, uasid);
      const min = scaleValue(rawMin, uasid).value;
      const max = scaleValue(rawMax, uasid).value;
      out.push({ tid, mid, name: midName(mid), value: value.value, min, max, unit: value.unit, pass: known ? computePass(value.value, min, max) : null });
    }
  }
  return out;
}

/** True when the reply is the car saying it does not do this request (`7F 06 ..`, "NO DATA" or an adapter error). */
export function isNotSupported(raw: string): boolean {
  return !replyBlocks(raw).some((b) => b.startsWith('46'));
}

// --- Margin ---

/**
 * How far a passing value is from failing, as a share of the allowed range: 0.5 is the middle of the range, 0 is on a limit,
 * negative is already outside. A lower limit of exactly 0 is treated as "no lower limit" (a count cannot go below it),
 * so a zero-count test is not called weak. Null when there are no usable limits or the test has an unknown scale.
 */
export function testMargin(t: Mode06Test): number | null {
  if (t.pass === null || t.min === null || t.max === null) return null;
  const lowOpen = t.min === 0;
  const lowGap = t.value - t.min;
  const highGap = t.max - t.value;
  if (lowOpen) return t.max > 0 ? highGap / t.max : null;
  if (t.max <= t.min) return null;
  return Math.min(lowGap, highGap) / (t.max - t.min);
}

/** A passing test that is within a tenth of its range of a limit. */
export const WEAK_MARGIN = 0.1;
export const isWeak = (t: Mode06Test): boolean => {
  const m = testMargin(t);
  return t.pass === true && m !== null && m < WEAK_MARGIN;
};

/** Worst first: failed, then closest to a limit, then tests with no margin last. */
export function sortWorstFirst(tests: readonly Mode06Test[]): Mode06Test[] {
  const key = (t: Mode06Test) => (t.pass === false ? -1 : (testMargin(t) ?? Infinity));
  return [...tests].sort((a, b) => key(a) - key(b) || a.mid - b.mid || a.tid - b.tid);
}

// --- Reading ---

/** The sort of `ask` the full check passes in: gives '' when one request goes unanswered. */
export type Ask = (cmd: string, timeoutMs?: number) => Promise<string>;

const NOT_SUPPORTED: Mode06Result = { supported: false, tests: [] };

/**
 * Reads the supported monitors and their records. A car that does not do Mode 06 gives `{ supported: false, tests: [] }`,
 * which is a normal answer, not an error. Stops asking after `budgetMs`, and reads at most `MAX_MIDS` monitors.
 */
export async function readMode06(ask: Ask, timeoutMs: number, budgetMs = MODE06_BUDGET_MS, now: () => number = Date.now): Promise<Mode06Result> {
  const deadline = now() + budgetMs;
  const mids: number[] = [];
  let range = parseSupportedMids(await ask('0600', timeoutMs), 0x00);
  if (!range) return NOT_SUPPORTED;
  for (let base = 0x00; ; base += 0x20) {
    mids.push(...range.filter((m) => !isSupportMid(m)));
    // The last bit of a block says whether another block follows.
    if (!range.includes(base + 0x20) || base >= 0xe0 || now() >= deadline) break;
    const next = parseSupportedMids(await ask(`06${hex2(base + 0x20)}`, timeoutMs), base + 0x20);
    if (!next) break;
    range = next;
  }
  const tests: Mode06Test[] = [];
  for (const mid of mids.slice(0, MAX_MIDS)) {
    if (now() >= deadline) break;
    tests.push(...parseMode06Records(await ask(`06${hex2(mid)}`, timeoutMs), mid));
  }
  return { supported: true, tests };
}
