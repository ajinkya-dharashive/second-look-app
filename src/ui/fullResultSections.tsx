import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { readinessSummary, responderName, responderStandardName, TRIM_WARN } from '../obd/fullCheck';
import { NOT_CHECKED, NOT_CHECKED_WITH_MODULES } from '../report/sections/notChecked';
import type { FullCheckResult } from '../obd/fullScan';
import { freezeRows, trimNote } from '../obd/freezeFrame';
import { Collapsible } from './Collapsible';
import { DtcRow } from './DtcRow';
import { verdictResultSection } from './FullVerdictCard'; // slot A (plan A)
import { mode06ResultSections } from './Mode06Card'; // slot F (plan F)
import { modulesResultSection } from './ModulesCard';
import { TermLabel } from './TermLabel';
import { fonts, makeStyles, useTheme } from './theme';
import { VinCard } from './VinCard'; // slot C (plan C)

export const useResultStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    muted: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 21, color: c.muted },
    body: { fontFamily: fonts.ui, fontSize: 15, lineHeight: 22, color: c.text },
    outlined: { borderColor: c.line, borderWidth: 1, borderRadius: 11, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
    outlinedText: { fontFamily: fonts.uiBold, fontSize: 15, color: c.text },
    summary: { borderRadius: 16, padding: 16, gap: 6 },
    summaryHead: { fontFamily: fonts.uiBold, fontSize: 18, letterSpacing: -0.4 },
    summaryBody: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 21 },
    line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 8 },
    value: { fontFamily: fonts.mono, fontSize: 14, color: c.text, textAlign: 'right', flexShrink: 1 },
    codeRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, backgroundColor: c.raised, borderRadius: 12, padding: 12 },
    code: { fontFamily: fonts.mono, fontSize: 14, letterSpacing: 1, color: t.urgency.Moderate.fg },
    foot: { fontFamily: fonts.ui, fontSize: 12, color: c.muted, textAlign: 'center' },
  } as const;
});

export interface ResultCtx {
  styles: ReturnType<typeof useResultStyles>;
  urgency: ReturnType<typeof useTheme>['urgency'];
  /** Open or closed, for a collapsible section. Always false for a section that is not collapsible. */
  open: boolean;
  toggle: () => void;
  /** Present while the owner is choosing which codes to clear. Only the code sections read it. */
  selection?: { selected: ReadonlySet<string>; toggle: (code: string) => void };
}

export interface ResultSection {
  id: string;
  /** Lower shows first. */
  order: number;
  /** True when the section is a card that opens and closes; it then joins "Expand all". */
  collapsible?: boolean;
  /** Whether a collapsible section starts open. Closed when absent. */
  defaultOpen?(r: FullCheckResult): boolean;
  /** null means nothing to show. */
  render(r: FullCheckResult, ctx: ResultCtx): ReactNode | null;
}

const count = (n: number, one: string) => (n === 0 ? 'None' : `${n} ${one}${n === 1 ? '' : 's'}`);

function codeCard(
  id: string,
  order: number,
  title: string,
  standard: string,
  note: string,
  pick: (r: FullCheckResult) => FullCheckResult['stored'],
  /** Stored and possible problems can be ticked for clearing; permanent ones stay until the car sees the repair worked. */
  canClear = true,
): ResultSection {
  return {
    id,
    order,
    collapsible: true,
    defaultOpen: (r) => pick(r).length > 0,
    render: (r, { styles, open, toggle, selection }) => {
      const list = pick(r);
      const choosing = !!selection && canClear;
      return (
        <Collapsible plain={title} standard={standard} summary={count(list.length, 'code')} open={open || (choosing && list.length > 0)} onToggle={toggle}>
          <Text style={styles.muted}>{list.length === 0 ? 'None.' : note}</Text>
          {selection && !canClear && list.length > 0 && <Text style={styles.muted}>Clearing does not remove these, so they cannot be ticked.</Text>}
          {list.map((e) => (
            <DtcRow key={e.code} entry={e} selectable={choosing} selected={!!selection?.selected.has(e.code)} onToggle={() => selection?.toggle(e.code)} />
          ))}
        </Collapsible>
      );
    },
  };
}

