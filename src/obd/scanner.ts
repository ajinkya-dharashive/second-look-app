import { ObdTransport, TransportError } from '../ble/transport';
import { DtcEntry, lookupDtc } from '../dtc/dtcDatabase';
import { ScanStepId } from './scanSteps';
import { log } from '../log/logger';
import { parseCoolantTemp, parseDtcs, parseRpm, parseSpeed } from './obdParser';

export interface LiveData {
  rpm: number | null;
  coolantC: number | null;
  speedKmh: number | null;
}

export interface ScanResult {
  timestamp: number;
  /** Vehicle label at scan time, so old runs still say which car they were. */
  vehicle?: string | null;
  /** Id of the vehicle scanned. Absent on scans saved before multiple vehicles existed. */
  vehicleId?: string;
  codes: DtcEntry[];
  live: LiveData;
}

export type ScanErrorKind = 'connect' | 'init' | 'lost' | 'permission';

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
    const codes = parseDtcs(await t.send('03')).map((c) => lookupDtc(c, make));
    log('scan', `codes: ${codes.length === 0 ? 'none' : codes.map((c) => c.code).join(' ')}`);

    let live: LiveData = { rpm: null, coolantC: null, speedKmh: null };
    onStatus('live');
    try {
      live = await readLive(t);
    } catch (e) {
      if (e instanceof TransportError) throw e;
    }
    log('scan', `live: rpm ${live.rpm}, coolant ${live.coolantC}, speed ${live.speedKmh}`);

    return { timestamp: Date.now(), codes, live };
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
    await initAdapter(t);
    log('scan', `clear codes reply: ${await t.send('04')}`);
  } catch (e) {
    log('scan', `clear codes failed: ${(e as Error).name}: ${(e as Error).message}`);
    if (e instanceof TransportError) throw new ScanError('lost', e.message);
    throw new ScanError('connect', 'Device not found');
  } finally {
    await t.disconnect().catch(() => {});
  }
}
