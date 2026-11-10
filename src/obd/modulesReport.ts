import type { ModuleFound, ModulesResult } from './modulesScan';
import { describeStatusStandard, isActiveFault, readDtcs } from './udsDtc';

/** The two addresses whose job is standard; any other computer is only known by its address. */
export function moduleName(requestId: string): string {
  if (requestId === '7E0') return 'Engine computer';
  if (requestId === '7E1') return 'Gearbox computer';
  return 'Car computer (name not known)';
}

/** The standard name for the same unit. */
export function moduleStandardName(requestId: string): string {
  if (requestId === '7E0') return 'Engine control unit (ECU)';
  if (requestId === '7E1') return 'Transmission control unit (TCU)';
  return 'Control unit (name not known)';
}

/** One line on what a unit's fault memory held, for the screen and the report. */
export function moduleSummary(m: ModuleFound): string {
  switch (m.read.kind) {
    case 'faults': {
      const n = m.read.dtcs.length;
      if (n === 0) return 'No problems saved.';
      const active = m.read.dtcs.filter((d) => isActiveFault(d.status)).length;
      return `${n} problem${n > 1 ? 's' : ''} saved${active > 0 ? `, ${active} happening now` : ', none happening now'}.`;
    }
    case 'partial': {
      const n = m.read.dtcs.length;
      return `The list was cut short on the way, so this is not everything. ${n === 0 ? 'None came through' : `${n} problem${n > 1 ? 's' : ''} came through`}.`;
    }
    case 'refused':
      return m.read.code === 0x11 || m.read.code === 0x12
        ? 'It answered, but it will not share its problems this way. It may need the maker’s own tool.'
        : 'It answered, but refused to share its problems.';
    case 'none':
      return 'It answered, but gave no list.';
  }
}

/** The note in the standard words, for the shared report. */
export const MODULES_NOTE_STANDARD =
  'Beta. Reads DTCs from other control units over the CAN bus with UDS service 0x19 (ReadDTCInformation, sub-function 0x02, status mask 0xAF: faults only, not tests that have not finished), after probing request IDs 0x700 to 0x7FF with TesterPresent (0x3E). Most unit names are unknown, so units are listed by address. Some vehicles hide their control units from a plug-in adapter.';

export const MODULES_NOTE =
  'Beta. This asks the car’s other computers to list their saved problems, the same way a garage tool does. We do not know most of their names, so they are listed by address. Some cars hide their computers from a plug-in scanner.';

/** A plain-text report of a control unit scan, in the standard names a garage expects. Never includes the VIN. */
export function buildModulesReport(r: ModulesResult, vehicle: string | null, now: Date = new Date(r.timestamp)): string {
  const out = ['Second Look: other control units (beta)', now.toLocaleString()];
  if (vehicle) out.push(`Vehicle: ${vehicle}`);
  out.push(`Protocol: ${r.protocol ?? 'unknown'}`);
  out.push('');
  if (!r.scannable) {
    out.push('This vehicle does not use 11-bit CAN, so its other control units were not scanned.');
    return out.join('\n');
  }
  out.push(`${r.modules.length} control unit${r.modules.length === 1 ? '' : 's'} responded${r.cancelled ? ' (stopped early)' : ''}.`);
  for (const m of r.modules) {
    out.push('');
    out.push(`${moduleStandardName(m.requestId)}  (request ${m.requestId}, response ${m.responseId})`);
    if (m.read.kind === 'faults' || m.read.kind === 'partial') {
      const dtcs = readDtcs(m.read);
      if (m.read.kind === 'partial') out.push(`  Incomplete: the reply was cut short (adapter buffer or lost frames). ${dtcs.length} DTC${dtcs.length === 1 ? '' : 's'} received.`);
      else out.push(dtcs.length === 0 ? '  No DTCs stored.' : `  ${dtcs.length} DTC${dtcs.length > 1 ? 's' : ''} stored.`);
      for (const d of dtcs) {
        out.push(`  ${d.raw}  (${d.sae})  status 0x${d.status.toString(16).toUpperCase().padStart(2, '0')}: ${describeStatusStandard(d.status).join(', ') || 'no status bits set'}`);
      }
    } else if (m.read.kind === 'refused') {
      out.push(`  Negative response to ReadDTCInformation (NRC 0x${m.read.code.toString(16).toUpperCase().padStart(2, '0')}).`);
    } else {
      out.push('  No response to ReadDTCInformation.');
    }
  }
  out.push('');
  out.push(MODULES_NOTE_STANDARD);
  return out.join('\n');
}
