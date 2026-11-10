import { useState } from 'react';
import { Text } from 'react-native';
import { lookupDtc } from '../dtc/dtcDatabase';
import { makeOfCheck } from '../obd/brandProfile';
import { modulesWithFaults, moduleTitle, splitFaults } from '../obd/modulesReport';
import type { ModuleFound } from '../obd/modulesScan';
import { Collapsible } from './Collapsible';
import { DtcRow } from './DtcRow';
import type { ResultSection } from './fullResultSections';

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** One computer that has problems: its name, how many are happening now, then the problems in plain words. */
function ModuleRow({ m, make }: { m: ModuleFound; make: string | null }) {
  const [open, setOpen] = useState(false);
  const { now, older } = splitFaults(m);
  const summary = now.length > 0 ? `${now.length} now${older.length > 0 ? `, ${older.length} older` : ''}` : `${plural(older.length, 'older record')}`;
  return (
    <Collapsible plain={moduleTitle(m, make)} summary={summary} open={open} onToggle={() => setOpen((o) => !o)}>
      {[...now.map((d) => ({ d, active: true })), ...older.map((d) => ({ d, active: false }))].map(({ d, active }) => (
        <DtcRow key={d.raw + d.status} entry={lookupDtc(d.sae)} note={active ? 'Happening now' : 'Older record, not happening now'} />
      ))}
    </Collapsible>
  );
}

/**
 * The car's other computers, kept simple: one closed card, and inside it only the computers that have problems, with those
 * happening now first. Addresses, part numbers and raw codes stay out of sight; the shared report has them.
 */
export const modulesResultSection: ResultSection = {
  id: 'modules',
  order: 450,
  collapsible: true,
  defaultOpen: (r) => !!r.modules && modulesWithFaults(r.modules).some((m) => splitFaults(m).now.length > 0),
  render: (r, { styles, open, toggle }) => {
    if (!r.modules && !r.modulesNote) return null;
    if (!r.modules) {
      return (
        <Collapsible plain="The car’s other computers" summary="Not read" open={open} onToggle={toggle}>
          <Text style={styles.muted}>{r.modulesNote}</Text>
        </Collapsible>
      );
    }
    if (!r.modules.scannable) {
      return (
        <Collapsible plain="The car’s other computers" summary="Not reachable" open={open} onToggle={toggle}>
          <Text style={styles.muted}>This car’s other computers talk in an older way that a plug-in Bluetooth scanner usually cannot reach.</Text>
        </Collapsible>
      );
    }
    const withFaults = modulesWithFaults(r.modules);
    const nowCount = withFaults.filter((m) => splitFaults(m).now.length > 0).length;
    const clean = r.modules.modules.length - withFaults.length;
    const summary = withFaults.length === 0 ? 'No problems' : nowCount > 0 ? `${plural(nowCount, 'computer')} reporting now` : 'Older records only';
    return (
      <Collapsible plain="The car’s other computers" standard="Other control units (UDS)" summary={summary} open={open} onToggle={toggle}>
        <Text style={styles.muted}>
          {withFaults.length === 0
            ? `${plural(r.modules.modules.length, 'computer')} answered and none has a problem saved.`
            : `Brakes, airbags, steering, doors, dashboard and more each keep their own list. ${clean > 0 ? `${plural(clean, 'other computer')} answered with no problems saved.` : ''}`}
        </Text>
        {withFaults.map((m) => (
          <ModuleRow key={m.requestId} m={m} make={makeOfCheck(r)} />
        ))}
      </Collapsible>
    );
  },
};
