import type { ModuleFound, ModuleIdentity, ModulesResult } from './modulesScan';
import { guessRoleFromCodes, roleFromAbbreviation, roleFromAddress, roleFromDataSet } from './brandProfile';
import { describeStatusStandard, isActiveFault, readDtcs, type UdsDtc } from './udsDtc';

/** The job of a computer in plain words from its data-set name, or null when the profiles do not know it. */
export function plainModuleRole(identity?: ModuleIdentity, make?: string | null): string | null {
  return roleFromDataSet(identity?.dataSet, make)?.plain ?? null;
}

/**
 * The name shown for a computer: the engine and gearbox are always those; any other is named by what it does, from its data
 * set, else from its address on a make with a fixed layout, else from the standard abbreviation in its own name, else by that
 * name as reported, else by a guess from its fault codes, else it is only known by its address.
 */
export function moduleName(requestId: string, identity?: ModuleIdentity, hints: { make?: string | null; codes?: readonly string[] } = {}): string {
  if (requestId === '7E0') return 'Engine computer';
  if (requestId === '7E1') return 'Gearbox computer';
  return (
    plainModuleRole(identity, hints.make) ??
    roleFromAddress(requestId, hints.make) ??
    roleFromAbbreviation(identity?.name) ??
    identity?.name ??
    guessRoleFromCodes(hints.codes ?? []) ??
    'Car computer (name not known)'
  );
}

/** `moduleName` for a computer that was found, using its own fault codes for the guess. */
export const moduleTitle = (m: ModuleFound, make?: string | null): string => moduleName(m.requestId, m.identity, { make, codes: readDtcs(m.read).map((d) => d.sae) });

/** The standard name for the same unit. */
export function moduleStandardName(requestId: string, identity?: ModuleIdentity): string {
  if (requestId === '7E0') return 'Engine control unit (ECU)';
  if (requestId === '7E1') return 'Transmission control unit (TCU)';
  return identity?.name ?? 'Control unit (name not known)';
}

/** "Part 04L906026, data set EV_ECM20TDI": what a unit says about itself besides its name, or null. */
export function moduleIdentityLine(identity?: ModuleIdentity): string | null {
  const parts = [identity?.partNumber && `Part ${identity.partNumber}`, identity?.dataSet && `Data set ${identity.dataSet}`].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : null;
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
  'Beta. Reads DTCs from other control units over the CAN bus with UDS service 0x19 (ReadDTCInformation, sub-function 0x02, status mask 0xAF: faults only, not tests that have not finished), after probing request IDs 0x700 to 0x7FF with TesterPresent (0x3E). Units are named from what they report about themselves (service 0x22, identifiers F197, F187, F19E); the rest are listed by address. Some vehicles hide their control units from a plug-in adapter.';

export const MODULES_NOTE =
  'Beta. This asks the car’s other computers to list their saved problems, the same way a garage tool does. Each one is named if it tells us its name, and listed by address if not. Some cars hide their computers from a plug-in scanner.';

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
    out.push(`${moduleStandardName(m.requestId, m.identity)}  (request ${m.requestId}, response ${m.responseId})`);
    const who = moduleIdentityLine(m.identity);
    if (who) out.push(`  ${who}`);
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

/** Computers whose problems matter for safety: a problem happening now in one of these makes the answer "drive carefully". */
const SAFETY_ROLES = new Set(['Engine computer', 'Gearbox computer', 'Brakes (ABS and stability control)', 'Airbags (SRS)', 'Power steering']);
/** A guessed chassis or powertrain computer counts too: it is more likely brakes, steering or engine than not. */
export const isSafetyModule = (m: ModuleFound, make?: string | null): boolean => {
  const title = moduleTitle(m, make);
  return SAFETY_ROLES.has(title) || title.startsWith('Chassis computer') || title.startsWith('Powertrain computer');
};

/** One computer's problems, split into those happening now and older records it still remembers. */
export function splitFaults(m: ModuleFound): { now: UdsDtc[]; older: UdsDtc[] } {
  const all = readDtcs(m.read);
  return { now: all.filter((d) => isActiveFault(d.status)), older: all.filter((d) => !isActiveFault(d.status)) };
}

/** The computers that hold at least one problem, those with a problem happening now first. */
export function modulesWithFaults(r: ModulesResult): ModuleFound[] {
  return r.modules
    .filter((m) => readDtcs(m.read).length > 0)
    .sort((a, b) => Number(splitFaults(b).now.length > 0) - Number(splitFaults(a).now.length > 0));
}

/**
 * The other computers for the shared report, kept short: the ones with problems in full, the rest on one line each.
 * Standard names, since this goes to a garage.
 */
export function modulesBriefLines(r: ModulesResult): string[] {
  if (!r.scannable) return ['  Not read: this vehicle does not use 11-bit CAN, so its other control units were not scanned.'];
  const out: string[] = [];
  const withFaults = modulesWithFaults(r);
  for (const m of withFaults) {
    const dtcs = readDtcs(m.read);
    const title = m.identity?.name ? `${moduleStandardName(m.requestId, m.identity)}` : moduleStandardName(m.requestId);
    out.push(`  ${title} (${m.requestId}): ${dtcs.length} DTC${dtcs.length === 1 ? '' : 's'}${m.read.kind === 'partial' ? ', list incomplete' : ''}`);
    for (const d of dtcs) {
      out.push(`    ${d.raw} (${d.sae}) ${isActiveFault(d.status) ? 'active' : 'stored, not active'}: ${describeStatusStandard(d.status).join(', ') || 'no status bits set'}`);
    }
  }
  const clean = r.modules.filter((m) => m.read.kind === 'faults' && readDtcs(m.read).length === 0).map((m) => moduleStandardName(m.requestId, m.identity));
  if (clean.length > 0) out.push(`  No DTCs stored: ${clean.join('; ')}.`);
  const silent = r.modules.filter((m) => m.read.kind === 'refused' || m.read.kind === 'none').map((m) => moduleStandardName(m.requestId, m.identity));
  if (silent.length > 0) out.push(`  Did not share their DTCs: ${silent.join('; ')}.`);
  if (r.modules.length === 0) out.push('  No other control units answered.');
  return out;
}
