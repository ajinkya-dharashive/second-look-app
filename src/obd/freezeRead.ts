import { ObdTransport } from '../ble/transport';
import { dataBytes, parseFreezeCoolant, parseFreezeDtc, parseFreezeLoad, parseFreezeRpm, parseFreezeSpeed, parseFreezeTrim } from './obdParser';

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
  /** Intake manifold pressure in kPa (PID 0B). Absent on frames saved before this was read. */
  mapKpa?: number | null;
  /** Temperature of the air going in, in °C (PID 0F). */
  intakeTempC?: number | null;
  /** How far the accelerator was open, in percent (PID 11). */
  throttlePct?: number | null;
  /** Fuel control mode in plain words (PID 03), such as "Closed loop (using exhaust sensors)". */
  fuelSystem?: string | null;
  /** Seconds the engine had been running (PID 1F). */
  runTimeSec?: number | null;
}

const freezeData = (raw: string, pid: string) => dataBytes(raw, `42${pid}00`);

/** Intake manifold absolute pressure, kPa. */
export function parseFreezeMap(raw: string): number | null {
  const b = freezeData(raw, '0B');
  return b && b.length >= 1 ? b[0] : null;
}

/** Intake air temperature, °C. */
export function parseFreezeIntakeTemp(raw: string): number | null {
  const b = freezeData(raw, '0F');
  return b && b.length >= 1 ? b[0] - 40 : null;
}

/** Throttle position, percent. */
export function parseFreezeThrottle(raw: string): number | null {
  const b = freezeData(raw, '11');
  return b && b.length >= 1 ? Math.round(((b[0] * 100) / 255) * 10) / 10 : null;
}

/** Run time since engine start, seconds. */
export function parseFreezeRunTime(raw: string): number | null {
  const b = freezeData(raw, '1F');
  return b && b.length >= 2 ? b[0] * 256 + b[1] : null;
}

// SAE J1979, PID 03: byte A holds one bit for the state of fuel system 1.
const FUEL_SYSTEM_STATES: Record<number, string> = {
  0x01: 'Open loop (engine not warm enough yet)',
  0x02: 'Closed loop (using the exhaust sensors)',
  0x04: 'Open loop (accelerating or slowing down)',
  0x08: 'Open loop (a fault was found)',
  0x10: 'Closed loop (an exhaust sensor has a fault)',
};

/** Fuel system 1 status from PID 03, in plain words. Null for 0 (no system) or a value the standard does not list. */
export function parseFreezeFuelSystem(raw: string): string | null {
  const b = freezeData(raw, '03');
  return b && b.length >= 1 ? (FUEL_SYSTEM_STATES[b[0]] ?? null) : null;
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
      mapKpa: parseFreezeMap(await ask('0B')),
      intakeTempC: parseFreezeIntakeTemp(await ask('0F')),
      throttlePct: parseFreezeThrottle(await ask('11')),
      fuelSystem: parseFreezeFuelSystem(await ask('03')),
      runTimeSec: parseFreezeRunTime(await ask('1F')),
    };
  } catch {
    return null;
  }
}
