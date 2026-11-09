import { freezeRows } from '../../obd/freezeFrame';
import { isWeak, sortWorstFirst } from '../../obd/mode06';
import type { Mode06Test } from '../../obd/mode06Types';
import type { ReportSection } from './types';

const hex2 = (n: number) => n.toString(16).padStart(2, '0').toUpperCase();
const num = (n: number, unit: string) => `${n}${unit ? ` ${unit}` : ''}`;

function testLine(t: Mode06Test): string {
  const mark = t.pass === null ? '[no limits]' : t.pass ? (isWeak(t) ? '[PASS, near limit]' : '[PASS]') : '[FAIL]';
  return `  ${mark} ${t.name}, MID ${hex2(t.mid)} TID ${hex2(t.tid)}: ${num(t.value, t.unit)} (min ${t.min ?? 'n/a'}, max ${t.max ?? 'n/a'})`;
}

/** The extra freeze frame readings, printed only when the car gave them (the core section prints the first six). */
const EXTRA_FREEZE = new Set(['Intake manifold absolute pressure', 'Intake air temperature', 'Throttle position', 'Fuel system status', 'Run time since engine start']);

export const mode06Sections: ReportSection[] = [
  {
    id: 'mode06',
    order: 450,
    text: (r) => {
      if (!r.mode06) return [];
      const out = ['ON-BOARD TEST RESULTS (mode 06)'];
      if (!r.mode06.supported) return [...out, '  Not supported by this vehicle.'];
      if (r.mode06.tests.length === 0) return [...out, '  The vehicle reported no test results.'];
      const failed = r.mode06.tests.filter((t) => t.pass === false).length;
      out.push(`  ${r.mode06.tests.length} tests, ${failed} outside their limits. Worst margin first.`);
      return [...out, ...sortWorstFirst(r.mode06.tests).map(testLine)];
    },
  },
  {
    id: 'freezeMore',
    order: 650,
    text: (r) => {
      if (!r.freeze) return [];
      const rows = freezeRows(r.freeze).filter((row) => EXTRA_FREEZE.has(row.standard));
      return rows.length === 0 ? [] : ['FREEZE FRAME, MORE READINGS', ...rows.map((row) => `  ${row.standard}: ${row.value}`)];
    },
  },
  {
    id: 'ecuName',
    order: 850,
    text: (r) => {
      const name = r.extra?.ecuName;
      return typeof name === 'string' && name !== '' ? ['VEHICLE INFORMATION (mode 09)', `  ECU name: ${name}`] : [];
    },
  },
];
