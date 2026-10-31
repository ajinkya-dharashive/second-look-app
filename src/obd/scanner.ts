import { ObdTransport, TransportError } from '../ble/transport';
import { DtcEntry, lookupDtc } from '../dtc/dtcDatabase';
import { ScanStepId } from './scanSteps';
import { log } from '../log/logger';
import {
  parseAdapterVoltage,
  parseControlModuleVoltage,
  parseCoolantTemp,
  parseDtcs,
  parseFreezeCoolant,
  parseFreezeDtc,
  parseFreezeLoad,
  parseFreezeRpm,
  parseFreezeSpeed,
  parseFreezeTrim,
  isAdapterError,
  parseRpm,
  parseSpeed,
} from './obdParser';

export interface LiveData {
  rpm: number | null;
  coolantC: number | null;
  speedKmh: number | null;
}

/** What the car recorded at the moment a code was stored. Not every car keeps one. */
export interface FreezeFrame {
  /** The code that caused it. */
  code: string;
  rpm: number | null;
  coolantC: number | null;
  speedKmh: number | null;
  loadPct: number | null;
  /** Fuel trims in percent; positive means the engine was adding fuel. */
  shortTrimPct: number | null;
  longTrimPct: number | null;
}

export interface ScanResult {
  timestamp: number;
  /** Vehicle label at scan time, so old runs still say which car they were. */
  vehicle?: string | null;
  /** Id of the vehicle scanned. Absent on scans saved before multiple vehicles existed. */
  vehicleId?: string;
  codes: DtcEntry[];
  live: LiveData;
  /** Faults the car has seen but not yet confirmed, so no warning light yet. Absent on older scans. */
  pending?: DtcEntry[];
  /** Absent on older scans, or when the car kept none. */
  freeze?: FreezeFrame | null;
}

export type ScanErrorKind = 'connect' | 'init' | 'lost' | 'permission' | 'refused';

export class ScanError extends Error {
  constructor(
    public readonly kind: ScanErrorKind,
    message: string,
  ) {
    super(message);
    this.name = 'ScanError';
  }
}

const INIT_COMMANDS = ['ATZ', 'ATE0', 'ATL0', 'ATSP0'];

async function initAdapter(t: ObdTransport): Promise<boolean> {
  for (const cmd of INIT_COMMANDS) {
    const reply = await t.send(cmd);
    // ATZ answers with the adapter banner, not OK.
    if (cmd !== 'ATZ' && !reply.toUpperCase().includes('OK')) {
      log('scan', `init: ${cmd} did not answer OK`);
      return false;
    }
  }
  return true;
}

async function readLive(t: ObdTransport): Promise<LiveData> {
  const rpm = parseRpm(await t.send('010C'));
  const coolantC = parseCoolantTemp(await t.send('0105'));
  const speedKmh = parseSpeed(await t.send('010D'));
  return { rpm, coolantC, speedKmh };
}

// Extras are optional, so a car that does not know them must not slow the scan down for long.
const EXTRA_TIMEOUT_MS = 2500;

/** Mode 07: faults seen once but not yet confirmed. Any failure just means none are shown. */
async function readPending(t: ObdTransport, stored: string[], make?: string): Promise<DtcEntry[]> {
  try {
    const codes = parseDtcs(await t.send('07', EXTRA_TIMEOUT_MS), '47').filter((c) => !stored.includes(c));
    return codes.map((c) => lookupDtc(c, make));
  } catch {
    return [];
  }
}

/** Mode 02: the engine readings saved when the first code was stored. Null when the car has none. */
async function readFreezeFrame(t: ObdTransport): Promise<FreezeFrame | null> {
  try {
    const code = parseFreezeDtc(await t.send('0202', EXTRA_TIMEOUT_MS));
    if (!code) return null;
    const ask = (pid: string) => t.send(`02${pid}00`, EXTRA_TIMEOUT_MS);
    return {
      code,
      rpm: parseFreezeRpm(await ask('0C')),
      coolantC: parseFreezeCoolant(await ask('05')),
      speedKmh: parseFreezeSpeed(await ask('0D')),
      loadPct: parseFreezeLoad(await ask('04')),
      shortTrimPct: parseFreezeTrim(await ask('06'), '06'),
      longTrimPct: parseFreezeTrim(await ask('07'), '07'),
    };
  } catch {
    return null;
  }
}

