import { fullVerdict } from '../../obd/fullVerdict';
import type { FullCheckResult } from '../../obd/fullScan';
import type { ReportSection } from './types';

const LABEL = { stop: 'STOP', careful: 'CAUTION', note: 'NOTE', good: 'OK' } as const;

/** The overall answer and the ranked findings, printed before everything else. */
export const verdictSections: ReportSection[] = [
  {
    id: 'verdict',
    order: 50,
    text: (r: FullCheckResult) => {
      const v = fullVerdict(r);
      const out = ['SUMMARY (automatic estimate, not a mechanic’s diagnosis)', `  ${v.headline}. Health score: ${v.score}/100`, `  ${v.advice}`];
      v.findings.forEach((f, i) => {
        out.push(`  ${i + 1}. [${LABEL[f.level]}] ${f.title}${f.related.length ? ` (${f.related.join(', ')})` : ''}`);
        out.push(`     ${f.why}`);
        out.push(`     Next: ${f.action}`);
      });
      return out;
    },
  },
];
