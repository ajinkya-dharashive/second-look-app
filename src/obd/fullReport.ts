import type { FullCheckResult } from './fullScan';
import { readinessSummaryStandard, responderStandardName, TRIM_WARN } from './fullCheck';
import { trimNoteStandard } from './freezeFrame';

/** The note on the screen, in plain words. */
export const NOT_CHECKED =
  'Not checked: this scan only reaches the engine and exhaust computers. The brakes (ABS), airbags, steering, doors and lights, air conditioning, dashboard, parking sensors and cruise control each keep their own list of problems, and need a different kind of request to read.';

/** The same note in the standard words, for the shared report. */
export const NOT_CHECKED_STANDARD =
  'Not checked: only the emission-related OBD-II control units (engine, transmission) were read. Other modules (ABS, SRS, body control, HVAC, instrument cluster, parking assist, ACC radar) keep their own DTC memory and need manufacturer-specific diagnostic requests.';

const codeLine = (e: { code: string; short_description: string }) => `  ${e.code}  ${e.short_description}`;

/**
 * A plain-text report of a Full check, for sharing with a mechanic. It uses the standard names a garage expects
 * (the screen shows the plain words beside them), and includes the VIN, because a garage needs it.
 */
export function buildFullReport(r: FullCheckResult, vehicle: string | null, now: Date = new Date(r.timestamp)): string {
  const out: string[] = [];
  out.push('Second Look: full OBD-II check');
  out.push(now.toLocaleString());
  if (vehicle) out.push(`Vehicle: ${vehicle}`);
  if (r.vin) out.push(`VIN: ${r.vin}`);
  if (r.calibrationId) out.push(`Calibration ID: ${r.calibrationId}`);
  out.push('');

  out.push('MIL AND READINESS MONITORS');
  if (r.status) {
    out.push(`  MIL: ${r.status.milOn ? 'ON' : 'off'}; DTC count reported: ${r.status.codeCount}`);
    out.push(`  ${readinessSummaryStandard(r.status)}`);
    for (const m of r.status.monitors) out.push(`  [${m.ready ? 'complete' : 'not complete'}] ${m.standard}`);
  } else out.push('  The car did not report readiness monitors.');
  out.push('');

  const section = (title: string, list: FullCheckResult['stored']) => {
    out.push(title);
    if (list.length === 0) out.push('  None');
    for (const e of list) out.push(codeLine(e));
    out.push('');
  };
  section('STORED DTCs (mode 03)', r.stored);
  section('PENDING DTCs (mode 07)', r.pending);
  section('PERMANENT DTCs (mode 0A)', r.permanent);

  if (r.freeze) {
    out.push(`FREEZE FRAME FOR ${r.freeze.code}`);
    const f = r.freeze;
    const bits: [string, number | null, string][] = [
      ['Engine RPM', f.rpm, 'rpm'],
      ['Engine coolant temperature', f.coolantC, '°C'],
      ['Vehicle speed', f.speedKmh, 'km/h'],
      ['Calculated engine load', f.loadPct, '%'],
      ['Short-term fuel trim', f.shortTrimPct, '%'],
      ['Long-term fuel trim', f.longTrimPct, '%'],
    ];
    for (const [label, v, unit] of bits) if (v !== null) out.push(`  ${label}: ${v} ${unit}`);
    const note = trimNoteStandard(f);
    if (note) out.push(`  ${note}`);
    out.push('');
  }

  out.push('LIVE DATA (mode 01)');
  if (r.live.length === 0) out.push('  None reported');
  for (const l of r.live) {
    const warn = (l.pid === 0x06 || l.pid === 0x07) && Math.abs(l.value) >= TRIM_WARN ? '  (far from zero)' : '';
    out.push(`  ${l.standard} [PID ${l.pid.toString(16).toUpperCase().padStart(2, '0')}]: ${l.value}${l.unit ? ` ${l.unit}` : ''}${warn}`);
  }
  if (r.batteryVolts !== null) out.push(`  Battery voltage at the OBD port: ${r.batteryVolts} V`);
  out.push('');

  out.push('CONTROL UNITS THAT RESPONDED');
  if (r.responders.length === 0) out.push('  Unknown');
  for (const a of r.responders) out.push(`  ${a}  ${responderStandardName(a)}`);
  out.push('');
  out.push(NOT_CHECKED_STANDARD);
  return out.join('\n');
}
