import { coreSections } from './core';
import { verdictSections } from './verdict'; // slot A (plan A)
import { vinSections } from './vin'; // slot C (plan C)
import { mode06Sections } from './mode06'; // slot F (plan F)
import { modulesSections } from './modules';
import type { ReportSection } from './types';

export type { ReportContext, ReportSection } from './types';

export const SECTIONS: ReportSection[] = [
  ...coreSections,
  // --- slot A: verdict (plan A) ---
  ...verdictSections,
  // --- slot C: vehicle identity from VIN (plan C) ---
  ...vinSections,
  // --- slot F: Mode 06 test results (plan F) ---
  ...mode06Sections,
  ...modulesSections,
].sort((a, b) => a.order - b.order);
