import type { FreezeFrame } from './scanner';

export interface FreezeRow {
  label: string;
  value: string;
}

const signed = (n: number) => `${n > 0 ? '+' : ''}${n}`;

/** The readings of a freeze frame as label and value lines, leaving out what the car did not report. */
export function freezeRows(f: FreezeFrame): FreezeRow[] {
  const rows: (FreezeRow | null)[] = [
    f.rpm === null ? null : { label: 'Engine speed', value: `${f.rpm} rpm` },
    f.coolantC === null ? null : { label: 'Engine temperature', value: `${f.coolantC} °C` },
    f.speedKmh === null ? null : { label: 'Driving speed', value: `${f.speedKmh} km/h` },
    f.loadPct === null ? null : { label: 'Engine load', value: `${f.loadPct} %` },
    f.shortTrimPct === null ? null : { label: 'Fuel trim, short term', value: `${signed(f.shortTrimPct)} %` },
    f.longTrimPct === null ? null : { label: 'Fuel trim, long term', value: `${signed(f.longTrimPct)} %` },
  ];
  return rows.filter((r): r is FreezeRow => r !== null);
}

/** A trim this far from zero means the engine was adding or cutting a lot of fuel to correct something. */
export const TRIM_LIMIT = 10;

export function trimNote(f: FreezeFrame): string | null {
  const far = [f.shortTrimPct, f.longTrimPct].some((t) => t !== null && Math.abs(t) >= TRIM_LIMIT);
  return far ? 'A fuel trim far from zero means the engine was adding or cutting a lot of fuel to make up for something. Mention it to your mechanic.' : null;
}
