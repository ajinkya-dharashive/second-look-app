import { ObdTransport, TransportError } from '../ble/transport';
import { log } from '../log/logger';
import { isAdapterError } from './obdParser';
import { ScanError } from './scanError';
import { parseUdsDtcs, parseUnitReply, UdsReadResult } from './udsDtc';

export interface ModuleFound {
  /** The address the unit was asked on, such as 7B0. */
  requestId: string;
  /** The address it answered from, such as 7B8. */
  responseId: string;
  /** Whether it answered "are you there" with a normal answer. */
  positive: boolean;
  read: UdsReadResult;
}

export interface ModulesResult {
  timestamp: number;
  /** The adapter's description of the protocol it chose, or null. */
  protocol: string | null;
  /** Only the common 11-bit CAN protocols are scanned. */
  scannable: boolean;
  probed: number;
  modules: ModuleFound[];
  cancelled: boolean;
}

export interface ModuleProgress {
  probed: number;
  total: number;
  found: number;
}

const INIT_COMMANDS = ['ATZ', 'ATE0', 'ATL0', 'ATSP0'];

/** The request addresses to try: 7E0 to 7E7 first (the usual engine and transmission), then the rest of 700 to 7FF. */
export function candidateIds(): string[] {
  const skip = new Set([0x7df, ...Array.from({ length: 8 }, (_, i) => 0x7e8 + i)]);
  const ids: number[] = [];
  for (let i = 0x7e0; i <= 0x7e7; i++) ids.push(i);
  for (let i = 0x700; i <= 0x7ff; i++) if (!skip.has(i) && !(i >= 0x7e0 && i <= 0x7e7)) ids.push(i);
  return ids.map((n) => n.toString(16).toUpperCase());
}

/**
 * Looks for the car's other control units on its 11-bit CAN bus, and reads each one's fault memory. It sends only
 * "are you there" (3E 00) and "list your faults" (19 02 FF), so it reads and never changes, clears or writes anything.
 */
export async function scanModules(
  t: ObdTransport,
  onProgress: (p: ModuleProgress) => void = () => {},
  signal?: AbortSignal,
): Promise<ModulesResult> {
  try {
    log('scan', 'module scan started');
    try {
      await t.connect();
    } catch (e) {
      if (e instanceof Error && e.name === 'BlePermissionError') throw new ScanError('permission', 'Bluetooth permission denied');
      throw new ScanError('connect', 'Device not found');
    }
    for (const cmd of INIT_COMMANDS) {
      const reply = await t.send(cmd);
      if (cmd !== 'ATZ' && !reply.toUpperCase().includes('OK')) throw new ScanError('init', 'Adapter did not respond');
    }

    let misses = 0;
    const ask = async (cmd: string, timeout = 1500): Promise<string> => {
      try {
        const reply = await t.send(cmd, timeout);
        misses = 0;
        return reply;
      } catch (e) {
        if (!(e instanceof TransportError)) throw e;
        if (++misses >= 5) throw new ScanError('lost', e.message);
        return '';
      }
    };

    // The first request makes the adapter find the car's protocol.
    const first = await ask('0100', 8000);
    if (isAdapterError(first)) throw new ScanError('init', 'Adapter could not reach the car');
    const code = (await ask('ATDPN')).replace(/[^0-9A-F]/gi, '').replace(/^A/i, '');
    const protocol = (await ask('ATDP')).replace(/[\r\n>]+/g, ' ').trim() || null;
    log('scan', `module scan protocol: ${code || '?'} ${protocol ?? ''}`);
    const scannable = code === '6' || code === '8';
    if (!scannable) {
      return { timestamp: Date.now(), protocol, scannable: false, probed: 0, modules: [], cancelled: false };
    }

    // Headers on, so each answer says which unit sent it; accept answers from any address in 700 to 7FF.
    await ask('ATH1');
    await ask('ATCF700');
    await ask('ATCM700');
    await ask('ATST32');

    const ids = candidateIds();
    const found: { requestId: string; responseId: string; positive: boolean }[] = [];
    let cancelled = false;
    for (let i = 0; i < ids.length; i++) {
      if (signal?.aborted) {
        cancelled = true;
        break;
      }
      await ask(`ATSH${ids[i]}`);
      const reply = parseUnitReply(await ask('3E00', 1500));
      if (reply) {
        found.push({ requestId: ids[i], responseId: reply.responseId, positive: reply.positive });
        log('scan', `module scan: unit at ${ids[i]} answers from ${reply.responseId}`);
      }
      onProgress({ probed: i + 1, total: ids.length, found: found.length });
    }

    const modules: ModuleFound[] = [];
    for (const f of found) {
      await ask(`ATSH${f.requestId}`);
      await ask(`ATCRA${f.responseId}`);
      const raw = await ask('1902FF', 4000);
      const read = parseUdsDtcs(raw);
      log('scan', `module scan: ${f.requestId} faults: ${read.kind === 'faults' ? read.dtcs.length : read.kind}`);
      modules.push({ ...f, read });
      await ask('ATCRA');
    }
    return { timestamp: Date.now(), protocol, scannable: true, probed: Math.min(ids.length, found.length === 0 && cancelled ? 0 : ids.length), modules, cancelled };
  } catch (e) {
    log('scan', `module scan failed: ${(e as Error).name}: ${(e as Error).message}`);
    if (e instanceof ScanError) throw e;
    if (e instanceof TransportError) throw new ScanError('lost', e.message);
    throw e;
  } finally {
    await t.disconnect().catch(() => {});
  }
}
