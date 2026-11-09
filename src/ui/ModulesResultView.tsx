import { useState } from 'react';
import { Text, View } from 'react-native';
import type { DtcEntry } from '../dtc/dtcDatabase';
import { MODULES_NOTE, moduleName, moduleStandardName, moduleSummary } from '../obd/modulesReport';
import type { ModulesResult } from '../obd/modulesScan';
import { describeStatus, describeStatusStandard, isActiveFault } from '../obd/udsDtc';
import { Collapsible, ExpandAll } from './Collapsible';
import { Pressable } from './Pressable';
import { fonts, makeStyles, useTheme } from './theme';

const faultCount = (m: ModulesResult['modules'][number]) => (m.read.kind === 'faults' ? m.read.dtcs.length : 0);

/** One finished scan of the car's other computers: Share at the top, then one section per computer. */
export function ModulesResultView({ result, onShare, lookup }: { result: ModulesResult; onShare: (r: ModulesResult) => void; lookup: (code: string) => DtcEntry }) {
  const styles = useStyles();
  const { urgency } = useTheme();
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
      <Pressable accessibilityRole="button" onPress={() => onShare(result)} style={styles.outlined}>
        <Text style={styles.outlinedText}>Share report</Text>
      </Pressable>
      {result.modules.length > 1 && <ExpandAll allOpen={allOpen} onPress={setAll} />}

      {result.modules.map((m) => {
        const n = faultCount(m);
        return (
          <Collapsible
            key={m.requestId}
            plain={moduleName(m.requestId)}
            standard={moduleStandardName(m.requestId)}
            summary={m.read.kind === 'faults' ? (n === 0 ? 'No faults' : `${n} fault${n === 1 ? '' : 's'}`) : m.read.kind === 'refused' ? 'Refused' : 'Answered'}
            open={!!open[m.requestId]}
            onToggle={() => setOpen((o) => ({ ...o, [m.requestId]: !o[m.requestId] }))}
          >
            <Text style={styles.muted}>Address {m.responseId}</Text>
            <Text style={styles.body}>{moduleSummary(m)}</Text>
            {m.read.kind === 'faults' &&
              m.read.dtcs.map((d) => {
                const entry = lookup(d.sae);
                const active = isActiveFault(d.status);
                return (
                  <View key={d.raw + d.status} style={styles.fault}>
                    <View style={styles.faultHead}>
                      <Text style={styles.code}>{d.raw}</Text>
                      <Text style={[styles.pill, { color: active ? urgency.Critical.fg : urgency.Informational.fg }]}>{active ? 'HAPPENING NOW' : 'SAVED'}</Text>
                    </View>
                    <Text style={styles.body}>
                      {entry.source === 'unknown' ? `Code ${d.sae}. We do not have a description for it. Look up ${d.raw} for your car’s make.` : `${d.sae}: ${entry.short_description}`}
                    </Text>
                    <Text style={styles.muted}>{describeStatus(d.status).join(', ') || 'no extra notes'}</Text>
                    {describeStatusStandard(d.status).length > 0 && <Text style={styles.technical}>{describeStatusStandard(d.status).join(', ')}</Text>}
                  </View>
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
    technical: { fontFamily: fonts.ui, fontSize: 12, lineHeight: 16, color: c.muted },
    foot: { fontFamily: fonts.ui, fontSize: 12, lineHeight: 17, color: c.muted, textAlign: 'center' },
  } as const;
});
