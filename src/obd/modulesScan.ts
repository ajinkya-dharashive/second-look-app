import { ObdTransport } from '../ble/transport';
import { log } from '../log/logger';
import { DEFAULT_SCAN_RANGES } from './brandProfile';
import { isAdapterError } from './obdParser';
import { ScanError } from './scanError';
import { asScanError, connectAdapter, initAdapterOnce, makeAsk } from './session';
import { FAULT_STATUS_MASK, parseUdsDid, parseUdsDtcs, parseUnitReply, readDtcs, replyIds, UdsReadResult } from './udsDtc';

export interface ModuleFound {
  /** The address the unit was asked on, such as 7B0. */
  requestId: string;
  /** The address it answered from, such as 7B8. */
  responseId: string;
  /** Whether it answered "are you there" with a normal answer. */
  positive: boolean;
  read: UdsReadResult;
  /** What the unit says about itself, when it answers the standard identification requests. */
  identity?: ModuleIdentity;
}

export interface ModuleIdentity {
  /** System name (identifier F197), such as "ECM-EngineControl". */
  name: string | null;
  /** Part number (F187). */
  partNumber: string | null;
  /** Data set name (F19E). */
  dataSet: string | null;
}

/** The standard identification numbers asked of each unit: the key in `ModuleIdentity` and the identifier. */
const IDENTITY_DIDS: readonly [keyof ModuleIdentity, string][] = [
  ['name', 'F197'],
  ['partNumber', 'F187'],
  ['dataSet', 'F19E'],
];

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

/** The request addresses to try: 7E0 to 7E7 first (the usual engine and transmission), then the rest of 700 to 7FF. */
export function candidateIds(): string[] {
  const skip = new Set([0x7df, ...Array.from({ length: 8 }, (_, i) => 0x7e8 + i)]);
  const ids: number[] = [];
  for (let i = 0x7e0; i <= 0x7e7; i++) ids.push(i);
  for (let i = 0x700; i <= 0x7ff; i++) if (!skip.has(i) && !(i >= 0x7e0 && i <= 0x7e7)) ids.push(i);
  return ids.map((n) => n.toString(16).toUpperCase());
}

/**
 * The request addresses for a quicker scan, from a make's profile or the usual ranges (7E0 to 7E7, 700 to 71F, 740 to 77F, 7F0 to 7F7).
 * About half of the whole range, and it holds every computer found on the VW-group car this was built against.
 */
export function quickCandidateIds(ranges: readonly (readonly [number, number])[] = DEFAULT_SCAN_RANGES): string[] {
  const ids = new Set<number>();
  for (const [from, to] of ranges) for (let i = from; i <= to; i++) if (!(i >= 0x7e8 && i <= 0x7ef) && i !== 0x7df) ids.add(i);
  return [...ids].map((n) => n.toString(16).toUpperCase());
}

/** The usual request-to-answer pairings: the answer is 8 higher (7E0 to 7E8) or 0x6A higher (710 to 77A). */
const pairedAnswer = (u: { requestId: string; responseId: string }): boolean => {
  const d = parseInt(u.responseId, 16) - parseInt(u.requestId, 16);
  return d === 0x08 || d === 0x6a;
};

/**
 * One answering address belongs to one unit. When several requests seem to be answered from the same address
 * (a late reply picked up by the next request), keep the request that fits the usual pairing, else the first.
 */
export function dedupeUnits<T extends { requestId: string; responseId: string }>(found: T[]): T[] {
  const keep = new Map<string, T>();
  for (const u of found) {
    const have = keep.get(u.responseId);
    if (!have || (!pairedAnswer(have) && pairedAnswer(u))) keep.set(u.responseId, u);
  }
  return found.filter((u) => keep.get(u.responseId) === u);
}

/**
 * Looks for the car's other control units on its 11-bit CAN bus, and reads each one's fault memory. It sends only
 * "are you there" (3E 00) and "list your faults" (19 02 FF), so it reads and never changes, clears or writes anything.
 */
export async function scanModules(
  t: ObdTransport,
  onProgress: (p: ModuleProgress) => void = () => {},
  /** Stops looking and shows what was found so far. */
  signal?: AbortSignal,
  /** Fires when the owner leaves the screen: everything stops and the adapter is let go. */
  leave?: AbortSignal,
  /** `quick` looks only at the usual address ranges, so it finishes in about a minute instead of two. */
  options: { quick?: boolean; ranges?: readonly (readonly [number, number])[] } = {},
): Promise<ModulesResult> {
  try {
    log('scan', 'module scan started');
    await connectAdapter(t, 'module scan');
    await initAdapterOnce(t);

    const ask = makeAsk(t, 5, 1500, leave);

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

    const ids = options.quick ? quickCandidateIds(options.ranges) : candidateIds();
    let probed = 0;
    const found: { requestId: string; responseId: string; positive: boolean }[] = [];
    let cancelled = false;
    for (let i = 0; i < ids.length; i++) {
      if (signal?.aborted) {
        cancelled = true;
        break;
      }
      await ask(`ATSH${ids[i]}`);
      const answer = await ask('3E00', 1500);
      // Some addresses (such as 700) are broadcasts that every unit answers; those say nothing about one unit.
      const reply = replyIds(answer).length > 1 ? null : parseUnitReply(answer);
      if (replyIds(answer).length > 1) log('scan', `module scan: ${ids[i]} was answered by ${replyIds(answer).length} units, so it is a broadcast and is skipped`);
      if (reply) {
        found.push({ requestId: ids[i], responseId: reply.responseId, positive: reply.positive });
        log('scan', `module scan: unit at ${ids[i]} answers from ${reply.responseId}`);
      }
      probed = i + 1;
      onProgress({ probed: i + 1, total: ids.length, found: found.length });
    }

    const modules: ModuleFound[] = [];
    for (const f of dedupeUnits(found)) {
      await ask(`ATSH${f.requestId}`);
      await ask(`ATCRA${f.responseId}`);
      // Units off the usual 7E0/7E8 pairing need the adapter to send its "keep going" frame to the right address,
      // or only the first frame of a long list ever arrives.
      await ask(`ATFCSH${f.requestId}`);
      await ask('ATFCSD300000');
      await ask('ATFCSM1');
      const raw = await ask(`1902${FAULT_STATUS_MASK}`, 4000);
      const read = parseUdsDtcs(raw);
      log('scan', `module scan: ${f.requestId} faults: ${read.kind === 'faults' || read.kind === 'partial' ? `${readDtcs(read).length}${read.kind === 'partial' ? ' (list cut short)' : ''}` : read.kind}`);
      // Still addressed to this unit, with the flow control set: ask it for its own name.
      const identity: ModuleIdentity = { name: null, partNumber: null, dataSet: null };
      for (const [key, did] of IDENTITY_DIDS) identity[key] = parseUdsDid(await ask(`22${did}`, 2500), did);
      log('scan', `module scan: ${f.requestId} identity: name "${identity.name ?? ''}", part "${identity.partNumber ?? ''}", data set "${identity.dataSet ?? ''}"`);
      modules.push({ ...f, read, identity });
      await ask('ATFCSM0');
      await ask('ATCRA');
    }
    return { timestamp: Date.now(), protocol, scannable: true, probed, modules, cancelled };
  } catch (e) {
    log('scan', `module scan failed: ${(e as Error).name}: ${(e as Error).message}`);
    throw asScanError(e);
  } finally {
    await t.disconnect().catch(() => {});
  }
}
