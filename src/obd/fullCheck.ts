/** Everything the Full check reads beyond a normal scan, and what it means in plain words. All pure. */
import { log, visible } from '../log/logger';
import { dataBytes } from './obdParser';

const bit = (byte: number, n: number) => (byte & (1 << n)) !== 0;

// --- Which live readings the car offers (Mode 01, PIDs 00, 20, 40, 60) ---

/** Reads the four bytes of a "supported PIDs" reply into the PID numbers it offers. `base` is 0x00, 0x20, 0x40 or 0x60. */
export function parseSupportedPids(raw: string, base: number): number[] | null {
  const b = dataBytes(raw, `41${base.toString(16).padStart(2, '0').toUpperCase()}`);
  if (!b || b.length < 4) return null;
  const out: number[] = [];
  for (let i = 0; i < 32; i++) if (bit(b[Math.floor(i / 8)], 7 - (i % 8))) out.push(base + i + 1);
  return out;
}

// --- Readiness monitors (Mode 01, PID 01) ---

export interface Monitor {
  /** The plain name shown to the owner. */
  name: string;
  /** The standard name, as a mechanic or a scan tool says it. */
  standard: string;
  /** True when the car has finished this self-test since its codes were last cleared. */
  ready: boolean;
}

export interface MonitorStatus {
  /** The check-engine light is on. */
  milOn: boolean;
  /** Number of confirmed fault codes. */
  codeCount: number;
  /** A diesel (compression ignition) engine reports different tests than a petrol one. */
  diesel: boolean;
  /** Only the tests this car supports are listed. */
  monitors: Monitor[];
}

// Each test as [plain name, standard name], in the order of the bits.
const PETROL_TESTS: readonly (readonly [string, string])[] = [
  ['Exhaust cleaner (catalytic converter)', 'Catalyst'],
  ['Exhaust cleaner heater', 'Heated catalyst'],
  ['Fuel tank vapour leak test', 'Evaporative system (EVAP)'],
  ['Extra air for the exhaust', 'Secondary air system'],
  ['Air conditioning gas', 'A/C refrigerant'],
  ['Exhaust sensors', 'Oxygen sensor'],
  ['Exhaust sensor heaters', 'Oxygen sensor heater'],
  ['Exhaust recycling (EGR)', 'EGR / VVT system'],
];
const DIESEL_TESTS: readonly (readonly [string, string])[] = [
  ['Diesel exhaust cleaner', 'NMHC catalyst'],
  ['Diesel exhaust treatment (AdBlue)', 'NOx / SCR aftertreatment'],
  ['(reserved)', '(reserved)'],
  ['Turbo pressure', 'Boost pressure'],
  ['(reserved)', '(reserved)'],
  ['Exhaust sensors', 'Exhaust gas sensor'],
  ['Soot filter (DPF)', 'PM filter'],
  ['Exhaust recycling (EGR)', 'EGR / VVT system'],
];
// The three tests the car runs all the time, as [plain name, standard name].
const CONTINUOUS_TESTS: readonly (readonly [string, string])[] = [
  ['Engine misfires', 'Misfire'],
  ['Fuel mixture', 'Fuel system'],
  ['Engine parts', 'Comprehensive components'],
];

/** Reads the readiness reply (`41 01 A B C D`). Null when the reply has no data. */
export function parseMonitorStatus(raw: string): MonitorStatus | null {
  const b = dataBytes(raw, '4101');
  if (!b || b.length < 4) return null;
  const [a, bb, c, d] = b;
  const diesel = bit(bb, 3);
  const monitors: Monitor[] = [];
  // The three continuous tests: supported flags in the low bits of B, "not complete" flags in bits 4 to 6.
  CONTINUOUS_TESTS.forEach(([name, standard], i) => {
    if (bit(bb, i)) monitors.push({ name, standard, ready: !bit(bb, 4 + i) });
  });
  // The other tests: supported in C, "not complete" in D, one bit each.
  (diesel ? DIESEL_TESTS : PETROL_TESTS).forEach(([name, standard], i) => {
    if (name !== '(reserved)' && bit(c, i)) monitors.push({ name, standard, ready: !bit(d, i) });
  });
  return { milOn: bit(a, 7), codeCount: a & 0x7f, diesel, monitors };
}