export const coreResultSections: ResultSection[] = [
  {
    id: 'readiness',
    order: 100,
    collapsible: true,
    render: (r, { styles, urgency, open, toggle }) =>
      r.status && (
        <Collapsible
          plain={'The car’s own health tests'}
          standard="Readiness monitors"
          summary={`${r.status.monitors.filter((m) => m.ready).length}/${r.status.monitors.length} done`}
          open={open}
          onToggle={toggle}
        >
          <Text style={styles.body}>{readinessSummary(r.status)}</Text>
          {r.status.monitors.map((m) => (
            <View key={m.name} style={styles.line}>
              <TermLabel plain={m.name} standard={m.standard} />
              <Text style={[styles.value, { color: m.ready ? urgency.Low.fg : urgency.Moderate.fg }]}>{m.ready ? 'FINISHED' : 'NOT YET'}</Text>
            </View>
          ))}
        </Collapsible>
      ),
  },
  codeCard('stored', 200, 'Problems the car has saved', 'Stored DTCs', 'Confirmed by the car.', (r) => r.stored),
  codeCard('pending', 300, 'Possible problems', 'Pending DTCs', 'The car noticed these once but has not confirmed them.', (r) => r.pending),
  codeCard('permanent', 400, 'Problems that stay until fixed', 'Permanent DTCs', "These stay on the car's list until it checks and sees the repair worked.", (r) => r.permanent, false),
  {
    id: 'freeze',
    order: 500,
    collapsible: true,
    render: (r, { styles, urgency, open, toggle }) => {
      const freeze = r.freeze ? freezeRows(r.freeze) : [];
      const freezeNote = r.freeze ? trimNote(r.freeze) : '';
      return (
        freeze.length > 0 &&
        r.freeze && (
          <Collapsible plain={`When ${r.freeze.code} was saved`} standard="Freeze frame" summary={`${freeze.length} readings`} open={open} onToggle={toggle}>
            <Text style={styles.muted}>The car recorded these readings at that moment. They help tell a mechanic what the engine was doing.</Text>
            {freeze.map((row) => (
              <View key={row.label} style={styles.line}>
                <TermLabel plain={row.label} standard={row.standard} />
                <Text style={styles.value}>{row.value}</Text>
              </View>
            ))}
            {!!freezeNote && <Text style={[styles.body, { color: urgency.Moderate.fg, fontFamily: fonts.uiBold }]}>{freezeNote}</Text>}
          </Collapsible>
        )
      );
    },
  },
  {
    id: 'live',
    order: 600,
    collapsible: true,
    render: (r, { styles, urgency, open, toggle }) => (
      <Collapsible plain="What the sensors read" standard="Live data" summary={r.live.length === 0 ? 'None' : `${r.live.length} readings`} open={open} onToggle={toggle}>
        {r.live.length === 0 && <Text style={styles.body}>The car gave no sensor readings.</Text>}
        {r.live.map((l) => {
          const far = (l.pid === 0x06 || l.pid === 0x07) && Math.abs(l.value) >= TRIM_WARN;
          return (
            <View key={l.pid} style={styles.line}>
              <TermLabel plain={l.label} standard={l.standard} />
              <Text style={[styles.value, far && { color: urgency.Moderate.fg }]}>
                {l.value}
                {l.unit ? ` ${l.unit}` : ''}
              </Text>
            </View>
          );
        })}
        {r.batteryVolts !== null && (
          <View style={styles.line}>
            <TermLabel plain="Battery voltage at the scanner plug" standard="Battery voltage at the OBD port" />
            <Text style={styles.value}>{r.batteryVolts} V</Text>
          </View>
        )}
      </Collapsible>
    ),
  },
  {
    id: 'about',
    order: 700,
    collapsible: true,
    render: (r, { styles, open, toggle }) => (
      <Collapsible plain="About the car" open={open} onToggle={toggle}>
        <View style={styles.line}>
          <TermLabel plain="Chassis number" standard="VIN" />
          <Text style={styles.value}>{r.vin ?? 'not given'}</Text>
        </View>
        <View style={styles.line}>
          <TermLabel plain="Car software number" standard="Calibration ID" />
          <Text style={styles.value}>{r.calibrationId ?? 'not given'}</Text>
        </View>
        <View style={{ marginTop: 4 }}>
          <TermLabel plain="Car computers that answered" standard="Control units that responded" />
        </View>
        {r.responders.length === 0 && <Text style={styles.muted}>Not known</Text>}
        {r.responders.map((a) => (
          <View key={a} style={styles.line}>
            <TermLabel plain={responderName(a)} standard={responderStandardName(a)} />
            <Text style={styles.value}>{a}</Text>
          </View>
        ))}
      </Collapsible>
    ),
  },
  {
    id: 'notChecked',
    order: 800,
    render: (r, { styles }) => (
      <>
        <Text style={styles.muted}>{r.modules?.scannable ? NOT_CHECKED_WITH_MODULES : NOT_CHECKED}</Text>
        <Text style={styles.foot}>The shared report uses the standard names a garage expects, and includes the VIN.</Text>
      </>
    ),
  },
];

export const RESULT_SECTIONS: ResultSection[] = [
  ...coreResultSections,
  // --- slot A: verdict (plan A) ---
  verdictResultSection,
  // --- slot C: vehicle identity from VIN (plan C) ---
  { id: 'vin', order: 150, render: (r: FullCheckResult) => <VinCard vin={r.vin} /> },
  // --- slot F: Mode 06 test results (plan F) ---
  ...mode06ResultSections,
  modulesResultSection,
].sort((a, b) => a.order - b.order);
