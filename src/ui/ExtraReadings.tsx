import { Text, View } from 'react-native';
import { DtcEntry } from '../dtc/dtcDatabase';
import { freezeRows, trimNote } from '../obd/freezeFrame';
import { FreezeFrame } from '../obd/scanner';
import { TermLabel } from './TermLabel';
import { fonts, makeStyles } from './theme';

/** Faults the car has noticed but not yet confirmed. They do not light the check-engine light yet. */
export function PendingPanel({ entries }: { entries: DtcEntry[] }) {
  const styles = useStyles();
  if (entries.length === 0) return null;
  return (
    <View style={styles.panel}>
      <TermLabel plain="Possible problems building up" standard="Pending DTCs" bold />
      <Text style={styles.sub}>The car noticed these once but has not confirmed them, so there is no warning light yet. If they come back they turn into real codes.</Text>
      {entries.map((e) => (
        <View key={e.code} style={styles.row}>
          <Text style={styles.code}>{e.code}</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{e.short_description}</Text>
            {!!e.likely_causes[0] && <Text style={styles.sub}>{e.likely_causes[0]}</Text>}
          </View>
        </View>
      ))}
    </View>
  );
}

/** The car's own record of the engine at the moment the first code was stored. */
export function FreezeFrameCard({ freeze }: { freeze: FreezeFrame | null | undefined }) {
  const styles = useStyles();
  const rows = freeze ? freezeRows(freeze) : [];
  if (!freeze || rows.length === 0) return null;
  const note = trimNote(freeze);
  return (
    <View style={styles.panel}>
      <TermLabel plain={`When ${freeze.code} was saved`} standard="Freeze frame" bold />
      <Text style={styles.sub}>The car recorded these readings at that moment. They help tell a mechanic what the engine was doing.</Text>
      {rows.map((r) => (
        <View key={r.label} style={styles.line}>
          <TermLabel plain={r.label} standard={r.standard} />
          <Text style={styles.value}>{r.value}</Text>
        </View>
      ))}
      {!!note && <Text style={styles.note}>{note}</Text>}
    </View>
  );
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    panel: { alignSelf: 'stretch', backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 18, padding: 14, gap: 8, ...t.shadow },
    head: { fontFamily: fonts.uiBold, fontSize: 16, color: c.text },
    sub: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 21, color: c.muted },
    row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, backgroundColor: c.raised, borderRadius: 12, padding: 12 },
    code: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 1, color: t.urgency.Moderate.fg },
    title: { fontFamily: fonts.uiBold, fontSize: 15, color: c.text },
    line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: c.line, paddingTop: 8 },
    value: { fontFamily: fonts.mono, fontSize: 14, color: c.text },
    note: { fontFamily: fonts.uiBold, fontSize: 14, lineHeight: 21, color: t.urgency.Moderate.fg },
  } as const;
});
