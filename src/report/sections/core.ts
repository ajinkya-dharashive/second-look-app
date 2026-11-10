import { responderStandardName, readinessSummaryStandard, TRIM_WARN } from '../../obd/fullCheck';
import { trimNoteStandard } from '../../obd/freezeFrame';
import type { FullCheckResult } from '../../obd/fullScan';
import { NOT_CHECKED_STANDARD, NOT_CHECKED_WITH_MODULES_STANDARD } from './notChecked';
import type { ReportSection } from './types';

const codeLine = (e: { code: string; short_description: string }) => `  ${e.code}  ${e.short_description}`;

const codes = (title: string, list: FullCheckResult['stored']): string[] => [title, ...(list.length === 0 ? ['  None'] : list.map(codeLine))];

export const coreSections: ReportSection[] = [
  {
    id: 'header',
    order: 100,
    text: (r, ctx) => {
      const out = ['Second Look: full OBD-II check', ctx.now.toLocaleString()];
      if (ctx.vehicle) out.push(`Vehicle: ${ctx.vehicle}`);
      if (r.vin) out.push(`VIN: ${r.vin}`);
      if (r.calibrationId) out.push(`Calibration ID: ${r.calibrationId}`);
      return out;
    },
  },
  {
    id: 'readiness',
    order: 200,
    text: (r) => {
      const out = ['MIL AND READINESS MONITORS'];
      if (r.status) {
        out.push(`  MIL: ${r.status.milOn ? 'ON' : 'off'}; DTC count reported: ${r.status.codeCount}`);
        out.push(`  ${readinessSummaryStandard(r.status)}`);
        for (const m of r.status.monitors) out.push(`  [${m.ready ? 'complete' : 'not complete'}] ${m.standard}`);
      } else out.push('  The car did not report readiness monitors.');
      return out;
    },
  },
  { id: 'stored', order: 300, text: (r) => codes('STORED DTCs (mode 03)', r.stored) },
  { id: 'pending', order: 400, text: (r) => codes('PENDING DTCs (mode 07)', r.pending) },
  { id: 'permanent', order: 500, text: (r) => codes('PERMANENT DTCs (mode 0A)', r.permanent) },
  {
    id: 'freeze',
    order: 600,
    text: (r) => {
      if (!r.freeze) return [];
      const out = [`FREEZE FRAME FOR ${r.freeze.code}`];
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
      return out;
    },
  },
  {
    id: 'live',
    order: 700,
    text: (r) => {
      const out = ['LIVE DATA (mode 01)'];
      if (r.live.length === 0) out.push('  None reported');
      for (const l of r.live) {
        const warn = (l.pid === 0x06 || l.pid === 0x07) && Math.abs(l.value) >= TRIM_WARN ? '  (far from zero)' : '';
        out.push(`  ${l.standard} [PID ${l.pid.toString(16).toUpperCase().padStart(2, '0')}]: ${l.value}${l.unit ? ` ${l.unit}` : ''}${warn}`);
      }
      if (r.batteryVolts !== null) out.push(`  Battery voltage at the OBD port: ${r.batteryVolts} V`);
      return out;
    },
  },
  {
    id: 'units',
    order: 800,
    text: (r) => {
      const out = ['CONTROL UNITS THAT RESPONDED'];
      if (r.responders.length === 0) out.push('  Unknown');
      for (const a of r.responders) out.push(`  ${a}  ${responderStandardName(a)}`);
      return out;
    },
  },
  { id: 'notChecked', order: 900, text: (r) => [r.modules?.scannable ? NOT_CHECKED_WITH_MODULES_STANDARD : NOT_CHECKED_STANDARD] },
];
