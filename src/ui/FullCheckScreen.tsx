import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { readinessSummary, responderName, responderStandardName, TRIM_WARN } from '../obd/fullCheck';
import { NOT_CHECKED } from '../obd/fullReport';
import { FULL_STEPS, FullCheckResult, FullStepId } from '../obd/fullScan';
import { FreezeFrameCard } from './ExtraReadings';
import { TermLabel } from './TermLabel';
import { fonts, makeStyles, useTheme } from './theme';

export type FullCheckOutcome = { result: FullCheckResult } | { error: string };

interface Props {
  /** True when an adapter (or the simulator) is chosen on Home. */
  ready: boolean;
  /** Runs the check and reports each step as it starts. `leave` fires when the owner leaves the screen. */
  onRun: (onStep: (s: FullStepId) => void, leave: AbortSignal) => Promise<FullCheckOutcome>;
  onShare: (r: FullCheckResult) => void;
  onGoHome: () => void;
}

/** Everything the standard OBD-II interface can read, in one run, with what it means in plain words. */
export function FullCheckScreen({ ready, onRun, onShare, onGoHome }: Props) {
  const styles = useStyles();
  const { colors, urgency } = useTheme();
  const [step, setStep] = useState<FullStepId | null>(null);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<FullCheckResult | null>(null);
  const [note, setNote] = useState<string | null>(null);

  // Leaving the screen stops the check, so it lets go of the adapter and nothing else is blocked.
  const leave = useRef(new AbortController());
  useEffect(() => {
    // A fresh one per mount, so a remount (such as React's development double run) is not left stopped.
    const controller = new AbortController();
    leave.current = controller;
    return () => controller.abort();
  }, []);

  async function run() {
    setRunning(true);
    setNote(null);
    setStep('connect');
    const outcome = await onRun((s) => !leave.current.signal.aborted && setStep(s), leave.current.signal);
    if (leave.current.signal.aborted) return;
    setRunning(false);
    setStep(null);
    if ('error' in outcome) setNote(outcome.error);
    else setResult(outcome.result);
  }

  const title = step ? (FULL_STEPS.find((s) => s.id === step)?.title ?? 'Working…') : '';
  const problems = result ? result.stored.length + result.permanent.length : 0;
  const tone = !result ? null : problems > 0 || result.status?.milOn ? 'Moderate' : 'Low';

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <View style={styles.page}>
        <Text style={styles.h1}>Full check</Text>
        <Text style={styles.muted}>
          Asks your car for everything it will tell a scanner: its own health tests, every problem it has noted, what its sensors read right now, and who made it. It only looks. Nothing is changed or erased.
        </Text>

        {!ready && (
          <View style={styles.card}>
            <Text style={styles.muted}>Choose your adapter on Home first, then come back here.</Text>
            <Pressable accessibilityRole="button" onPress={onGoHome} style={styles.outlined}>
              <Text style={styles.outlinedText}>Go to Home</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.card}>
          <Text style={styles.muted}>Works best with the ignition on and the engine running, so the sensors have something to read. It takes under a minute.</Text>
          <Pressable accessibilityRole="button" disabled={!ready || running} onPress={run} style={[styles.primary, (!ready || running) && styles.off]}>
            <Text style={styles.primaryText}>{running ? 'Checking…' : result ? 'Run again' : 'Run full check'}</Text>
          </Pressable>
          {running && (
            <View style={styles.inline} accessibilityLiveRegion="polite">
              <ActivityIndicator color={colors.muted} />
              <Text style={styles.muted}>{title}</Text>
            </View>
          )}
        </View>
        {note && <Text style={styles.warn}>{note}</Text>}

        {result && tone && (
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

            {result.status && (
              <View style={styles.card}>
                <TermLabel plain={'The car\u2019s own health tests'} standard="Readiness monitors" bold />
                <Text style={styles.body}>{readinessSummary(result.status)}</Text>
                {result.status.monitors.map((m) => (
                  <View key={m.name} style={styles.line}>
                    <TermLabel plain={m.name} standard={m.standard} />
                    <Text style={[styles.value, { color: m.ready ? urgency.Low.fg : urgency.Moderate.fg }]}>{m.ready ? 'FINISHED' : 'NOT YET'}</Text>
                  </View>
                ))}
              </View>
            )}

            <CodeCard title="Problems the car has saved" standard="Stored DTCs" note="Confirmed by the car." list={result.stored} />
            <CodeCard title="Possible problems" standard="Pending DTCs" note="The car noticed these once but has not confirmed them." list={result.pending} />
            <CodeCard title="Problems that stay until fixed" standard="Permanent DTCs" note="These stay on the car's list until it checks and sees the repair worked." list={result.permanent} />
            <FreezeFrameCard freeze={result.freeze} />

            <View style={styles.card}>
              <TermLabel plain="What the sensors read" standard="Live data" bold />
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
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>About the car</Text>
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
            </View>

            <Text style={styles.muted}>{NOT_CHECKED}</Text>
            <Pressable accessibilityRole="button" onPress={() => onShare(result)} style={styles.outlined}>
              <Text style={styles.outlinedText}>Share report</Text>
            </Pressable>
            <Text style={styles.foot}>The shared report uses the standard names a garage expects, and includes the VIN.</Text>
          </>
        )}
      </View>
    </ScrollView>
  );
}

function CodeCard({ title, standard, note, list }: { title: string; standard: string; note: string; list: FullCheckResult['stored'] }) {
  const styles = useStyles();
  return (
    <View style={styles.card}>
      <TermLabel plain={title} standard={standard} bold />
      <Text style={styles.muted}>{list.length === 0 ? 'None.' : note}</Text>
      {list.map((e) => (
        <View key={e.code} style={styles.codeRow}>
          <Text style={styles.code}>{e.code}</Text>
          <Text style={[styles.body, { flex: 1 }]}>{e.short_description}</Text>
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    scroll: { flexGrow: 1 },
    page: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: 22, gap: 14 },
    h1: { fontFamily: fonts.uiBold, fontSize: 30, letterSpacing: -1, color: c.text },
    muted: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 21, color: c.muted },
    body: { fontFamily: fonts.ui, fontSize: 15, lineHeight: 22, color: c.text },
    card: { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 18, padding: 16, gap: 8, ...t.shadow },
    cardTitle: { fontFamily: fonts.uiBold, fontSize: 17, color: c.text },
    primary: { backgroundColor: c.ink, borderRadius: 11, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
    primaryText: { fontFamily: fonts.uiBold, fontSize: 16, color: c.lime },
    outlined: { borderColor: c.line, borderWidth: 1, borderRadius: 11, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
    outlinedText: { fontFamily: fonts.uiBold, fontSize: 15, color: c.text },
    off: { opacity: 0.4 },
    inline: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    warn: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 21, color: c.danger },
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
