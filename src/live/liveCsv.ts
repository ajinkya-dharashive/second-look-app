export interface CsvColumn {
  label: string;
  unit: string;
}

export interface CsvSample {
  /** Milliseconds since the session started. */
  t: number;
  /** One value per column, null when that reading was not taken at this moment. */
  values: (number | null)[];
}

/** Quotes a cell when it holds a comma, quote or line break. */
export function csvCell(s: string): string {
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Header row has the labels with units; one row per sample, time in seconds. */
export function buildLiveCsv(columns: readonly CsvColumn[], samples: readonly CsvSample[]): string {
  const head = ['Time (s)', ...columns.map((c) => (c.unit ? `${c.label} (${c.unit})` : c.label))].map(csvCell).join(',');
  const rows = samples.map((s) => [(s.t / 1000).toFixed(2), ...columns.map((_, i) => (s.values[i] === null || s.values[i] === undefined ? '' : String(s.values[i])))].join(','));
  return [head, ...rows].join('\r\n') + '\r\n';
}
