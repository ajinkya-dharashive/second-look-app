import { ObdTransport, TransportError } from '../ble/transport';
import { log } from '../log/logger';
import { classifyAdapterReply, isLowVoltage, ScanError, ScanErrorKind } from './scanError';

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

/** What the last link did, for the diagnostic report. */
export const sessionInfo: { protocol: string | null; lastError: ScanErrorKind | null } = { protocol: null, lastError: null };

/** Protocols to try one by one when auto-detect fails (ATTP codes): CAN 11/500, CAN 29/500, CAN 11/250, KWP fast, KWP slow, ISO 9141, J1850. */
export const FALLBACK_PROTOCOLS = ['6', '7', '8', '5', '4', '3', '1', '2'];
export const PROTOCOL_PROBE_MS = 3000;
export const PROTOCOL_TOTAL_MS = 25000;

/**
 * Tries the common protocols in turn with ATTP and keeps the first that answers 0100. Total time is bounded.
 * Returns the ATTP code found, or null.
 */
export async function findProtocol(t: ObdTransport, totalMs = PROTOCOL_TOTAL_MS, probeMs = PROTOCOL_PROBE_MS): Promise<string | null> {
  const started = Date.now();
  for (const p of FALLBACK_PROTOCOLS) {
    if (Date.now() - started + probeMs > totalMs) break;
    try {
      const set = await t.send(`ATTP${p}`, probeMs);
      if (!set.toUpperCase().includes('OK')) continue;
      const reply = await t.send('0100', probeMs);
      if (reply.trim() !== '' && classifyAdapterReply(reply) === null) {
        sessionInfo.protocol = p;
        log('scan', `protocol fallback: ATTP${p} works`);
        return p;
      }
    } catch (e) {
      if (!(e instanceof TransportError)) throw e;
    }
  }
  log('scan', 'protocol fallback: none answered');
  return null;
}

/** Sends a setup command whose failure does not matter. */
async function tryOptional(t: ObdTransport, cmd: string): Promise<string> {
  try {
    return await t.send(cmd, 1000);
  } catch (e) {
    if (!(e instanceof TransportError)) throw e;
    return '';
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
    sessionInfo.protocol = 'auto';
    // ATAT1 lets the adapter adapt its wait to the car's speed; ATST32 waits up to about 200 ms for a reply.
    // Both are optional, so a refusal is ignored.
    await tryOptional(t, 'ATAT1');
    await tryOptional(t, 'ATST32');
    // ATRV reads the supply voltage; under 10 V adapters reset and misbehave, so it is noted for the report.
    if (isLowVoltage(await tryOptional(t, 'ATRV'))) {
      sessionInfo.lastError = 'lowVoltage';
      log('scan', 'init: supply voltage under 10 V');
    }
    // Some clones stick on auto-detect: when the adapter says it cannot reach the car, try fixed protocols.
    let probe = '';
    try {
      probe = await t.send('0100', 8000);
    } catch (e) {
      if (!(e instanceof TransportError)) throw e;
    }
    if (classifyAdapterReply(probe) === 'busFault') {
      const found = await findProtocol(t);
      if (found === null) {
        sessionInfo.lastError = 'busFault';
        // Back to auto-detect; the caller's own first request then reports the failure as before.
        await tryOptional(t, 'ATSP0');
        sessionInfo.protocol = 'auto';
      }
    }
  } catch (e) {
    if (e instanceof TransportError) throw new ScanError('init', e.message);
    throw e;
  }
}

/** Commands that only read, so sending them twice is harmless. State-changing and slow-by-design ones are not listed. */
export function SAFE_TO_RETRY(cmd: string): boolean {
  const c = cmd.trim().toUpperCase();
  if (c.startsWith('AT')) return c === 'ATRV' || c === 'ATDPN' || c === 'ATDP';
  // Modes 01, 02, 03, 06, 07, 09, 0A and the UDS read-codes service 19. Never 04 (clear), 14, 10, 27, 2E or 31.
  return /^(01|02|03|06|07|09|0A|19)/.test(c);
}

export interface AskOptions {
  /** Extra tries after a transient miss. Default 1; 0 turns retrying off. */
  retries?: number;
  /** Overrides which replies count as a transient miss. */
  retryWhen?: (reply: string, hadSuccess: boolean) => boolean;
}

/** Empty, garbled ("?", BUFFER FULL), or NO DATA on a link that has already answered once. */
const defaultRetryWhen = (reply: string, hadSuccess: boolean): boolean => {
  const text = reply.toUpperCase();
  if (reply.trim() === '') return true;
  if (text.includes('NO DATA')) return hadSuccess;
  return text.includes('BUFFER FULL') || /^\s*\?\s*$/.test(text);
};

/**
 * A `send` that gives back '' when one request goes unanswered, stops with ScanError('lost') after `maxMisses`
 * in a row, and stops with ScanError('cancelled') once `leave` fires (the owner left the screen).
 */
export function makeAsk(t: ObdTransport, maxMisses: number, defaultTimeoutMs: number, leave?: AbortSignal, options: AskOptions = {}) {
  let misses = 0;
  let hadSuccess = false;
  const retries = options.retries ?? 1;
  const retryWhen = options.retryWhen ?? defaultRetryWhen;
  return async (cmd: string, timeoutMs = defaultTimeoutMs): Promise<string> => {
    const attempts = 1 + (SAFE_TO_RETRY(cmd) ? Math.max(0, retries) : 0);
    let reply = '';
    for (let attempt = 0; attempt < attempts; attempt++) {
      if (leave?.aborted) throw new ScanError('cancelled', 'Stopped');
      const last = attempt + 1 >= attempts;
      try {
        reply = await t.send(cmd, timeoutMs);
      } catch (e) {
        if (!(e instanceof TransportError)) throw e;
        if (last) {
          if (++misses >= maxMisses) throw new ScanError('lost', e.message);
          return '';
        }
        continue;
      }
      if (!last && retryWhen(reply, hadSuccess)) {
        log('scan', `retrying ${cmd} after "${reply.trim()}"`);
        continue;
      }
      break;
    }
    misses = 0;
    const why = classifyAdapterReply(reply);
    if (why) sessionInfo.lastError = why;
    else if (reply.trim() !== '') hadSuccess = true;
    return reply;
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
