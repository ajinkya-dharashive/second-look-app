import type { FullCheckResult } from '../../obd/fullScan';

export interface ReportContext {
  vehicle: string | null;
  now: Date;
}

export interface ReportSection {
  id: string;
  /** Lower prints first. */
  order: number;
  /** Lines of text. An empty list means the section is skipped. */
  text(r: FullCheckResult, ctx: ReportContext): string[];
}
