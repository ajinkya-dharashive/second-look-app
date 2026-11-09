import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { FULL_STEPS, FullCheckResult, FullStepId } from '../obd/fullScan';
import { buildHtmlReport } from '../export/html';
import { SharePdfButton } from '../export/SharePdfButton';
import { FullCheckResultView } from './FullCheckResultView';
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
  const { colors } = useTheme();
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

        {result && <FullCheckResultView key={result.timestamp} result={result} onShare={onShare} />}
        {result && <SharePdfButton vinChoice build={(vin) => buildHtmlReport(result, { vehicle: null, now: new Date(result.timestamp) }, { includeVin: vin })} />}
      </View>
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    scroll: { flexGrow: 1 },
    page: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: 22, gap: 14 },
    h1: { fontFamily: fonts.uiBold, fontSize: 30, letterSpacing: -1, color: c.text },
    muted: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 21, color: c.muted },
    card: { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 18, padding: 16, gap: 8, ...t.shadow },
    primary: { backgroundColor: c.ink, borderRadius: 11, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
    primaryText: { fontFamily: fonts.uiBold, fontSize: 16, color: c.lime },
    outlined: { borderColor: c.line, borderWidth: 1, borderRadius: 11, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
    outlinedText: { fontFamily: fonts.uiBold, fontSize: 15, color: c.text },
    off: { opacity: 0.4 },
    inline: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    warn: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 21, color: c.danger },
  } as const;
});
