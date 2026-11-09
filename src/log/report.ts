import { ConnMode } from '../ble/transport';
import { sessionInfo } from '../obd/session';
import { ScanResult } from '../obd/scanner';
import { formatEntry, LogEntry } from './logger';

/** Share sheets choke on very large text, so the log part is trimmed (oldest lines first) to fit. */
export const MAX_REPORT_CHARS = 120_000;
const MAX_SCANS = 5;

export interface ReportInput {
  appVersion: string;
  /** Phone and OS, e.g. "android 15 · samsung SM-S911B". */
  device: string;
  generatedAt: number;
  mode: ConnMode;
  /** Chosen Bluetooth adapter id, or the WiFi address; null when not applicable. */
  target: string | null;
  vehicle: string | null;
  /** Newest first. */
  scans: ScanResult[];
  log: LogEntry[];
}

const stamp = (t: number) => formatEntry({ t, cat: 'app', msg: '' }).slice(0, 18);

function scanLine(s: ScanResult): string {
  const codes = s.codes.length === 0 ? 'no codes' : s.codes.map((c) => `${c.code} (${c.urgency})`).join(', ');
  const { rpm, coolantC, speedKmh } = s.live;
  const live = `rpm ${rpm ?? '-'}, coolant ${coolantC ?? '-'}°C, speed ${speedKmh ?? '-'} km/h`;
  return `${stamp(s.timestamp)}  ${s.vehicle ?? 'no vehicle'}  |  ${codes}  |  ${live}`;
}

/**
 * Plain-text diagnostic report: settings, recent scan results and the event log. It leaves out the
 * profile, registration, chassis and engine numbers; only the vehicle's display name is included.
 */
export function buildReport(i: ReportInput): string {
  const head = [
    'SECOND LOOK DIAGNOSTIC REPORT',
    `Generated: ${stamp(i.generatedAt)}`,
    `App version: ${i.appVersion}`,
    `Device: ${i.device}`,
    `Connection: ${i.mode}${i.target ? ` (${i.target})` : ''}`,
    `Vehicle: ${i.vehicle ?? 'none'}`,
    ...(sessionInfo.protocol || sessionInfo.lastError
      ? [`Protocol: ${sessionInfo.protocol ?? 'unknown'}`, `Last classified problem: ${sessionInfo.lastError ?? 'none'}`]
      : []),
    '',
    `RECENT SCANS (${Math.min(i.scans.length, MAX_SCANS)} of ${i.scans.length})`,
    ...(i.scans.length === 0 ? ['none'] : i.scans.slice(0, MAX_SCANS).map(scanLine)),
    '',
  ];

  const lines = i.log.map(formatEntry);
  const budget =MAX_REPORT_CHARS - head.join('\n').length - 200;
  let keep = lines.length;
  let used = 0;
  while (keep > 0 && used + lines[keep - 1].length + 1 <= budget) used += lines[--keep].length + 1;
  const omitted = keep; // lines [0, keep) did not fit

  return [
    ...head,
    `EVENT LOG (${lines.length - omitted} of ${lines.length} lines${omitted ? `, ${omitted} older omitted` : ''})`,
    ...(lines.length === 0 ? ['empty'] : lines.slice(omitted)),
  ].join('\n');
}
