import type { FreezeFrame } from './scanner';

export interface FreezeRow {
  label: string;
  /** The standard name for the same reading. */
  standard: string;
  value: string;
}

const signed = (n: number) => `${n > 0 ? '+' : ''}${n}`;

/** The readings of a freeze frame as label and value lines, leaving out what the car did not report. */
export function freezeRows(f: FreezeFrame): FreezeRow[] {
  const rows: (FreezeRow | null)[] = [
    f.rpm === null ? null : { label: 'Engine speed', standard: 'Engine RPM', value: `${f.rpm} rpm` },
    f.coolantC === null ? null : { label: 'Engine temperature', standard: 'Engine coolant temperature', value: `${f.coolantC} °C` },
    f.speedKmh === null ? null : { label: 'Driving speed', standard: 'Vehicle speed', value: `${f.speedKmh} km/h` },
    f.loadPct === null ? null : { label: 'How hard the engine was working', standard: 'Calculated engine load', value: `${f.loadPct} %` },
    f.shortTrimPct === null ? null : { label: 'Fuel mixture correction (quick)', standard: 'Short-term fuel trim', value: `${signed(f.shortTrimPct)} %` },
    f.longTrimPct === null ? null : { label: 'Fuel mixture correction (learned)', standard: 'Long-term fuel trim', value: `${signed(f.longTrimPct)} %` },
    f.mapKpa == null ? null : { label: 'Air pressure going into the engine', standard: 'Intake manifold absolute pressure', value: `${f.mapKpa} kPa` },
    f.intakeTempC == null ? null : { label: 'Temperature of the air going in', standard: 'Intake air temperature', value: `${f.intakeTempC} °C` },
    f.throttlePct == null ? null : { label: 'How far the accelerator was open', standard: 'Throttle position', value: `${f.throttlePct} %` },
    f.fuelSystem == null ? null : { label: 'How the engine was setting its fuel', standard: 'Fuel system status', value: f.fuelSystem },
    f.runTimeSec == null ? null : { label: 'Time since the engine started', standard: 'Run time since engine start', value: `${f.runTimeSec} s` },
  ];
  return rows.filter((r): r is FreezeRow => r !== null);
}

/** A trim this far from zero means the engine was adding or cutting a lot of fuel to correct something. */
export const TRIM_LIMIT = 10;

export function trimNote(f: FreezeFrame): string | null {
  const far = [f.shortTrimPct, f.longTrimPct].some((t) => t !== null && Math.abs(t) >= TRIM_LIMIT);
  return far ? 'A big fuel mixture correction means the engine was adding or cutting a lot of fuel to make up for something. Mention it to your mechanic.' : null;
}

/** The same note in the standard words, for reports a mechanic reads. */
export function trimNoteStandard(f: FreezeFrame): string | null {
  const far = [f.shortTrimPct, f.longTrimPct].some((t) => t !== null && Math.abs(t) >= TRIM_LIMIT);
  return far ? 'A fuel trim far from zero means the engine was adding or cutting a lot of fuel to compensate.' : null;
}
