import { ObdTransport } from '../ble/transport';
import type { DtcEntry } from '../dtc/dtcDatabase';
import { log } from '../log/logger';
import { decodeLive, LIVE_PIDS, replyFrom, MonitorStatus, parseCalibrationId, parseEcuName, parseMonitorStatus, parsePerformanceTracking, parseResponders, parseSupportedPids, parseVin, pidHex } from './fullCheck';
import { EXTRA_TIMEOUT_MS, FreezeFrame, readFreezeFrame } from './freezeRead';
import { readMode06 } from './mode06';
import type { Mode06Result } from './mode06Types';
import { isAdapterError, parseAdapterVoltage, parseDtcs } from './obdParser';
import { ScanError } from './scanError';
import { asScanError, connectAdapter, initAdapterOnce, makeAsk } from './session';

export type FullStepId = 'connect' | 'supported' | 'readiness' | 'mode06' | 'codes' | 'live' | 'info' | 'units' | 'modules';

export const FULL_STEPS: readonly { id: FullStepId; title: string }[] = [
  { id: 'connect', title: 'Connecting to your scanner' },
  { id: 'supported', title: 'Finding what your car can report' },
  { id: 'readiness', title: 'Checking the car’s self-tests' },
  { id: 'mode06', title: 'Checking how close parts are to failing' },
  { id: 'codes', title: 'Looking for problems' },
  { id: 'live', title: 'Reading the sensors' },
  { id: 'info', title: 'Reading the car’s identity' },
  { id: 'units', title: 'Listing the control units that answered' },
  { id: 'modules', title: 'Asking the car’s other computers for their problems' },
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
  /** Mode 06 test results. Filled by the Mode 06 plan. */
  mode06?: import('./mode06Types').Mode06Result;
  /** What the VIN says about the car. Filled by the VIN plan. */
  vinInfo?: import('../vehicle/vinTypes').VinInfo;
  /** The car's other computers (brakes, airbags, dashboard and so on) and the problems each one keeps. Absent when they were not read. */
  modules?: import('./modulesScan').ModulesResult;
  /** Why the other computers were not read, when they were asked for and it failed. */
  modulesNote?: string;
  /** Spare, for anything unforeseen. */
  extra?: Record<string, unknown>;
}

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
  /** Fires when the owner leaves the screen: the check stops and lets go of the adapter. */
  leave?: AbortSignal,
): Promise<FullCheckResult> {
  try {
    log('scan', 'full check started');
    onStep('connect');
    await connectAdapter(t, 'full check');
    await initAdapterOnce(t);

    // After three requests in a row go unanswered, the link is treated as lost.
    const ask = makeAsk(t, 3, EXTRA_TIMEOUT_MS, leave);
    // Headers on, so each reply says which control unit sent it. Without them two units' replies are mixed together, and the
    // engine computer's readings, identity and self-tests could be taken from the gearbox computer's answer instead.
    await ask('ATH1');
    const askUnit = async (command: string, timeoutMs?: number) => replyFrom(await ask(command, timeoutMs), 'engine');

    onStep('supported');
    const first = await askUnit('0100', FIRST_REQUEST_MS);
    if (isAdapterError(first)) throw new ScanError('init', 'Adapter could not reach the car');
    const supported: number[] = [];
    let range = parseSupportedPids(first, 0x00);
    for (const base of [0x00, 0x20, 0x40, 0x60]) {
      if (base > 0) range = parseSupportedPids(await askUnit(`01${pidHex(base)}`), base);
      if (!range) break;
      supported.push(...range);
      // The last PID of a range says whether another range follows.
      if (!range.includes(base + 0x20)) break;
    }
    log('scan', `full check supported: ${supported.length} readings`);

    onStep('readiness');
    const status = parseMonitorStatus(await askUnit('0101'));

    onStep('mode06');
    // Many cars do not do Mode 06. That is a normal answer, so nothing here may fail the check (only a lost link or Leave does).
    let mode06: Mode06Result | undefined;
    try {
      mode06 = await readMode06(askUnit, EXTRA_TIMEOUT_MS);
    } catch (e) {
      if (e instanceof ScanError) throw e;
      log('scan', `full check mode 06 skipped: ${(e as Error).message}`);
      mode06 = { supported: false, tests: [] };
    }
    log('scan', `full check mode 06: ${mode06.supported ? `${mode06.tests.length} tests` : 'not supported'}`);

    onStep('codes');
    // Every unit's own list of codes, one message per unit.
    const toEntries = (raw: string, header: string) => parseDtcs(replyFrom(raw, 'all'), header).map((c) => lookup(c));
    const stored = toEntries(await ask('03'), '43');
    const pending = toEntries(await ask('07'), '47');
    const permanent = toEntries(await ask('0A'), '4A');
    // Also when the warning light is on but no code is saved: the car may still hold a frame.
    // The freeze frame reader sends its own requests and reads them without headers.
    await ask('ATH0');
    const freeze = stored.length > 0 || status?.milOn ? await readFreezeFrame(t) : null;
    await ask('ATH1');
    log('scan', `full check codes: stored ${stored.length}, pending ${pending.length}, permanent ${permanent.length}`);

    onStep('live');
    const wanted = LIVE_PIDS.filter((p) => (supported.length > 0 ? supported.includes(p.pid) : BASIC_PIDS.includes(p.pid)));
    const live: LiveReading[] = [];
    for (const p of wanted) {
      const value = decodeLive(await askUnit(`01${pidHex(p.pid)}`), p);
      if (value !== null) live.push({ pid: p.pid, label: p.label, standard: p.standard, unit: p.unit, value });
    }

    onStep('info');
    const vin = parseVin(await askUnit('0902', INFO_TIMEOUT_MS));
    const calibrationId = parseCalibrationId(await askUnit('0904', INFO_TIMEOUT_MS));
    const ecuName = parseEcuName(await askUnit('090A', INFO_TIMEOUT_MS));
    const tracking = parsePerformanceTracking(await askUnit('0908', INFO_TIMEOUT_MS));
    const batteryVolts = parseAdapterVoltage(await ask('ATRV'));
    const extra: Record<string, unknown> = {};
    if (ecuName) extra.ecuName = ecuName;
    if (tracking) extra.performanceTracking = tracking;

    onStep('units');
    // Headers are still on, so each reply starts with the address of the unit that sent it.
    const responders = parseResponders(await ask('0100', EXTRA_TIMEOUT_MS));
    await ask('ATH0');

    log('scan', `full check done: ${live.length} readings, VIN ${vin ?? 'none'}, units ${responders.join(' ') || 'unknown'}`);
    return { timestamp: Date.now(), vin, calibrationId, supported, status, stored, pending, permanent, freeze, live, responders, batteryVolts, mode06, ...(Object.keys(extra).length > 0 && { extra }) };
  } catch (e) {
    log('scan', `full check failed: ${(e as Error).name}: ${(e as Error).message}`);
    throw asScanError(e);
  } finally {
    await t.disconnect().catch(() => {});
  }
}
