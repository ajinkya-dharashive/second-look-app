import { ObdTransport } from '../ble/transport';
import { parseFreezeCoolant, parseFreezeDtc, parseFreezeLoad, parseFreezeRpm, parseFreezeSpeed, parseFreezeTrim } from './obdParser';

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

// Extras are optional, so a car that does not know them must not slow the scan down for long.
export const EXTRA_TIMEOUT_MS = 2500;

/** Mode 02: the engine readings saved when the first code was stored. Null when the car has none. */
export async function readFreezeFrame(t: ObdTransport): Promise<FreezeFrame | null> {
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