/** One plain line on readiness, for the screen and the report. */
export function readinessSummary(s: MonitorStatus): string {
  if (s.monitors.length === 0) return 'This car does not report its own health tests.';
  const notReady = s.monitors.filter((m) => !m.ready);
  if (notReady.length === 0) return `All ${s.monitors.length} health tests are finished. The car is ready for a pollution (PUC) test.`;
  return `${s.monitors.length - notReady.length} of ${s.monitors.length} health tests are finished. Still to finish: ${notReady.map((m) => m.name.toLowerCase()).join(', ')}. If the battery was disconnected or problems were erased, drive normally for a few days so the car can finish them before a PUC test.`;
}

/** The same line in the standard words, for reports a mechanic reads. */
export function readinessSummaryStandard(s: MonitorStatus): string {
  if (s.monitors.length === 0) return 'The car does not report readiness monitors.';
  const notReady = s.monitors.filter((m) => !m.ready);
  if (notReady.length === 0) return `All ${s.monitors.length} readiness monitors are complete.`;
  return `${s.monitors.length - notReady.length} of ${s.monitors.length} readiness monitors are complete. Not complete: ${notReady.map((m) => m.standard).join(', ')}.`;
}

// --- More live readings ---

export interface LivePid {
  pid: number;
  /** The plain name shown to the owner. */
  label: string;
  /** The standard name, as a scan tool says it. */
  standard: string;
  unit: string;
  decode: (bytes: number[]) => number | null;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const A = (f: (a: number) => number) => (b: number[]) => (b.length >= 1 ? round1(f(b[0])) : null);
const AB = (f: (a: number, b: number) => number) => (b: number[]) => (b.length >= 2 ? round1(f(b[0], b[1])) : null);

/** The extra live readings worth showing, when the car offers them. Standard SAE J1979 formulas. */
export const LIVE_PIDS: readonly LivePid[] = [
  { pid: 0x04, label: 'How hard the engine is working', standard: 'Calculated engine load', unit: '%', decode: A((a) => (a * 100) / 255) },
  { pid: 0x05, label: 'Engine temperature', standard: 'Engine coolant temperature', unit: '°C', decode: A((a) => a - 40) },
  { pid: 0x06, label: 'Fuel mixture correction (quick)', standard: 'Short-term fuel trim, bank 1', unit: '%', decode: A((a) => (a * 100) / 128 - 100) },
  { pid: 0x07, label: 'Fuel mixture correction (learned)', standard: 'Long-term fuel trim, bank 1', unit: '%', decode: A((a) => (a * 100) / 128 - 100) },
  { pid: 0x0a, label: 'Fuel pressure', standard: 'Fuel pressure', unit: 'kPa', decode: A((a) => a * 3) },
  { pid: 0x0b, label: 'Air pressure going into the engine', standard: 'Intake manifold absolute pressure', unit: 'kPa', decode: A((a) => a) },
  { pid: 0x0c, label: 'Engine speed', standard: 'Engine RPM', unit: 'rpm', decode: AB((a, b) => Math.floor((a * 256 + b) / 4)) },
  { pid: 0x0d, label: 'Driving speed', standard: 'Vehicle speed', unit: 'km/h', decode: A((a) => a) },
  { pid: 0x0e, label: 'Spark timing', standard: 'Timing advance', unit: '°', decode: A((a) => a / 2 - 64) },
  { pid: 0x0f, label: 'Temperature of the air going in', standard: 'Intake air temperature', unit: '°C', decode: A((a) => a - 40) },
  { pid: 0x10, label: 'Air flowing into the engine', standard: 'Mass air flow rate', unit: 'g/s', decode: AB((a, b) => (a * 256 + b) / 100) },
  { pid: 0x11, label: 'How far the accelerator is open', standard: 'Throttle position', unit: '%', decode: A((a) => (a * 100) / 255) },
  { pid: 0x14, label: 'Exhaust sensor 1 (before the cleaner)', standard: 'O2 sensor 1 voltage (bank 1, sensor 1)', unit: 'V', decode: A((a) => a / 200) },
  { pid: 0x15, label: 'Exhaust sensor 2 (after the cleaner)', standard: 'O2 sensor 2 voltage (bank 1, sensor 2)', unit: 'V', decode: A((a) => a / 200) },
  { pid: 0x1f, label: 'Time since the engine started', standard: 'Run time since engine start', unit: 's', decode: AB((a, b) => a * 256 + b) },
  { pid: 0x21, label: 'Distance driven with the warning light on', standard: 'Distance traveled with MIL on', unit: 'km', decode: AB((a, b) => a * 256 + b) },
  { pid: 0x2f, label: 'Fuel level', standard: 'Fuel tank level input', unit: '%', decode: A((a) => (a * 100) / 255) },
  { pid: 0x30, label: 'Engine warm-ups since problems were last erased', standard: 'Warm-ups since codes cleared', unit: '', decode: A((a) => a) },
  { pid: 0x31, label: 'Distance since problems were last erased', standard: 'Distance traveled since codes cleared', unit: 'km', decode: AB((a, b) => a * 256 + b) },
  { pid: 0x33, label: 'Air pressure outside', standard: 'Absolute barometric pressure', unit: 'kPa', decode: A((a) => a) },
  { pid: 0x3c, label: 'Exhaust cleaner temperature (front)', standard: 'Catalyst temperature, bank 1 sensor 1', unit: '°C', decode: AB((a, b) => (a * 256 + b) / 10 - 40) },
  { pid: 0x3e, label: 'Exhaust cleaner temperature (rear)', standard: 'Catalyst temperature, bank 1 sensor 2', unit: '°C', decode: AB((a, b) => (a * 256 + b) / 10 - 40) },
  { pid: 0x42, label: 'Car computer voltage', standard: 'Control module voltage', unit: 'V', decode: AB((a, b) => (a * 256 + b) / 1000) },
  { pid: 0x46, label: 'Outside air temperature', standard: 'Ambient air temperature', unit: '°C', decode: A((a) => a - 40) },
  { pid: 0x5c, label: 'Oil temperature', standard: 'Engine oil temperature', unit: '°C', decode: A((a) => a - 40) },
];

export const pidHex = (pid: number) => pid.toString(16).padStart(2, '0').toUpperCase();

/** Decodes one live reading from a Mode 01 reply, or null when the car had nothing to give. */
export function decodeLive(raw: string, p: LivePid): number | null {
  const b = dataBytes(raw, `41${pidHex(p.pid)}`);
  let value = b ? p.decode(b) : null;
  // A control unit that does not own this reading (a gearbox computer, say) can answer 0. A car's supply is never under 6 V or over 20 V.
  if (p.pid === 0x42 && value !== null && (value < 6 || value > 20)) value = null;
  // The raw reply next to what we made of it, so it can be set against another app's reading of the same PID.
  log('data', `01${pidHex(p.pid)} ${p.label} (${p.standard}) raw "${visible(raw.trim())}" -> ${value === null ? 'no value' : `${value} ${p.unit}`}`);
  return value;
}

/** A fuel mixture correction this far from zero means the engine was adding or cutting a lot of fuel to make up for something. */
export const TRIM_WARN = 10;

// --- Vehicle information (Mode 09) ---

const printable = (bytes: number[]) =>
  bytes
    .filter((n) => n >= 0x20 && n < 0x7f)
    .map((n) => String.fromCharCode(n))
    .join('')
    .trim();

/**
 * Splits a raw adapter reply into messages, one hex string each. Frame prefixes ("0:", "1:") and the multi-frame
 * length line ("014") are dropped; when a length line is present the message is cut to that many bytes, which
 * removes padding. Lines that are not hex at all ("NO DATA", "SEARCHING...") are ignored.
 */
export function replyBlocks(raw: string): string[] {
  const blocks: { hex: string; length: number | null }[] = [];
  for (const line of raw.toUpperCase().split(/[\r\n]+/)) {
    const l = line.trim();
    if (l === '' || l === '>' || /[^0-9A-F: ]/.test(l)) continue;
    if (/^[0-9A-F]{3}$/.test(l)) {
      blocks.push({ hex: '', length: parseInt(l, 16) });
      continue;
    }
    const framed = /^[0-9A-F]:/.test(l);
    const hex = l.replace(/^[0-9A-F]:/, '').replace(/[^0-9A-F]/g, '');
    if (framed && blocks.length > 0) blocks[blocks.length - 1].hex += hex;
    else blocks.push({ hex, length: null });
  }
  return blocks.map((b) => (b.length === null ? b.hex : b.hex.slice(0, b.length * 2)));
}

/** Frame prefixes ("0:", "1:") and the multi-frame length line are dropped, then the bytes after `49 <pid> <count>` are read as text. */
function infoText(raw: string, pid: '02' | '04' | '0A'): string | null {
  const hex = replyBlocks(raw).join('');
  const i = hex.indexOf(`49${pid}`);
  if (i < 0) return null;
  const bytes: number[] = [];
  // Skip the message type, the PID and the item count.
  for (let k = i + 6; k + 2 <= hex.length; k += 2) bytes.push(parseInt(hex.slice(k, k + 2), 16));
  const text = printable(bytes);
  return text === '' ? null : text;
}

/** The 17-character VIN from a Mode 09 PID 02 reply, or null when the car did not give a plausible one. */
export function parseVin(raw: string): string | null {
  const text = infoText(raw, '02');
  if (!text) return null;
  const vin = text.replace(/[^A-Z0-9]/g, '').slice(0, 17);
  return /^[A-HJ-NPR-Z0-9]{17}$/.test(vin) ? vin : null;
}

/** The software (calibration) identifier from a Mode 09 PID 04 reply, or null. */
export function parseCalibrationId(raw: string): string | null {
  return infoText(raw, '04');
}

/** The name of the engine control unit from a Mode 09 PID 0A reply (for example "ECM-EngineControl"), or null. */
export function parseEcuName(raw: string): string | null {
  return infoText(raw, '0A');
}

export interface PerformanceTracking {
  /** How many times the car's self-tests ran their "conditions met" count (OBDCOND). */
  obdConditions: number;
  /** How many engine starts the counters have been running for (IGNCNTR). */
  ignitionCycles: number;
}

/**
 * In-use performance tracking for petrol engines (Mode 09 PID 08): `49 08 <count> <count x 2 bytes>`. Only the first two
 * counters, OBDCOND and IGNCNTR, are read; the rest need the car's own test list to mean anything. Null unless the reply
 * is whole and holds at least those two.
 */
export function parsePerformanceTracking(raw: string): PerformanceTracking | null {
  const hex = replyBlocks(raw).join('');
  const i = hex.indexOf('4908');
  if (i < 0) return null;
  const b: number[] = [];
  for (let k = i + 4; k + 2 <= hex.length; k += 2) b.push(parseInt(hex.slice(k, k + 2), 16));
  if (b.length < 1 || b[0] < 2 || b.length < 1 + b[0] * 2) return null;
  return { obdConditions: b[1] * 256 + b[2], ignitionCycles: b[3] * 256 + b[4] };
}

// --- Replies from several control units ---

/** Response addresses of the engine computer: 11-bit and 29-bit. */
export const ENGINE_ADDRESSES: readonly string[] = ['7E8', '18DAF110'];

// A frame printed with headers on: the sender's address, then 2 to 8 data bytes.
const ADDRESSED_FRAME = /^([0-9A-F]{8}|[0-9A-F]{3})((?:\s+[0-9A-F]{2}){2,8})$/;

/**
 * Splits a reply read with headers on into one message per control unit: "7E8 06 41 00 98 3B 80 13" becomes
 * { address: "7E8", hex: "41 00 98 3B 80 13" }. Several frames from one unit (first frame, then "21", "22" ...) are joined
 * and cut to the length the unit promised, and "response pending" notes are dropped. Without headers the frames of two
 * units are interleaved and cannot be told apart, which is why the check reads with headers on.
 */
export function unitPayloads(raw: string): { address: string; hex: string }[] {
  const units = new Map<string, { bytes: number[]; expected: number | null }>();
  for (const line of raw.toUpperCase().split(/[\r\n]+/)) {
    const m = ADDRESSED_FRAME.exec(line.trim());
    if (!m) continue;
    const b = m[2].trim().split(/\s+/).map((h) => parseInt(h, 16));
    let u = units.get(m[1]);
    if (!u) units.set(m[1], (u = { bytes: [], expected: null }));
    const kind = b[0] >> 4;
    if (kind === 0) {
      const single = b.slice(1, 1 + (b[0] & 0xf));
      if (single[0] === 0x7f && single[2] === 0x78) continue;
      u.bytes.push(...single);
    } else if (kind === 1) {
      u.expected = ((b[0] & 0xf) << 8) | b[1];
      u.bytes.push(...b.slice(2));
    } else if (kind === 2) u.bytes.push(...b.slice(1));
  }
  return [...units].map(([address, u]) => ({
    address,
    hex: u.bytes
      .slice(0, u.expected ?? u.bytes.length)
      .map((n) => n.toString(16).padStart(2, '0').toUpperCase())
      .join(' '),
  }));
}

/**
 * One message from a headers-on reply, in the plain form the parsers read. `engine` takes the engine computer's answer
 * (or the first unit's when it did not answer); `all` gives every unit's message on its own line, for fault codes.
 * A reply with no addressed frames ("NO DATA", an error, a headers-off reply) comes back unchanged.
 */
export function replyFrom(raw: string, which: 'engine' | 'all'): string {
  const units = unitPayloads(raw);
  if (units.length === 0) return raw;
  if (which === 'all') return units.map((u) => u.hex).join('\r');
  return (units.find((u) => ENGINE_ADDRESSES.includes(u.address)) ?? units[0]).hex;
}

// --- Which control units answered ---

/** The addresses of the control units that answered a request sent with headers on: "7E8", "7E9", or the 29-bit form. */
export function parseResponders(raw: string): string[] {
  const out = new Set<string>();
  for (const line of raw.toUpperCase().split(/[\r\n]+/)) {
    const l = line.trim();
    const eleven = /^(7E[89A-F])\b/.exec(l);
    const twentyNine = /^18DAF1([0-9A-F]{2})\b/.exec(l);
    if (eleven) out.add(eleven[1]);
    else if (twentyNine) out.add(`18DAF1${twentyNine[1]}`);
  }
  return [...out];
}

/** What the usual response addresses are called. */
export function responderName(address: string): string {
  const names: Record<string, string> = { '7E8': 'Engine computer', '7E9': 'Gearbox computer' };
  return names[address] ?? 'Another car computer';
}

/** The standard name for the same unit. */
export function responderStandardName(address: string): string {
  const names: Record<string, string> = { '7E8': 'Engine control unit (ECU)', '7E9': 'Transmission control unit (TCU)' };
  return names[address] ?? 'Control unit';
}
