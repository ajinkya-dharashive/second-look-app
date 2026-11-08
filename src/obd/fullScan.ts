import { ObdTransport, TransportError } from '../ble/transport';
import type { DtcEntry } from '../dtc/dtcDatabase';
import { log } from '../log/logger';
import { decodeLive, LIVE_PIDS, MonitorStatus, parseCalibrationId, parseMonitorStatus, parseResponders, parseSupportedPids, parseVin, pidHex } from './fullCheck';
import { EXTRA_TIMEOUT_MS, FreezeFrame, readFreezeFrame } from './freezeRead';
import { isAdapterError, parseAdapterVoltage, parseDtcs } from './obdParser';
import { ScanError } from './scanError';

export type FullStepId = 'connect' | 'supported' | 'readiness' | 'codes' | 'live' | 'info' | 'units';

export const FULL_STEPS: readonly { id: FullStepId; title: string }[] = [
  { id: 'connect', title: 'Connecting to your scanner' },
  { id: 'supported', title: 'Finding what your car can report' },
  { id: 'readiness', title: 'Checking the car’s self-tests' },
  { id: 'codes', title: 'Looking for problems' },
  { id: 'live', title: 'Reading the sensors' },
  { id: 'info', title: 'Reading the car’s identity' },
  { id: 'units', title: 'Listing the control units that answered' },
];

export interface LiveReading {
  pid: number;
  /** Plain name, and the standard name beside it. */
  label: string;
  standard: string;
  unit: string;
  value: number;
}

export interface FullCheckResult {
  timestamp: number;
  vin: string | null;
  calibrationId: string | null;
  /** The live readings the car says it can give, as PID numbers. */
  supported: number[];
  status: MonitorStatus | null;
  stored: DtcEntry[];
  pending: DtcEntry[];
  permanent: DtcEntry[];
  freeze: FreezeFrame | null;
  live: LiveReading[];
  /** Addresses of the control units that answered, such as 7E8. */
  responders: string[];
  /** Battery voltage as the adapter measures it, or null. */
  batteryVolts: number | null;
}

const INIT_COMMANDS = ['ATZ', 'ATE0', 'ATL0', 'ATSP0'];
// The first request to the car can take a while, because the adapter is still finding the car's protocol.
const FIRST_REQUEST_MS = 8000;
// Vehicle information arrives over several messages.
const INFO_TIMEOUT_MS = 5000;
// The readings tried when the car does not list what it supports.
const BASIC_PIDS = [0x04, 0x05, 0x0c, 0x0d, 0x0f, 0x11];

/**
 * Everything the standard OBD-II interface can read, in one go: what the car offers, its self-tests, all three
 * kinds of fault code, the sensors, its identity and which control units answered. Read-only: nothing is sent that
 * changes or clears anything. `lookup` turns a code into its description.
 */
export async function runFullCheck(
  t: ObdTransport,
  lookup: (code: string) => DtcEntry,
  onStep: (step: FullStepId) => void = () => {},
): Promise<FullCheckResult> {
  try {
    log('scan', 'full check started');
    onStep('connect');
    try {
      await t.connect();
    } catch (e) {
      log('scan', `full check connect error: ${(e as Error).name}: ${(e as Error).message}`);
      if (e instanceof Error && e.name === 'BlePermissionError') throw new ScanError('permission', 'Bluetooth permission denied');
      throw new ScanError('connect', 'Device not found');
    }
    for (const cmd of INIT_COMMANDS) {
      const reply = await t.send(cmd);
      if (cmd !== 'ATZ' && !reply.toUpperCase().includes('OK')) throw new ScanError('init', 'Adapter did not respond');
    }

    // After three requests in a row go unanswered, the link is treated as lost.
    let misses = 0;
    const ask = async (cmd: string, timeout = EXTRA_TIMEOUT_MS): Promise<string> => {
      try {
        const reply = await t.send(cmd, timeout);
        misses = 0;
        return reply;
      } catch (e) {
        if (!(e instanceof TransportError)) throw e;
        if (++misses >= 3) throw new ScanError('lost', e.message);
        return '';
      }
    };

    onStep('supported');
    const first = await ask('0100', FIRST_REQUEST_MS);
    if (isAdapterError(first)) throw new ScanError('init', 'Adapter could not reach the car');
    const supported: number[] = [];
    let range = parseSupportedPids(first, 0x00);
    for (const base of [0x00, 0x20, 0x40, 0x60]) {
      if (base > 0) range = parseSupportedPids(await ask(`01${pidHex(base)}`), base);
      if (!range) break;
      supported.push(...range);
      // The last PID of a range says whether another range follows.
      if (!range.includes(base + 0x20)) break;
    }
    log('scan', `full check supported: ${supported.length} readings`);

    onStep('readiness');
    const status = parseMonitorStatus(await ask('0101'));

    onStep('codes');
    const toEntries = (raw: string, header: string) => parseDtcs(raw, header).map((c) => lookup(c));
    const stored = toEntries(await ask('03'), '43');
    const pending = toEntries(await ask('07'), '47');
    const permanent = toEntries(await ask('0A'), '4A');
    const freeze = stored.length > 0 ? await readFreezeFrame(t) : null;
    log('scan', `full check codes: stored ${stored.length}, pending ${pending.length}, permanent ${permanent.length}`);

    onStep('live');
    const wanted = LIVE_PIDS.filter((p) => (supported.length > 0 ? supported.includes(p.pid) : BASIC_PIDS.includes(p.pid)));
    const live: LiveReading[] = [];
    for (const p of wanted) {
      const value = decodeLive(await ask(`01${pidHex(p.pid)}`), p);
      if (value !== null) live.push({ pid: p.pid, label: p.label, standard: p.standard, unit: p.unit, value });
    }

    onStep('info');
    const vin = parseVin(await ask('0902', INFO_TIMEOUT_MS));
    const calibrationId = parseCalibrationId(await ask('0904', INFO_TIMEOUT_MS));
    const batteryVolts = parseAdapterVoltage(await ask('ATRV'));

    onStep('units');
    // With headers on, each reply starts with the address of the unit that sent it.
    await ask('ATH1');
    const responders = parseResponders(await ask('0100', EXTRA_TIMEOUT_MS));
    await ask('ATH0');

    log('scan', `full check done: ${live.length} readings, VIN ${vin ?? 'none'}, units ${responders.join(' ') || 'unknown'}`);
    return { timestamp: Date.now(), vin, calibrationId, supported, status, stored, pending, permanent, freeze, live, responders, batteryVolts };
  } catch (e) {
    log('scan', `full check failed: ${(e as Error).name}: ${(e as Error).message}`);
    if (e instanceof ScanError) throw e;
    if (e instanceof TransportError) throw new ScanError('lost', e.message);
    throw e;
  } finally {
    await t.disconnect().catch(() => {});
  }
}
