import { ObdTransport, TransportError } from '../ble/transport';
import { log } from '../log/logger';
import { ScanError } from './scanError';

/** What the adapter is told first, every time. ATZ answers with its banner, the others with OK. */
export const INIT_COMMANDS = ['ATZ', 'ATE0', 'ATL0', 'ATSP0'];

/** Connects, and says why when it cannot: no permission, Bluetooth off, or no adapter found. */
export async function connectAdapter(t: ObdTransport, tag: string): Promise<void> {
  try {
    await t.connect();
  } catch (e) {
    log('scan', `${tag} connect error: ${(e as Error).name}: ${(e as Error).message}`);
    const name = e instanceof Error ? e.name : '';
    if (name === 'BlePermissionError') throw new ScanError('permission', 'Bluetooth permission denied');
    if (name === 'BleStateError') throw new ScanError('bluetooth', (e as Error).message);
    throw new ScanError('connect', 'Device not found');
  }
}

/** One try at the adapter start-up commands. Throws ScanError('init') when it does not answer. */
export async function initAdapterOnce(t: ObdTransport): Promise<void> {
  try {
    for (const cmd of INIT_COMMANDS) {
      const reply = await t.send(cmd);
      if (cmd !== 'ATZ' && !reply.toUpperCase().includes('OK')) {
        log('scan', `init: ${cmd} did not answer OK`);
        throw new ScanError('init', 'Adapter did not respond');
      }
    }
  } catch (e) {
    if (e instanceof TransportError) throw new ScanError('init', e.message);
    throw e;
  }
}

/**
 * A `send` that gives back '' when one request goes unanswered, stops with ScanError('lost') after `maxMisses`
 * in a row, and stops with ScanError('cancelled') once `leave` fires (the owner left the screen).
 */
export function makeAsk(t: ObdTransport, maxMisses: number, defaultTimeoutMs: number, leave?: AbortSignal) {
  let misses = 0;
  return async (cmd: string, timeoutMs = defaultTimeoutMs): Promise<string> => {
    if (leave?.aborted) throw new ScanError('cancelled', 'Stopped');
    try {
      const reply = await t.send(cmd, timeoutMs);
      misses = 0;
      return reply;
    } catch (e) {
      if (!(e instanceof TransportError)) throw e;
      if (++misses >= maxMisses) throw new ScanError('lost', e.message);
      return '';
    }
  };
}

/** Turns a transport failure into a ScanError; anything else is passed on unchanged. */
export function asScanError(e: unknown): unknown {
  return e instanceof TransportError ? new ScanError('lost', e.message) : e;
}

let adapterBusy = false;

/**
 * Only one thing may use the adapter at a time: a second connection to the same adapter makes both fail or read
 * garbage. A second request while one is running is refused with ScanError('busy') instead of starting.
 */
export async function withAdapter<T>(job: () => Promise<T>): Promise<T> {
  if (adapterBusy) throw new ScanError('busy', 'The adapter is already in use');
  adapterBusy = true;
  try {
    return await job();
  } finally {
    adapterBusy = false;
  }
}