/** One full scan cycle: connect, wake the car's computer (retried once), read codes, read live data, look the codes up. */
export async function runScan(
  t: ObdTransport,
  onStatus: (step: ScanStepId) => void = () => {},
  /** The vehicle's make, so a code only its maker defines can say whose manual to check. */
  make?: string,
): Promise<ScanResult> {
  try {
    log('scan', 'scan started');
    onStatus('connect');
    try {
      await t.connect();
    } catch (e) {
      log('scan', `connect error: ${(e as Error).name}: ${(e as Error).message}`);
      if (e instanceof Error && e.name === 'BlePermissionError') {
        throw new ScanError('permission', 'Bluetooth permission denied');
      }
      throw new ScanError('connect', 'Device not found');
    }

    onStatus('wake');
    if (!(await initAdapter(t)) && !(await initAdapter(t))) {
      throw new ScanError('init', 'Adapter did not respond');
    }

    onStatus('codes');
    // An empty Mode 03 reply is "no codes", not an error.
    const codesReply = await t.send('03');
    // "Unable to connect" and bus errors mean the car was never read, which must not look like a clean car.
    if (isAdapterError(codesReply)) throw new ScanError('init', 'Adapter could not reach the car');
    const codes = parseDtcs(codesReply).map((c) => lookupDtc(c, make));
    log('scan', `codes: ${codes.length === 0 ? 'none' : codes.map((c) => c.code).join(' ')}`);

    let live: LiveData = { rpm: null, coolantC: null, speedKmh: null };
    onStatus('live');
    try {
      live = await readLive(t);
    } catch (e) {
      if (e instanceof TransportError) throw e;
    }
    log('scan', `live: rpm ${live.rpm}, coolant ${live.coolantC}, speed ${live.speedKmh}`);

    const pending = await readPending(t, codes.map((c) => c.code), make);
    const freeze = codes.length > 0 ? await readFreezeFrame(t) : null;
    log('scan', `pending: ${pending.length === 0 ? 'none' : pending.map((c) => c.code).join(' ')}; freeze frame: ${freeze ? freeze.code : 'none'}`);

    return { timestamp: Date.now(), codes, live, pending, freeze };
  } catch (e) {
    log('scan', `scan failed: ${(e as Error).name}: ${(e as Error).message}`);
    if (e instanceof ScanError) throw e;
    if (e instanceof TransportError) throw new ScanError('lost', e.message);
    throw e;
  } finally {
    log('scan', 'scan ended, disconnecting');
    await t.disconnect().catch(() => {});
  }
}

/** Mode 04. Needs its own connection, since runScan disconnects when done. */
export async function clearCodes(t: ObdTransport): Promise<void> {
  try {
    log('scan', 'clear codes started');
    await t.connect();
    if (!(await initAdapter(t)) && !(await initAdapter(t))) throw new ScanError('init', 'Adapter did not respond');
    const reply = await t.send('04');
    log('scan', `clear codes reply: ${reply}`);
    // A positive answer to Mode 04 is 44; anything else (NO DATA, 7F 04 ..., an error) means nothing was cleared.
    if (!reply.toUpperCase().replace(/[^0-9A-F]/g, '').includes('44')) throw new ScanError('refused', 'The car did not accept the request');
  } catch (e) {
    log('scan', `clear codes failed: ${(e as Error).name}: ${(e as Error).message}`);
    if (e instanceof ScanError) throw e;
    if (e instanceof TransportError) throw new ScanError('lost', e.message);
    throw new ScanError('connect', 'Device not found');
  } finally {
    await t.disconnect().catch(() => {});
  }
}

/**
 * Reads the battery voltage once, on its own connection (the engine may be started or stopped between readings,
 * which can drop the link). Uses the adapter's own voltmeter, else the car's reading. Null when neither answers.
 */
export async function readBatteryVoltage(t: ObdTransport): Promise<number | null> {
  try {
    log('scan', 'voltage read started');
    try {
      await t.connect();
    } catch (e) {
      if (e instanceof Error && e.name === 'BlePermissionError') throw new ScanError('permission', 'Bluetooth permission denied');
      throw new ScanError('connect', 'Device not found');
    }
    await initAdapter(t);
    const fromAdapter = parseAdapterVoltage(await t.send('ATRV'));
    const volts = fromAdapter ?? parseControlModuleVoltage(await t.send('0142'));
    log('scan', `voltage: ${volts}`);
    return volts;
  } catch (e) {
    log('scan', `voltage read failed: ${(e as Error).name}: ${(e as Error).message}`);
    if (e instanceof ScanError) throw e;
    if (e instanceof TransportError) throw new ScanError('lost', e.message);
    throw e;
  } finally {
    await t.disconnect().catch(() => {});
  }
}
