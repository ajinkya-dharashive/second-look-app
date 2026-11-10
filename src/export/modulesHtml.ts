import { buildModulesReport, moduleIdentityLine, moduleStandardName, MODULES_NOTE_STANDARD } from '../obd/modulesReport';
import type { ModulesResult } from '../obd/modulesScan';
import { describeStatusStandard, readDtcs } from '../obd/udsDtc';
import { esc, htmlDocument, preBlock, table } from './escape';

const hex2 = (n: number) => n.toString(16).toUpperCase().padStart(2, '0');

/** The other-control-units scan as one self-contained HTML page. Never includes the VIN, like the text report. */
export function buildModulesHtml(r: ModulesResult, vehicle: string | null, now: Date = new Date(r.timestamp)): string {
  const head = `<h1>Second Look: other control units (beta)</h1><p class="sub">${esc(now.toLocaleString())}</p>${vehicle ? `<p class="sub">Vehicle: ${esc(vehicle)}</p>` : ''}<p class="sub">Protocol: ${esc(r.protocol ?? 'unknown')}</p>`;
  if (!r.scannable) {
    // Reuse the text report for the one case with nothing to tabulate (drop its own header lines).
    const lines = buildModulesReport(r, vehicle, now).split('\n');
    return htmlDocument('Second Look report', head + preBlock(lines.slice(lines.indexOf('') + 1)));
  }
  const parts = [`<p>${r.modules.length} control unit${r.modules.length === 1 ? '' : 's'} responded${r.cancelled ? ' (stopped early)' : ''}.</p>`];
  for (const m of r.modules) {
    parts.push(`<section><h2>${esc(moduleStandardName(m.requestId, m.identity))}</h2><p class="muted">Request ${esc(m.requestId)}, response ${esc(m.responseId)}${moduleIdentityLine(m.identity) ? `. ${esc(moduleIdentityLine(m.identity) ?? '')}` : ''}</p>`);
    if (m.read.kind === 'faults' || m.read.kind === 'partial') {
      const dtcs = readDtcs(m.read);
      if (m.read.kind === 'partial') parts.push(`<p><b>Incomplete:</b> the reply was cut short (adapter buffer or lost frames). ${dtcs.length} DTC${dtcs.length === 1 ? '' : 's'} received.</p>`);
      if (dtcs.length === 0) {
        if (m.read.kind === 'faults') parts.push('<p>No DTCs stored.</p>');
      } else {
        const rows = dtcs.map((d) => [`<b>${esc(d.raw)}</b>`, esc(d.sae), esc(`0x${hex2(d.status)}`), esc(describeStatusStandard(d.status).join(', ') || 'no status bits set')]);
        parts.push(table(['Code', 'SAE form', 'Status', 'Meaning'], rows, ['18%', '16%', '12%', '54%']));
      }
    } else if (m.read.kind === 'refused') parts.push(`<p>Negative response to ReadDTCInformation (NRC 0x${hex2(m.read.code)}).</p>`);
    else parts.push('<p>No response to ReadDTCInformation.</p>');
    parts.push('</section>');
  }
  parts.push(`<p class="muted">${esc(MODULES_NOTE_STANDARD)}</p>`);
  return htmlDocument('Second Look report', head + parts.join(''));
}
