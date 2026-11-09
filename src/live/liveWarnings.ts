import { TRIM_WARN } from '../obd/fullCheck';

/** Plain-words warning for one reading, or null when it looks normal. */
export function liveWarning(pid: number, value: number | null): string | null {
  if (value === null) return null;
  switch (pid) {
    case 0x05:
      return value >= 110 ? 'The engine is running very hot. Pull over safely and switch it off.' : null;
    case 0x5c:
      return value >= 140 ? 'The engine oil is very hot. Ease off and let it cool.' : null;
    case 0x06:
    case 0x07:
      return Math.abs(value) >= TRIM_WARN ? 'The engine is adding or cutting a lot of fuel to make up for something.' : null;
    case 0x42:
      if (value < 11.8) return 'The car battery voltage is low.';
      if (value > 15.2) return 'The car battery voltage is too high. The charging system may be at fault.';
      return null;
    case 0x0c:
      return value >= 6500 ? 'The engine is revving very high.' : null;
    default:
      return null;
  }
}

/** A rough scale for the bar on each gauge: [low, high]. Readings without one show a number only. */
export const GAUGE_RANGE: Record<number, [number, number]> = {
  0x04: [0, 100],
  0x05: [40, 120],
  0x0b: [0, 255],
  0x0c: [0, 7000],
  0x0d: [0, 200],
  0x0f: [-20, 80],
  0x11: [0, 100],
  0x2f: [0, 100],
  0x42: [10, 16],
  0x5c: [40, 150],
};

/** 0 to 1 position on the gauge bar, or null when there is no scale. */
export function gaugeFraction(pid: number, value: number | null): number | null {
  const r = GAUGE_RANGE[pid];
  if (!r || value === null) return null;
  return Math.min(1, Math.max(0, (value - r[0]) / (r[1] - r[0])));
}
