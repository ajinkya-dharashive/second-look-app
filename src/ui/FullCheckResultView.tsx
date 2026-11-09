import { useState } from 'react';
import { Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { readinessSummary, responderName, responderStandardName, TRIM_WARN } from '../obd/fullCheck';
import { NOT_CHECKED } from '../obd/fullReport';
import type { FullCheckResult } from '../obd/fullScan';
import { freezeRows, trimNote } from '../obd/freezeFrame';
import { Collapsible, ExpandAll } from './Collapsible';
import { TermLabel } from './TermLabel';
import { fonts, makeStyles, useTheme } from './theme';

type SectionId = 'readiness' | 'stored' | 'pending' | 'permanent' | 'freeze' | 'live' | 'about';

const count = (n: number, one: string) => (n === 0 ? 'None' : `${n} ${one}${n === 1 ? '' : 's'}`);

/** One finished Full check: summary, Share at the top, then sections that open and close. Used live and from History. */
export function FullCheckResultView({ result, onShare }: { result: FullCheckResult; onShare: (r: FullCheckResult) => void }) {
  const styles = useStyles();
  const { urgency } = useTheme();
  const problems = result.stored.length + result.permanent.length;
  const tone = problems > 0 || result.status?.milOn ? 'Moderate' : 'Low';
  const freeze = result.freeze ? freezeRows(result.freeze) : [];
  const freezeNote = result.freeze ? trimNote(result.freeze) : '';

  // Sections that hold problems start open; the rest start closed.
  const [open, setOpen] = useState<Record<SectionId, boolean>>({
    readiness: false,
    stored: result.stored.length > 0,
    pending: result.pending.length > 0,
    permanent: result.permanent.length > 0,
    freeze: false,
    live: false,
    about: false,
  });
  const ids = Object.keys(open) as SectionId[];
  const allOpen = ids.every((i) => open[i]);
  const toggle = (id: SectionId) => setOpen((o) => ({ ...o, [id]: !o[id] }));
  const setAll = () => setOpen(Object.fromEntries(ids.map((i) => [i, !allOpen])) as Record<SectionId, boolean>);

  const codes = (title: string, standard: string, note: string, list: FullCheckResult['stored'], id: SectionId) => (
    <Collapsible plain={title} standard={standard} summary={count(list.length, 'code')} open={open[id]} onToggle={() => toggle(id)}>
      <Text style={styles.muted}>{list.length === 0 ? 'None.' : note}</Text>
      {list.map((e) => (
        <View key={e.code} style={styles.codeRow}>
          <Text style={styles.code}>{e.code}</Text>
          <Text style={[styles.body, { flex: 1 }]}>{e.short_description}</Text>
        </View>
      ))}
    </Collapsible>
  );

  return (
    <>
      <View style={[styles.summary, { backgroundColor: urgency[tone].bg }]} accessibilityRole="summary">
        <Text style={[styles.summaryHead, { color: urgency[tone].fg }]}>
          {problems === 0 && !result.status?.milOn ? 'No engine or exhaust problems' : `${result.stored.length} saved, ${result.permanent.length} that stay until fixed`}
        </Text>
        <Text style={[styles.summaryBody, { color: urgency[tone].fg }]}>
          {result.status ? `Check-engine light is ${result.status.milOn ? 'ON' : 'off'}. ` : ''}
          {result.pending.length > 0 ? `${result.pending.length} possible problem${result.pending.length > 1 ? 's' : ''} building up.` : 'Nothing is building up.'}
        </Text>
      </View>

      <Pressable accessibilityRole="button" onPress={() => onShare(result)} style={styles.outlined}>
        <Text style={styles.outlinedText}>Share report</Text>
      </Pressable>
      <ExpandAll allOpen={allOpen} onPress={setAll} />

      {result.status && (
        <Collapsible
          plain={'The car’s own health tests'}
          standard="Readiness monitors"
          summary={`${result.status.monitors.filter((m) => m.ready).length}/${result.status.monitors.length} done`}
          open={open.readiness}
          onToggle={() => toggle('readiness')}
        >
          <Text style={styles.body}>{readinessSummary(result.status)}</Text>
          {result.status.monitors.map((m) => (
            <View key={m.name} style={styles.line}>
              <TermLabel plain={m.name} standard={m.standard} />
              <Text style={[styles.value, { color: m.ready ? urgency.Low.fg : urgency.Moderate.fg }]}>{m.ready ? 'FINISHED' : 'NOT YET'}</Text>
            </View>
          ))}
        </Collapsible>
      )}

      {codes('Problems the car has saved', 'Stored DTCs', 'Confirmed by the car.', result.stored, 'stored')}
      {codes('Possible problems', 'Pending DTCs', 'The car noticed these once but has not confirmed them.', result.pending, 'pending')}
      {codes('Problems that stay until fixed', 'Permanent DTCs', "These stay on the car's list until it checks and sees the repair worked.", result.permanent, 'permanent')}

      {freeze.length > 0 && result.freeze && (
        <Collapsible plain={`When ${result.freeze.code} was saved`} standard="Freeze frame" summary={`${freeze.length} readings`} open={open.freeze} onToggle={() => toggle('freeze')}>
          <Text style={styles.muted}>The car recorded these readings at that moment. They help tell a mechanic what the engine was doing.</Text>
          {freeze.map((r) => (
            <View key={r.label} style={styles.line}>
              <TermLabel plain={r.label} standard={r.standard} />
              <Text style={styles.value}>{r.value}</Text>
            </View>
          ))}
          {!!freezeNote && <Text style={[styles.body, { color: urgency.Moderate.fg, fontFamily: fonts.uiBold }]}>{freezeNote}</Text>}
        </Collapsible>
      )}

      <Collapsible
        plain="What the sensors read"
        standard="Live data"
        summary={result.live.length === 0 ? 'None' : `${result.live.length} readings`}
        open={open.live}
        onToggle={() => toggle('live')}
      >
        {result.live.length === 0 && <Text style={styles.body}>The car gave no sensor readings.</Text>}
        {result.live.map((l) => {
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
        {result.batteryVolts !== null && (
          <View style={styles.line}>
            <TermLabel plain="Battery voltage at the scanner plug" standard="Battery voltage at the OBD port" />
            <Text style={styles.value}>{result.batteryVolts} V</Text>
          </View>
        )}
      </Collapsible>

      <Collapsible plain="About the car" open={open.about} onToggle={() => toggle('about')}>
        <View style={styles.line}>
          <TermLabel plain="Chassis number" standard="VIN" />
          <Text style={styles.value}>{result.vin ?? 'not given'}</Text>
        </View>
        <View style={styles.line}>
          <TermLabel plain="Car software number" standard="Calibration ID" />
          <Text style={styles.value}>{result.calibrationId ?? 'not given'}</Text>
        </View>
        <View style={{ marginTop: 4 }}>
          <TermLabel plain="Car computers that answered" standard="Control units that responded" />
        </View>
        {result.responders.length === 0 && <Text style={styles.muted}>Not known</Text>}
        {result.responders.map((a) => (
          <View key={a} style={styles.line}>
            <TermLabel plain={responderName(a)} standard={responderStandardName(a)} />
            <Text style={styles.value}>{a}</Text>
          </View>
        ))}
      </Collapsible>

      <Text style={styles.muted}>{NOT_CHECKED}</Text>
      <Text style={styles.foot}>The shared report uses the standard names a garage expects, and includes the VIN.</Text>
    </>
  );
}

const useStyles = makeStyles((t) => {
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
