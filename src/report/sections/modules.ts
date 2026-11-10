import { modulesBriefLines } from '../../obd/modulesReport';
import type { ReportSection } from './types';

/** The car's other computers, kept short: those with problems in full, the rest on one line. Printed after the standard codes. */
export const modulesSections: ReportSection[] = [
  {
    id: 'modules',
    order: 520,
    text: (r) => {
      if (r.modules) return ['OTHER CONTROL UNITS (UDS service 0x19)', ...modulesBriefLines(r.modules)];
      if (r.modulesNote) return ['OTHER CONTROL UNITS (UDS service 0x19)', `  Not read: ${r.modulesNote}`];
      return [];
    },
  },
];
