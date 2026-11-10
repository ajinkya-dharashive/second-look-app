import { useState } from 'react';
import { Text, View } from 'react-native';
import type { DtcEntry } from '../dtc/dtcDatabase';
import { MODULES_NOTE, moduleIdentityLine, moduleName, moduleStandardName, moduleSummary } from '../obd/modulesReport';
import type { ModulesResult } from '../obd/modulesScan';
import { describeStatus, describeStatusStandard, isActiveFault, readDtcs } from '../obd/udsDtc';
import { Collapsible, ExpandAll } from './Collapsible';
import { DtcRow } from './DtcRow';
import { fonts, makeStyles } from './theme';

const faultCount = (m: ModulesResult['modules'][number]) => readDtcs(m.read).length;

/** One finished scan of the car's other computers: Share at the top, then one section per computer. */
export function ModulesResultView({ result, lookup }: { result: ModulesResult; lookup: (code: string) => DtcEntry }) {
  const styles = useStyles();
  // Computers that hold faults start open; the rest start closed.
  const [open, setOpen] = useState<Record<string, boolean>>(() => Object.fromEntries(result.modules.map((m) => [m.requestId, faultCount(m) > 0])));
  const allOpen = result.modules.length > 0 && result.modules.every((m) => open[m.requestId]);
  const setAll = () => setOpen(Object.fromEntries(result.modules.map((m) => [m.requestId, !allOpen])));

  if (!result.scannable) {
    return (
      <>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Not scanned</Text>
          <Text style={styles.body}>
            This car&apos;s other computers talk in an older way that this scan cannot use. Older cars often use a slower single wire for them, which a plug-in Bluetooth scanner usually cannot reach.
          </Text>
        </View>
        <Text style={styles.foot}>{MODULES_NOTE}</Text>
      </>
    );
  }

  return (
    <>
      <Text style={styles.muted}>
        {result.modules.length} car computer{result.modules.length === 1 ? '' : 's'} answered{result.cancelled ? ' before you stopped it' : ''}. Connection type: {result.protocol ?? 'not known'}.
      </Text>
      {result.modules.length > 1 && <ExpandAll allOpen={allOpen} onPress={setAll} />}

      {result.modules.map((m) => {
        const n = faultCount(m);
        return (
          <Collapsible
            key={m.requestId}
            plain={moduleName(m.requestId, m.identity)}
            standard={moduleStandardName(m.requestId, m.identity)}
            summary={
              m.read.kind === 'faults'
                ? n === 0
                  ? 'No faults'
                  : `${n} fault${n === 1 ? '' : 's'}`
                : m.read.kind === 'partial'
                  ? `${n} so far, cut short`
                  : m.read.kind === 'refused'
                    ? 'Refused'
                    : 'Answered'
            }
            open={!!open[m.requestId]}
            onToggle={() => setOpen((o) => ({ ...o, [m.requestId]: !o[m.requestId] }))}
          >
            <Text style={styles.muted}>Address {m.responseId}</Text>
            {moduleIdentityLine(m.identity) && <Text style={styles.muted}>{moduleIdentityLine(m.identity)}</Text>}
            <Text style={styles.body}>{moduleSummary(m)}</Text>
            {readDtcs(m.read).map((d) => {
                const entry = lookup(d.sae);
                const active = isActiveFault(d.status);
                return (
                  <DtcRow
                    key={d.raw + d.status}
                    entry={entry}
                    note={active ? 'Happening now' : 'Saved by this computer'}
                    explanation={entry.source === 'unknown' ? `Code ${d.sae}. We do not have a description for it. Look up ${d.raw} for your car’s make.` : undefined}
                  >
                    <Text style={[styles.detailHead, { marginTop: 10 }]}>What this computer noted</Text>
                    <Text style={styles.muted}>{describeStatus(d.status).join(', ') || 'no extra notes'}</Text>
                    {describeStatusStandard(d.status).length > 0 && <Text style={styles.technical}>{describeStatusStandard(d.status).join(', ')}</Text>}
                    <Text style={styles.technical}>Raw code {d.raw}</Text>
                  </DtcRow>
                );
              })}
          </Collapsible>
        );
      })}
      {result.modules.length <= 1 && (
        <Text style={styles.muted}>Only the engine computer answered. That is common: many cars hide their other computers from a plug-in scanner.</Text>
      )}
      <Text style={styles.foot}>{MODULES_NOTE}</Text>
    </>
  );
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    muted: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 21, color: c.muted },
    body: { fontFamily: fonts.ui, fontSize: 15, lineHeight: 22, color: c.text },
    card: { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 18, padding: 16, gap: 8, ...t.shadow },
    cardTitle: { fontFamily: fonts.uiBold, fontSize: 17, color: c.text },
    outlined: { borderColor: c.line, borderWidth: 1, borderRadius: 11, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
    outlinedText: { fontFamily: fonts.uiBold, fontSize: 15, color: c.text },
    fault: { backgroundColor: c.raised, borderRadius: 12, padding: 12, gap: 4 },
    faultHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    code: { fontFamily: fonts.mono, fontSize: 14, letterSpacing: 1, color: c.text },
    pill: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.8 },
    detailHead: { fontFamily: fonts.uiBold, fontSize: 12, color: c.text },
    technical: { fontFamily: fonts.ui, fontSize: 12, lineHeight: 16, color: c.muted },
    foot: { fontFamily: fonts.ui, fontSize: 12, lineHeight: 17, color: c.muted, textAlign: 'center' },
  } as const;
});
