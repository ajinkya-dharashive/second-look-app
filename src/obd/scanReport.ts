import type { ScanResult } from './scanner';

const when = (t: number) => new Date(t).toLocaleString([], { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** A plain-text copy of a Quick scan: when, which car, each code with its urgency, and the live readings. */
export function buildScanText(r: ScanResult): string {
  const lines = ['SECOND LOOK QUICK SCAN', `Scanned: ${when(r.timestamp)}`, `Vehicle: ${r.vehicle ?? 'not named'}`, ''];
  const list = (title: string, entries: ScanResult['codes']) => {
    lines.push(`${title} (${entries.length})`);
    if (entries.length === 0) lines.push('none');
    for (const c of entries) lines.push(`${c.code}  ${c.short_description}  [${c.urgency}]`);
    lines.push('');
  };
  list('FAULT CODES', r.codes);
  if (r.pending) list('PENDING CODES', r.pending);
  const { rpm, coolantC, speedKmh } = r.live;
  lines.push('LIVE READINGS', `Engine speed: ${rpm ?? '-'} rpm`, `Coolant: ${coolantC ?? '-'} °C`, `Vehicle speed: ${speedKmh ?? '-'} km/h`);
  return lines.join('\n');
}
