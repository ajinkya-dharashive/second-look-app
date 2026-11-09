import { decodeVin } from '../../vehicle/vinDecode';
import type { ReportSection } from './types';

export const vinSections: ReportSection[] = [
  {
    id: 'vin',
    order: 150,
    text: (r) => {
      const info = r.vinInfo ?? decodeVin(r.vin);
      if (!info || !info.valid) return [];
      const out = ['VEHICLE (decoded from VIN, unverified)'];
      out.push(`  Year: ${info.year ?? 'not known'}`);
      out.push(`  Make: ${info.make ?? 'not known'}`);
      out.push(`  Country of manufacture: ${info.country ?? 'not known'}`);
      return out;
    },
  },
];
