import type { FullCheckResult } from './fullScan';
import { SECTIONS } from '../report/sections';
import type { ReportContext } from '../report/sections/types';

export { NOT_CHECKED, NOT_CHECKED_STANDARD } from '../report/sections/notChecked';

/**
 * A plain-text report of a Full check, for sharing with a mechanic. It uses the standard names a garage expects
 * (the screen shows the plain words beside them), and includes the VIN, because a garage needs it.
 */
export function buildFullReport(r: FullCheckResult, vehicle: string | null, now: Date = new Date(r.timestamp)): string {
  const ctx: ReportContext = { vehicle, now };
  return SECTIONS.map((s) => s.text(r, ctx))
    .filter((lines) => lines.length > 0)
    .map((lines) => lines.join('\n'))
    .join('\n\n');
}
