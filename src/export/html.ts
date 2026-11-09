import type { DtcEntry } from '../dtc/dtcDatabase';
import { readinessSummaryStandard, responderStandardName, TRIM_WARN } from '../obd/fullCheck';
import { trimNoteStandard } from '../obd/freezeFrame';
import type { FullCheckResult } from '../obd/fullScan';
import { SECTIONS } from '../report/sections';
import type { ReportContext } from '../report/sections/types';
import { esc, htmlDocument, preBlock, table } from './escape';

export interface HtmlOptions {
  /** Default true, the same as the text report. When false the VIN (and what it decodes to) is left out. */
  includeVin?: boolean;
}

type Renderer = (r: FullCheckResult, ctx: ReportContext) => string;

const h2 = (title: string) => `<h2>${esc(title)}</h2>`;
const chip = (urgency: string) => `<span class="chip ${esc(urgency)}">${esc(urgency)}</span>`;

function dtcTable(title: string, list: DtcEntry[]): string {
  if (list.length === 0) return `<section>${h2(title)}<p>None.</p></section>`;
  const rows = list.map((e) => [`<b>${esc(e.code)}</b>`, esc(e.short_description), chip(e.urgency)]);
  return `<section>${h2(title)}${table(['Code', 'What it means', 'Urgency'], rows, ['18%', '62%', '20%'])}</section>`;
}

const hex2 = (n: number) => n.toString(16).toUpperCase().padStart(2, '0');

/** Nicer layouts for the sections this plan knows. Any other section id falls back to its text in a block. */
export const HTML_RENDERERS: Record<string, Renderer> = {
  header: (r, ctx) => {
    const meta: string[] = [esc(ctx.now.toLocaleString())];
    if (ctx.vehicle) meta.push(`Vehicle: ${esc(ctx.vehicle)}`);
    if (r.vin) meta.push(`VIN: ${esc(r.vin)}`);
    if (r.calibrationId) meta.push(`Calibration ID: ${esc(r.calibrationId)}`);
    return `<h1>Second Look: full OBD-II check</h1>${meta.map((m) => `<p class="sub">${m}</p>`).join('')}`;
  },
  readiness: (r) => {
    if (!r.status) return `<section>${h2('MIL and readiness monitors')}<p>The car did not report readiness monitors.</p></section>`;
    const rows = r.status.monitors.map((m) => [esc(m.standard), m.ready ? 'Complete' : '<b>Not complete</b>']);
    return `<section>${h2('MIL and readiness monitors')}<p>MIL: <b>${r.status.milOn ? 'ON' : 'off'}</b>; DTC count reported: ${esc(r.status.codeCount)}.<br>${esc(readinessSummaryStandard(r.status))}</p>${rows.length ? table(['Monitor', 'State'], rows, ['70%', '30%']) : ''}</section>`;
  },
  stored: (r) => dtcTable('Stored DTCs (mode 03)', r.stored),
  pending: (r) => dtcTable('Pending DTCs (mode 07)', r.pending),
  permanent: (r) => dtcTable('Permanent DTCs (mode 0A)', r.permanent),
  freeze: (r) => {
    const f = r.freeze;
    if (!f) return '';
    const bits: [string, number | null, string][] = [
      ['Engine RPM', f.rpm, 'rpm'],
      ['Engine coolant temperature', f.coolantC, '°C'],
      ['Vehicle speed', f.speedKmh, 'km/h'],
      ['Calculated engine load', f.loadPct, '%'],
      ['Short-term fuel trim', f.shortTrimPct, '%'],
      ['Long-term fuel trim', f.longTrimPct, '%'],
    ];
    const rows = bits.filter(([, v]) => v !== null).map(([l, v, u]) => [esc(l), esc(`${v} ${u}`)]);
    const note = trimNoteStandard(f);
    return `<section>${h2(`Freeze frame for ${f.code}`)}${rows.length ? table(['Reading', 'Value'], rows, ['65%', '35%']) : '<p>No readings saved.</p>'}${note ? `<p>${esc(note)}</p>` : ''}</section>`;
  },
  live: (r) => {
    const rows = r.live.map((l) => {
      const warn = (l.pid === 0x06 || l.pid === 0x07) && Math.abs(l.value) >= TRIM_WARN ? ' <b>(far from zero)</b>' : '';
      return [esc(l.standard), `PID ${hex2(l.pid)}`, `${esc(l.value)}${l.unit ? ` ${esc(l.unit)}` : ''}${warn}`];
    });
    if (r.batteryVolts !== null) rows.push(['Battery voltage at the OBD port', '', `${esc(r.batteryVolts)} V`]);
    return `<section>${h2('Live data (mode 01)')}${rows.length ? table(['Reading', 'PID', 'Value'], rows, ['52%', '16%', '32%']) : '<p>None reported.</p>'}</section>`;
  },
  units: (r) => {
    if (r.responders.length === 0) return `<section>${h2('Control units that responded')}<p>Unknown.</p></section>`;
    const rows = r.responders.map((a) => [esc(a), esc(responderStandardName(a))]);
    return `<section>${h2('Control units that responded')}${table(['Address', 'Unit'], rows, ['25%', '75%'])}</section>`;
  },
};

/**
 * The full check as one self-contained HTML page. Every section in the shared registry is included, in order:
 * sections with a renderer above get a layout, any other (verdict, VIN, Mode 06, ...) shows its text lines.
 */
export function buildHtmlReport(result: FullCheckResult, ctx: ReportContext, options: HtmlOptions = {}): string {
  const r: FullCheckResult = options.includeVin === false ? { ...result, vin: null, vinInfo: undefined } : result;
  const body = SECTIONS.map((s) => {
    const custom = HTML_RENDERERS[s.id];
    if (custom) return custom(r, ctx);
    const lines = s.text(r, ctx);
    return lines.length > 0 ? `<section>${preBlock(lines)}</section>` : '';
  })
    .filter(Boolean)
    .join('');
  return htmlDocument('Second Look report', body);
}
