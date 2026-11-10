import { ObdTransport } from '../ble/transport';
import type { DtcEntry } from '../dtc/dtcDatabase';
import { log } from '../log/logger';
import { FullCheckResult, FullStepId, runFullCheck } from './fullScan';
import { makeOfCheck, profileFor } from './brandProfile';
import { scanModules } from './modulesScan';
import { ScanError } from './scanError';

/**
 * The Full check, then the car's other computers (brakes, airbags, dashboard and so on), in one go. The other computers
 * are a bonus: if reading them fails, the Full check is still returned with a note saying why. Leaving the screen stops both.
 */
export async function runFullCheckAll(
  t: ObdTransport,
  lookup: (code: string) => DtcEntry,
  onStep: (step: FullStepId) => void = () => {},
  leave?: AbortSignal,
): Promise<FullCheckResult> {
  const full = await runFullCheck(t, lookup, onStep, leave);
  onStep('modules');
  try {
    const modules = await scanModules(t, () => {}, undefined, leave, { quick: true, ranges: profileFor(makeOfCheck(full)).scanRanges });
    return { ...full, modules };
  } catch (e) {
    if (e instanceof ScanError && e.kind === 'cancelled') throw e;
    log('scan', `other computers not read: ${(e as Error).name}: ${(e as Error).message}`);
    return { ...full, modulesNote: 'The car’s other computers could not be read this time.' };
  }
}
